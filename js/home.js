/* Landing page: file drop, parse preview, hand-off to /wrapped.html.
   Handles .csv / .json / .html directly, and .zip (Google Takeout) by
   unzipping in the browser and parsing every file that looks like
   Google Pay transaction data. */
(function () {
  const $ = s => document.querySelector(s);

  const input = $('#fileInput');
  const dropzone = $('#dropzone');
  const sampleBtn = $('#sampleBtn');
  const playBtn = $('#playBtn');
  const status = $('#parseStatus');
  const preview = $('#statsPreview');

  function setStatus(msg, kind) {
    status.hidden = false;
    status.className = 'parse-status ' + (kind || '');
    status.innerHTML = msg;
  }

  function showPreview(stats) {
    preview.hidden = false;
    $('#txnCount').textContent = stats.count.toLocaleString('en-IN');
    $('#pTotal').textContent = GPW.fmt.inr(stats.totalSent);
    $('#pHigh').textContent = GPW.fmt.inr(stats.highest ? stats.highest.amount : 0);
    $('#pTop').textContent = stats.topRecipients[0] ? stats.topRecipients[0].party : '—';
    $('#pMonth').textContent = stats.peakMonth.count > 0 ? GPW.fmt.month(stats.peakMonth.i) : '—';
    preview.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function isZip(file, head) {
    // Local file header signature: 50 4B 03 04 (PK\x03\x04)
    if (head && head[0] === 0x50 && head[1] === 0x4B) return true;
    const n = (file.name || '').toLowerCase();
    return n.endsWith('.zip');
  }

  function looksRelevant(path) {
    const p = path.toLowerCase();
    if (p.endsWith('/') || p.endsWith('\\')) return false;
    if (!/\.(csv|json|html?|)$/i.test(p)) return false;
    if (!/\.(csv|json|html?)$/i.test(p)) return false;
    // Only files under the Google Pay folder
    if (!p.includes('google pay/') && !p.includes('google pay\\')) return false;
    // Skip attachment/image/pdf style content
    if (/(attachments?|images?|receipts?|documents?)\//i.test(p)) return false;
    return true;
  }

  async function handleZip(file) {
    if (typeof fflate === 'undefined') {
      setStatus('Zip reader did not load. Check your network and try again, or unzip and drop the CSV.', 'err');
      return;
    }
    setStatus(`Unzipping ${file.name}…`, '');
    let bytes;
    try { bytes = new Uint8Array(await file.arrayBuffer()); }
    catch { setStatus('Could not read that zip.', 'err'); return; }

    let entries;
    try {
      entries = fflate.unzipSync(bytes, {
        filter: f => !f.name.endsWith('/') && looksRelevant(f.name)
      });
    } catch (e) {
      console.error(e);
      setStatus('That zip is corrupted or unsupported. Re-download from Takeout.', 'err');
      return;
    }

    const paths = Object.keys(entries);
    if (!paths.length) {
      setStatus(
        'No Google Pay files found inside this zip.<br>' +
        'Make sure you ticked <strong>Money sends and requests</strong> (or <strong>Google transactions</strong>) in Takeout before exporting.',
        'err'
      );
      return;
    }

    // Order: CSVs first (most reliable), then JSON, then HTML
    const rank = p => (/\.csv$/i.test(p) ? 0 : /\.json$/i.test(p) ? 1 : 2);
    paths.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));

    const decoder = new TextDecoder('utf-8');
    const allTxns = [];
    const usedFiles = [];
    const errors = [];

    for (const p of paths) {
      try {
        const text = decoder.decode(entries[p]);
        const { txns, error } = GPW.parse(text);
        if (txns && txns.length) {
          allTxns.push(...txns);
          usedFiles.push(p.split('/').pop());
        } else if (error) {
          errors.push(`${p.split('/').pop()}: ${error}`);
        }
      } catch (e) {
        errors.push(`${p.split('/').pop()}: ${e.message}`);
      }
    }

    if (!allTxns.length) {
      setStatus(
        `Unzipped ${paths.length} file(s) but couldn't read transactions from any of them.<br>` +
        `Looked at: ${paths.map(p => p.split('/').pop()).join(', ')}`,
        'err'
      );
      return;
    }

    // De-dupe on (date+party+amount+type)
    const seen = new Set();
    const unique = [];
    for (const t of allTxns) {
      const key = `${t.date.getTime()}|${t.party}|${t.amount}|${t.type}`;
      if (seen.has(key)) continue;
      seen.add(key); unique.push(t);
    }

    const stats = GPW.stats(unique);
    GPW.save(unique);
    setStatus(
      `Unzipped and parsed <strong>${unique.length.toLocaleString('en-IN')}</strong> transactions from <strong>${usedFiles.length}</strong> file(s) inside the zip.`,
      'ok'
    );
    showPreview(stats);
  }

  async function handleFile(file) {
    if (!file) return;
    setStatus(`Reading ${file.name}…`, '');
    try {
      // Peek at the first 4 bytes to sniff for a ZIP signature
      const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
      if (isZip(file, head)) return handleZip(file);

      const text = await file.text();
      const { txns, error } = GPW.parse(text);
      if (error) { setStatus(error, 'err'); return; }
      const stats = GPW.stats(txns);
      GPW.save(txns);
      setStatus(`Parsed <strong>${txns.length.toLocaleString('en-IN')}</strong> transactions. Hit play.`, 'ok');
      showPreview(stats);
    } catch (e) {
      console.error(e);
      setStatus('Could not read that file.', 'err');
    }
  }

  input.addEventListener('change', e => handleFile(e.target.files[0]));

  ['dragenter', 'dragover'].forEach(ev =>
    dropzone.addEventListener(ev, e => { e.preventDefault(); dropzone.classList.add('drag'); }));
  ['dragleave', 'drop'].forEach(ev =>
    dropzone.addEventListener(ev, e => { e.preventDefault(); dropzone.classList.remove('drag'); }));
  dropzone.addEventListener('drop', e => {
    const f = e.dataTransfer?.files?.[0]; if (f) handleFile(f);
  });

  sampleBtn.addEventListener('click', async () => {
    setStatus('Loading sample data…', '');
    try {
      const res = await fetch('sample.csv');
      if (!res.ok) throw new Error('fetch failed');
      const text = await res.text();
      const { txns, error } = GPW.parse(text);
      if (error) { setStatus(error, 'err'); return; }
      const stats = GPW.stats(txns);
      GPW.save(txns);
      setStatus(`Loaded ${txns.length} sample transactions. Hit play.`, 'ok');
      showPreview(stats);
    } catch (e) {
      setStatus('Sample data could not be loaded. Try serving this with a local web server.', 'err');
    }
  });

  playBtn.addEventListener('click', () => { window.location.href = 'wrapped.html'; });
})();
