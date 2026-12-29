/* Wrapped story slides — auto-advance, click, keyboard, share */
(function () {
  const $ = s => document.querySelector(s);
  const track = $('#track');
  const progressRow = $('#progressRow');
  const loading = $('#loading');

  const txns = GPW.load();
  if (!txns || !txns.length) {
    // No data — bounce to home
    window.location.replace('index.html');
    return;
  }

  const stats = GPW.stats(txns);
  const fmt = GPW.fmt;

  /* ---------- Slide definitions ---------- */
  const slides = [
    {
      bg: 'bg-1',
      html: `
        <div class="inner">
          <div class="eyebrow">Your Google Pay Wrapped</div>
          <h1>${stats.year} in UPI.</h1>
          <p>Every tap, every "₹1 for the receipt", every late-night Zomato order. Here's your year.</p>
          <div class="ribbon" style="background:rgba(255,255,255,.15)">Tap or press → to begin</div>
        </div>`
    },
    {
      bg: 'bg-2',
      html: `
        <div class="inner">
          <div class="eyebrow">Transactions</div>
          <div class="big-number">${stats.count.toLocaleString('en-IN')}</div>
          <h1>Scans, sends, splits.</h1>
          <p>That's ${(stats.count / 365).toFixed(1)} payments a day. Your thumb has done more work than your gym card.</p>
        </div>`
    },
    {
      bg: 'bg-3',
      html: `
        <div class="inner">
          <div class="eyebrow">You sent</div>
          <div class="big-number">${fmt.inr(stats.totalSent)}</div>
          <h1>Flew out of your account.</h1>
          <p>Across ${stats.sentCount.toLocaleString('en-IN')} payments. Average <strong>${fmt.inr(stats.avg)}</strong> a pop.</p>
        </div>`
    },
    {
      bg: 'bg-7',
      html: `
        <div class="inner">
          <div class="eyebrow">You received</div>
          <div class="big-number">${fmt.inr(stats.totalRecv)}</div>
          <h1>Came in.</h1>
          <p>${stats.recvCount.toLocaleString('en-IN')} credits — some well-earned, some birthday luck.</p>
        </div>`
    },
    stats.highest ? {
      bg: 'bg-4',
      html: `
        <div class="inner">
          <div class="eyebrow">Biggest single payment</div>
          <div class="big-number">${fmt.inr(stats.highest.amount)}</div>
          <h1>Paid to <span style="color:#fff">${escapeHtml(stats.highest.party)}</span>.</h1>
          <p>On ${stats.highest.date.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}. Hope it was worth it.</p>
        </div>`
    } : null,
    stats.topRecipients.length ? {
      bg: 'bg-5',
      html: `
        <div class="inner">
          <div class="eyebrow">Most paid to</div>
          <div class="avatar">${escapeHtml(fmt.initial(stats.topRecipients[0].party))}</div>
          <h1>${escapeHtml(stats.topRecipients[0].party)}</h1>
          <p>You sent them ${fmt.inr(stats.topRecipients[0].amount)} across ${stats.topRecipients[0].count} payments. A friendship, measured in UPI refs.</p>
        </div>`
    } : null,
    stats.topRecipients.length >= 2 ? {
      bg: 'bg-6',
      html: `
        <div class="inner">
          <div class="eyebrow">Your top 5</div>
          <h1>The people you kept paying.</h1>
          <ol class="recipient-list" style="margin-top:20px">
            ${stats.topRecipients.slice(0, 5).map((r, i) => `
              <li>
                <span class="num">${i + 1}</span>
                <span class="mini-av">${escapeHtml(fmt.initial(r.party))}</span>
                <span class="n">${escapeHtml(r.party)}</span>
                <span class="a">${fmt.inr(r.amount)}</span>
              </li>`).join('')}
          </ol>
        </div>`
    } : null,
    stats.expensiveMonth.amount > 0 ? {
      bg: 'bg-3',
      html: `
        <div class="inner">
          <div class="eyebrow">Your most expensive month</div>
          <div class="big-number">${fmt.month(stats.expensiveMonth.i)}</div>
          <h1>${fmt.inr(stats.expensiveMonth.amount)} out the door.</h1>
          <p>Something happened that month. A trip? A wedding? A phone? Only you know.</p>
        </div>`
    } : null,
    stats.peakMonth.count > 0 ? {
      bg: 'bg-4',
      html: `
        <div class="inner">
          <div class="eyebrow">Peak activity</div>
          <h1>${fmt.month(stats.peakMonth.i)} was non-stop.</h1>
          <p>${stats.peakMonth.count} payments — the most of any month.</p>
          <div class="month-bars">
            ${stats.months.map((m, i) => {
              const max = Math.max(...stats.months.map(x => x.count), 1);
              const h = Math.round((m.count / max) * 100);
              return `<div class="b ${i === stats.peakMonth.i ? 'hi' : ''}" style="height:${h}%" data-m="${fmt.monthShort(i)}" title="${m.count} txns"></div>`;
            }).join('')}
          </div>
        </div>`
    } : null,
    {
      bg: 'bg-8',
      html: `
        <div class="inner">
          <div class="eyebrow">Your peak hour</div>
          <div class="big-number">${fmt.hour(stats.peakHour)}</div>
          <h1>You paid most in the ${stats.peakTOD}.</h1>
          <p>Classic ${stats.peakTOD === 'night' ? 'post-dinner swipe' : stats.peakTOD === 'morning' ? 'chai-and-breakfast' : stats.peakTOD === 'afternoon' ? 'lunch run' : 'dinner-and-drinks'} energy.</p>
        </div>`
    },
    {
      bg: 'bg-7',
      html: `
        <div class="inner">
          <div class="eyebrow">Day of the week</div>
          <h1>${fmt.dow(stats.peakDow)} was spending day.</h1>
          <p>Here's the breakdown.</p>
          <div class="dow-row">
            ${stats.dow.map((v, i) => `
              <div class="dow ${i === stats.peakDow ? 'hi' : ''}">
                <div class="d">${fmt.dowShort(i)}</div>
                <div class="v">${v}</div>
              </div>`).join('')}
          </div>
        </div>`
    },
    stats.longestStreak > 1 ? {
      bg: 'bg-2',
      html: `
        <div class="inner">
          <div class="eyebrow">Your longest streak</div>
          <div class="big-number">${stats.longestStreak}</div>
          <h1>Days in a row of UPI.</h1>
          <p>Not one day off. Google Pay called, said hi.</p>
        </div>`
    } : null,
    {
      bg: 'bg-end',
      html: `
        <div class="inner" style="text-align:center">
          <div class="eyebrow" style="opacity:.9">That's a wrap.</div>
          <h1 style="font-size:clamp(40px,8vw,72px)">${stats.year}, in ₹.</h1>
          <p>${fmt.inr(stats.totalSent)} sent &nbsp;·&nbsp; ${stats.count.toLocaleString('en-IN')} taps &nbsp;·&nbsp; ${stats.topRecipients[0]?.party || 'no one'} on speed dial.</p>
          <p style="margin-top:28px; opacity:.85">Share it, or run it again with a different file.</p>
          <div style="margin-top:14px">
            <a href="index.html" class="story-share" style="text-decoration:none">
              <svg viewBox="0 0 24 24" style="width:18px;height:18px"><path d="M3 12l2.5-2.5L10 14l9-9 2 2L10 18z" fill="currentColor"/></svg>
              Start over
            </a>
          </div>
        </div>`
    }
  ].filter(Boolean);

  /* ---------- Render slides + progress bars ---------- */
  slides.forEach((s, i) => {
    const el = document.createElement('section');
    el.className = `slide ${s.bg}` + (i === 0 ? ' active' : '');
    el.dataset.index = i;
    el.innerHTML = s.html;
    track.appendChild(el);

    const bar = document.createElement('div');
    bar.className = 'p';
    bar.innerHTML = '<span class="fill"></span>';
    progressRow.appendChild(bar);
  });

  /* ---------- Playback ---------- */
  const SLIDE_MS = 6000;
  let current = 0;
  let paused = false;
  let startTime = Date.now();
  let elapsedBefore = 0;
  let raf;

  function tick() {
    if (paused) return;
    const now = Date.now();
    const elapsed = elapsedBefore + (now - startTime);
    const pct = Math.min(1, elapsed / SLIDE_MS);
    const bar = progressRow.children[current]?.querySelector('.fill');
    if (bar) bar.style.width = (pct * 100) + '%';
    if (pct >= 1) { next(); return; }
    raf = requestAnimationFrame(tick);
  }

  function goTo(i) {
    if (i < 0 || i >= slides.length) return;
    cancelAnimationFrame(raf);
    // Lock previous slide bars
    for (let k = 0; k < progressRow.children.length; k++) {
      const fill = progressRow.children[k].querySelector('.fill');
      if (k < i) { progressRow.children[k].classList.add('done'); fill.style.width = '100%'; }
      else if (k > i) { progressRow.children[k].classList.remove('done'); fill.style.width = '0%'; }
      else { progressRow.children[k].classList.remove('done'); fill.style.width = '0%'; }
    }
    track.children[current]?.classList.remove('active');
    current = i;
    track.children[current]?.classList.add('active');
    elapsedBefore = 0; startTime = Date.now();
    raf = requestAnimationFrame(tick);
  }

  function next() { if (current >= slides.length - 1) { pause(true); return; } goTo(current + 1); }
  function prev() { goTo(current - 1); }

  function pause(force) {
    paused = force !== undefined ? force : !paused;
    const icon = $('#ppIcon');
    if (paused) {
      elapsedBefore += Date.now() - startTime;
      icon.innerHTML = '<path d="M8 5v14l11-7z" fill="currentColor"/>';
      $('#playPause').setAttribute('aria-label', 'Play');
    } else {
      startTime = Date.now();
      icon.innerHTML = '<path d="M6 4h4v16H6zM14 4h4v16h-4z" fill="currentColor"/>';
      $('#playPause').setAttribute('aria-label', 'Pause');
      raf = requestAnimationFrame(tick);
    }
  }

  /* ---------- Controls ---------- */
  $('#prevTap').addEventListener('click', prev);
  $('#nextTap').addEventListener('click', next);
  $('#closeBtn').addEventListener('click', () => { window.location.href = 'index.html'; });
  $('#playPause').addEventListener('click', () => pause());

  document.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); next(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
    else if (e.key === 'Escape') { window.location.href = 'index.html'; }
    else if (e.key.toLowerCase() === 'p') pause();
  });

  // Touch swipe
  let tx = 0;
  document.addEventListener('touchstart', e => { tx = e.touches[0].clientX; }, { passive: true });
  document.addEventListener('touchend', e => {
    const dx = e.changedTouches[0].clientX - tx;
    if (dx > 40) prev(); else if (dx < -40) next();
  }, { passive: true });

  $('#shareBtn').addEventListener('click', async () => {
    const text = `My Google Pay Wrapped ${stats.year}: ${fmt.inr(stats.totalSent)} across ${stats.count} payments. Peak month: ${fmt.month(stats.peakMonth.i)}.`;
    if (navigator.share) {
      try { await navigator.share({ title: 'My Google Pay Wrapped', text, url: location.href.replace(/wrapped\.html.*$/, '') }); } catch {}
    } else {
      try {
        await navigator.clipboard.writeText(text);
        const btn = $('#shareBtn');
        const old = btn.innerHTML;
        btn.innerHTML = 'Copied!';
        setTimeout(() => btn.innerHTML = old, 1500);
      } catch {}
    }
  });

  function escapeHtml(s) {
    return (s || '').replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  /* ---------- Go ---------- */
  requestAnimationFrame(() => {
    loading.hidden = true;
    startTime = Date.now();
    raf = requestAnimationFrame(tick);
  });
})();
