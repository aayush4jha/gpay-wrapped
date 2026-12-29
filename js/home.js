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
    if (!/\.(csv|json|html?)$/i.test(p)) return false;
    // Skip binary-ish folders the user may still have ticked
    if (/\/(attachments?|images?|receipts?|documents?|photos?|screenshots?)\//i.test(p)) return false;
    // Skip Takeout's own index / archive_browser
    if (/archive_browser\.html$/i.test(p)) return false;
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

    // Unzip everything, then filter — so we can list what's inside on failure
    let allEntries;
    try {
      allEntries = fflate.unzipSync(bytes, {
        filter: f => !f.name.endsWith('/')
      });
    } catch (e) {
      console.error(e);
      setStatus('That zip is corrupted or unsupported. Re-download from Takeout.', 'err');
      return;
    }

    const allPaths = Object.keys(allEntries);
    const paths = allPaths.filter(looksRelevant);

    if (!paths.length) {
      const sample = allPaths.slice(0, 20).map(p => `<code>${escapeHtml(p)}</code>`).join('<br>');
      setStatus(
        `No parseable files (.csv / .json / .html) found inside <strong>${escapeHtml(file.name)}</strong>.<br>` +
        `Make sure you ticked <strong>Money sends and requests</strong> or <strong>Google transactions</strong> in Takeout before exporting.<br><br>` +
        `<details><summary>What the zip does contain (${allPaths.length} file${allPaths.length === 1 ? '' : 's'})</summary>` +
        `<div class="file-list">${sample}${allPaths.length > 20 ? `<br>… and ${allPaths.length - 20} more` : ''}</div></details>`,
        'err'
      );
      return;
    }

    // Order: CSVs first (most reliable), then JSON, then HTML
    const rank = p => (/\.csv$/i.test(p) ? 0 : /\.json$/i.test(p) ? 1 : 2);
    paths.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));

    const allTxns = [];
    const usedFiles = [];
    const diagnostics = [];

    for (const p of paths) {
      let text = '';
      try {
        text = decodeText(entries(allEntries, p));
        const rowCount = countRows(text);
        const { txns, error } = GPW.parse(text);
        if (txns && txns.length) {
          allTxns.push(...txns);
          usedFiles.push(p.split('/').pop());
          diagnostics.push({ path: p, count: txns.length, rowCount, preview: firstLines(text, 8) });
        } else {
          diagnostics.push({ path: p, count: 0, rowCount, error: error || 'no transactions', preview: firstLines(text, 8) });
        }
      } catch (e) {
        diagnostics.push({ path: p, count: 0, rowCount: 0, error: e.message, preview: firstLines(text, 8) });
      }
    }

    if (!allTxns.length) {
      // Special case: every file has only a header (user has no money sends/requests for this period).
      const allEmpty = diagnostics.every(d => d.rowCount <= 1);
      const detail = diagnostics.map(d =>
        `<div class="diag-row">` +
          `<div class="diag-head"><code>${escapeHtml(d.path)}</code> — ` +
          `<span class="diag-err">${escapeHtml(d.error || 'no match')}</span> ` +
          `<span class="diag-meta">(${d.rowCount} line${d.rowCount === 1 ? '' : 's'})</span></div>` +
          `<pre class="diag-prev">${escapeHtml(d.preview)}</pre>` +
        `</div>`
      ).join('');

      const hint = allEmpty
        ? `<div class="hint">
             <strong>Looks like your file has only a header row.</strong>
             Takeout's <em>Money sends and requests</em> only covers person-to-person money you sent or requested.
             If you mostly pay by scanning QR codes at shops, those live under <em>My Activity</em> instead — re-export from Takeout with
             <strong>My Activity</strong> ticked (it's HTML, we read it) and drop the new zip here.
           </div>`
        : `<div class="hint">If you see your real column names or row format above, send me a screenshot and the parser can be taught to recognise them.</div>`;

      setStatus(
        `Found ${paths.length} candidate file${paths.length === 1 ? '' : 's'} inside the zip, but couldn't read transactions from any.<br>` +
        `<details open><summary>Show what was tried</summary><div class="diag">${detail}</div></details>` +
        hint,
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
      `Unzipped and parsed <strong>${unique.length.toLocaleString('en-IN')}</strong> transactions from:<br>` +
      `<span class="used-files">${usedFiles.map(f => `<code>${escapeHtml(f)}</code>`).join(' · ')}</span>`,
      'ok'
    );
    showPreview(stats);
  }

  // ---------- helpers ----------
  function entries(all, path) { return all[path]; }

  function decodeText(bytes) {
    if (!bytes || !bytes.length) return '';
    // UTF-8 BOM
    if (bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF) {
      return new TextDecoder('utf-8').decode(bytes.subarray(3));
    }
    // UTF-16 LE BOM
    if (bytes[0] === 0xFF && bytes[1] === 0xFE) {
      return new TextDecoder('utf-16le').decode(bytes.subarray(2));
    }
    // UTF-16 BE BOM
    if (bytes[0] === 0xFE && bytes[1] === 0xFF) {
      return new TextDecoder('utf-16be').decode(bytes.subarray(2));
    }
    return new TextDecoder('utf-8').decode(bytes);
  }

  function firstLines(text, n) {
    if (!text) return '';
    return text.split(/\r?\n/).slice(0, n).join('\n').slice(0, 1600);
  }
  function countRows(text) {
    if (!text) return 0;
    return text.split(/\r?\n/).filter(l => l.trim() !== '').length;
  }

  function escapeHtml(s) {
    return (s == null ? '' : String(s)).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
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
