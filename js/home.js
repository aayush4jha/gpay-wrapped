/* Landing page: file drop, parse preview, hand-off to /wrapped.html */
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
    status.textContent = msg;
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

  async function handleFile(file) {
    if (!file) return;
    setStatus(`Reading ${file.name}…`, '');
    try {
      const text = await file.text();
      const { txns, error } = GPW.parse(text);
      if (error) { setStatus(error, 'err'); return; }
      const stats = GPW.stats(txns);
      GPW.save(txns);
      setStatus(`Parsed ${txns.length.toLocaleString('en-IN')} transactions. Hit play.`, 'ok');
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
