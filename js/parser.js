/* =============================================================
   Shared CSV parser + stats computer.
   Lives on window.GPW so both home.js and wrapped.js can use it.
============================================================= */
(function () {
  const GPW = {};

  /* ---------- CSV splitter (quote-aware) ---------- */
  function splitCSV(text) {
    const rows = [];
    let row = [], cell = '', inQ = false, i = 0;
    while (i < text.length) {
      const c = text[i];
      if (inQ) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i += 2; continue; }
        if (c === '"') { inQ = false; i++; continue; }
        cell += c; i++; continue;
      }
      if (c === '"') { inQ = true; i++; continue; }
      if (c === ',') { row.push(cell); cell = ''; i++; continue; }
      if (c === '\r') { i++; continue; }
      if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; i++; continue; }
      cell += c; i++;
    }
    if (cell.length || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(r => r.length && r.some(x => (x || '').trim() !== ''));
  }

  /* ---------- Header detection ---------- */
  // Covers the simple schema, Google Takeout "Money sends and requests" /
  // "Google transactions", and typical Indian bank statement CSVs (HDFC, ICICI,
  // SBI, Axis, Kotak, YES).
  const FIELD_MAP = {
    date: [
      'date','transaction date','txn date','activity date','time','timestamp','datetime',
      'transaction time','created','created at','created on','event time','recorded on',
      'value date','post date','posting date','date of transaction','tran date','trans date'
    ],
    type: [
      'type','txn type','direction','debit/credit','dr/cr','transaction type','payment type',
      'activity type','status type','send/request','direction of money','deposit/withdrawal'
    ],
    party: [
      'party','to','from','name','payee','payer','merchant','description','title','details',
      'narration','remarks','particulars','recipient','sender','counterparty','contact',
      'contact name','payee name','payer name','recipient name','sender name','vpa','paid to',
      'received from','merchant name','transaction remarks','narration/description',
      'transaction details','chq/ref no narration'
    ],
    amount: [
      'amount','amt','value','inr','rupees','transaction amount',
      'amount inr','amount rs','amount in inr','paid amount','received amount','total amount'
    ],
    // Indian bank statements split flows into separate columns.
    debit: [
      'debit','withdrawal','withdrawal amt','withdrawal amount','withdrawals',
      'debit amount','dr amount','dr','debit (inr)','debit amt','debit inr',
      'withdrawal amt.','paid out','money out','out','amount debited'
    ],
    credit: [
      'credit','deposit','deposit amt','deposit amount','deposits',
      'credit amount','cr amount','cr','credit (inr)','credit amt','credit inr',
      'deposit amt.','paid in','money in','in','amount credited'
    ],
    note: ['note','notes','message','memo','comment','purpose','description note','remark']
  };

  function normHeader(h) {
    return (h || '').toString().trim().toLowerCase().replace(/[^a-z0-9/ ]/g, '').replace(/\s+/g, ' ');
  }
  function resolveHeaders(headerRow) {
    const found = {};
    // Remember all to/from style columns so the extractor can pick the non-empty one per row.
    const partyCols = [];
    headerRow.forEach((h, idx) => {
      const n = normHeader(h);
      if (['to', 'from', 'recipient', 'sender', 'payee', 'payer',
           'paid to', 'received from', 'payee name', 'payer name',
           'recipient name', 'sender name', 'counterparty', 'contact', 'contact name'].includes(n)) {
        partyCols.push(idx);
      }
      for (const key of Object.keys(FIELD_MAP)) {
        if (found[key] !== undefined) continue;
        if (FIELD_MAP[key].includes(n)) { found[key] = idx; break; }
      }
    });
    if (partyCols.length > 1) found._partyCols = partyCols;
    return found;
  }

  /* ---------- Date parsing ---------- */
  function parseDate(s) {
    if (!s) return null;
    let str = s.toString().trim();
    if (!str) return null;
    // Strip trailing timezone labels Date() can't parse ("IST", "GMT+5:30")
    const tzStripped = str
      .replace(/\s+(IST|UTC|GMT|PST|EST)(\s*[+\-]\s*\d{1,2}(?::?\d{2})?)?$/i, '')
      .replace(/\s+\([^)]+\)$/, ''); // "(India Standard Time)"
    // ISO-ish / RFC-ish — try the native parser first
    let d = new Date(tzStripped);
    if (!isNaN(d)) return d;
    d = new Date(str);
    if (!isNaN(d)) return d;

    // DD/MM/YYYY or DD-MM-YYYY (with optional time)
    let m = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
    if (m) {
      let [_, dd, mm, yy, hh, mi, ss] = m;
      yy = yy.length === 2 ? (+yy > 50 ? 1900 + +yy : 2000 + +yy) : +yy;
      return new Date(+yy, +mm - 1, +dd, +(hh || 0), +(mi || 0), +(ss || 0));
    }
    // "Mar 4, 2026, 9:14:33 AM" / "Mar 4, 2026"
    m = str.match(/^([A-Za-z]{3,})\s+(\d{1,2}),?\s+(\d{4})(?:,?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?/i);
    if (m) {
      const month = m[1], day = +m[2], year = +m[3];
      let hour = m[4] ? +m[4] : 0, min = m[5] ? +m[5] : 0, sec = m[6] ? +m[6] : 0;
      if (m[7]) {
        const isPM = /pm/i.test(m[7]);
        if (isPM && hour < 12) hour += 12;
        if (!isPM && hour === 12) hour = 0;
      }
      d = new Date(`${month} ${day} ${year} ${hour}:${min}:${sec}`);
      if (!isNaN(d)) return d;
    }
    // "4 Mar 2026"
    m = str.match(/(\d{1,2})\s+([A-Za-z]{3,})\s+(\d{4})/);
    if (m) { d = new Date(`${m[2]} ${m[1]} ${m[3]}`); if (!isNaN(d)) return d; }
    return null;
  }

  /* ---------- Amount parsing ---------- */
  // Accepts "189", "₹189", "₹ 189.00", "INR 189", "Rs. 189", "189 INR",
  // "189.00", "-189.00", "(189.00)", "1,89,000.00".
  function parseAmount(s) {
    if (s == null) return 0;
    let str = s.toString().trim();
    // Treat accounting-style negatives "(123.45)" as negative
    const paren = /^\(.+\)$/.test(str);
    if (paren) str = str.slice(1, -1);
    // Strip currency codes/symbols wherever they appear
    str = str.replace(/\b(INR|Rs\.?|RUPEES|USD|EUR|GBP)\b/gi, '');
    str = str.replace(/[₹$€£,\s]/g, '');
    // Keep digits, one dot, one leading minus
    str = str.replace(/[^\d.\-]/g, '');
    const n = parseFloat(str);
    if (isNaN(n)) return 0;
    return Math.abs(n);
  }

  /* ---------- Type parsing ---------- */
  function parseType(s, amountRaw) {
    const t = (s || '').toString().trim().toLowerCase();
    if (!t) {
      // Infer from sign if we got one
      const num = parseFloat((amountRaw || '').toString().replace(/[₹$,\s]/g, ''));
      if (!isNaN(num)) return num < 0 ? 'sent' : 'received';
      return 'sent';
    }
    if (/send|sent|debit|paid|pay|out|dr\b|withdraw|request\s*sent|outgoing/.test(t)) return 'sent';
    if (/receive|received|credit|in\b|cr\b|deposit|refund|incoming|request\s*received/.test(t)) return 'received';
    return 'sent';
  }

  /* ---------- Clean party name ----------
     Handles plain names, Takeout patterns, and UPI narration strings seen on
     Indian bank statements, e.g.:
       UPI/P2A/412345678901/ROHAN MEHTA/HDFC/UPI
       UPI-ZEPTO MARKETPLACE PRIVATE L-zepto@okaxis-SBIN-REF123
       NEFT INW/HDFC/N026121612345/ACME PVT LTD/From-SOME NAME
       IMPS/P2P/ROHAN MEHTA/9876543210/Note
  */
  function cleanParty(s) {
    if (!s) return 'Unknown';
    let str = s.toString().replace(/\s+/g, ' ').trim();

    // Takeout-ish prefixes
    str = str.replace(/^(Paid to|Sent to|Received from|From|To)\s+/i, '');
    str = str.replace(/\s+Using .*$/i, '');

    // Strip wrapping quotes some bank CSVs add
    str = str.replace(/^["']+|["']+$/g, '').trim();

    // UPI narration: pick the most-name-like segment.
    const upiMarker = /^(UPI|IMPS|NEFT|RTGS|POS|ATM|CHRG|FEE)[\/\-:]/i;
    if (upiMarker.test(str)) {
      const parts = str.split(/[\/\|\-]+/).map(x => x.trim()).filter(Boolean);
      // Drop rail / channel / bank IFSC-like / numeric id / short ref tokens.
      const BAD = /^(UPI|P2P|P2M|P2A|IMPS|NEFT|RTGS|POS|ATM|CMS|INW|OUT|CHRG|FEE|REF|REFUND|TRF|TRANSFER|BY|TO|FROM|USING|VIA|OK[A-Z]+|HDFC|ICIC|SBIN|AXIS|KKBK|UTIB|YESB|PUNB|IDFB|CNRB|BARB)$/i;
      const looksVPA = s => /@/.test(s);
      const isAllDigits = s => /^\d+$/.test(s) && s.length >= 6;
      const looksIFSC = s => /^[A-Z]{4}0[A-Z0-9]{6}$/.test(s);
      const candidates = parts.filter(p => {
        if (BAD.test(p)) return false;
        if (isAllDigits(p)) return false;
        if (looksIFSC(p)) return false;
        if (p.length < 2) return false;
        if (/^REF\d+$/i.test(p)) return false;
        return true;
      });
      // Prefer the longest alphabetic-rich candidate, falling back to the first.
      candidates.sort((a, b) => {
        const score = x => (x.replace(/[^a-zA-Z]/g, '').length);
        return score(b) - score(a);
      });
      let pick = candidates[0] || parts.find(p => !BAD.test(p)) || str;
      // If it's a VPA like "zepto@okaxis", use the handle.
      if (looksVPA(pick)) pick = pick.split('@')[0];
      str = pick;
    }

    // Collapse screaming case: "ZEPTO MARKETPLACE PRIVATE L" → "Zepto Marketplace Private L"
    if (str === str.toUpperCase() && /[A-Z]/.test(str)) {
      str = str.toLowerCase().replace(/\b[a-z]/g, m => m.toUpperCase());
    }
    // Drop common company suffixes that just add noise.
    str = str.replace(/\s+(Private|Pvt\.?|Ltd\.?|Llp|Limited|Technologies|Services|Solutions|Inc\.?|Company|Pte\.?)\b.*$/i, '').trim();

    return str || 'Unknown';
  }

  /* ---------- Parse one activity title into a txn ---------- */
  // Handles: "Paid ₹189.00 to Zepto using UPI", "Sent ₹500 to Rohan Mehta",
  // "Received ₹5,000 from Mom", "Transferred ₹2,340 to IRCTC", "Refunded ₹189 from Zepto".
  const TITLE_RE = /^(Paid|Sent|Transferred|Received|Refunded|Requested)\s+(?:₹|Rs\.?|INR)\s*([\d,]+(?:\.\d+)?)\s+(to|from)\s+(.+?)(?:\s+(?:using|via|from|with)\b.*)?$/i;
  function titleToTxn(title, date) {
    const m = (title || '').trim().match(TITLE_RE);
    if (!m) return null;
    const verb = m[1].toLowerCase();
    const amount = parseAmount(m[2]);
    if (amount <= 0) return null;
    const type = (verb === 'received' || verb === 'refunded') ? 'received' : 'sent';
    return { date, type, party: cleanParty(m[4]), amount, note: '' };
  }

  /* ---------- Parse Takeout HTML ("My Activity.html") ---------- */
  function parseTakeoutHTML(html) {
    let doc;
    try {
      doc = new DOMParser().parseFromString(html, 'text/html');
    } catch {
      return { txns: [], error: 'Could not read that HTML file.' };
    }
    // Takeout wraps each event in div.content-cell inside div.outer-cell
    let cells = Array.from(doc.querySelectorAll('div.content-cell'));
    if (!cells.length) cells = Array.from(doc.querySelectorAll('div.outer-cell'));
    const txns = [];
    for (const cell of cells) {
      // Title text sits before the first <br>, date after it.
      const htmlInner = cell.innerHTML;
      const parts = htmlInner.split(/<br\s*\/?>/i);
      if (parts.length < 2) continue;
      const tmp = document.createElement('div');
      tmp.innerHTML = parts[0];
      const title = tmp.textContent.replace(/\s+/g, ' ').trim();
      tmp.innerHTML = parts[1];
      const dateStr = tmp.textContent.replace(/\s+/g, ' ').trim();
      const d = parseDate(dateStr);
      if (!d) continue;
      const t = titleToTxn(title, d);
      if (t) txns.push(t);
    }
    if (!txns.length) return { txns: [], error: 'No Google Pay transactions found in this HTML. Make sure it is Takeout → Google Pay → My Activity.' };
    return { txns, error: null };
  }

  /* ---------- Parse Takeout JSON ("My Activity.json") ---------- */
  function parseTakeoutJSON(data) {
    // Takeout: [{header:"Google Pay", title:"Paid ₹189 to Zepto", time:"2026-..."}...]
    if (!Array.isArray(data)) return { txns: [], error: 'JSON must be an array of activity items.' };
    const txns = [];
    for (const item of data) {
      if (!item || typeof item !== 'object') continue;
      const title = (item.title || '').toString();
      const timeStr = item.time || item.timestamp || item.date;
      const d = parseDate(timeStr);
      if (!d) continue;
      const t = titleToTxn(title, d);
      if (t) txns.push(t);
    }
    if (!txns.length) return { txns: [], error: 'No Google Pay transactions found in this JSON. Make sure you picked My Activity → Google Pay.' };
    return { txns, error: null };
  }

  /* ---------- Parse CSV / JSON / HTML → transactions ---------- */
  GPW.parse = function (text) {
    // Strip BOM if the caller didn't
    if (text && text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
    const trimmed = (text || '').trimStart();

    // Sniff for HTML — Takeout's My Activity.html
    if (/^<(!doctype|html|div|meta|body)/i.test(trimmed)) {
      return parseTakeoutHTML(trimmed);
    }

    // Sniff for JSON — Takeout's My Activity.json
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      try {
        const data = JSON.parse(trimmed);
        return parseTakeoutJSON(Array.isArray(data) ? data : (data.activities || []));
      } catch (e) {
        return { txns: [], error: 'That looks like JSON but we could not parse it. Make sure it is the raw "My Activity.json" from Takeout.' };
      }
    }

    const rows = splitCSV(text);
    if (!rows.length) return { txns: [], error: 'The file is empty.' };

    // Bank statements often put a 5-10 row header block before the table
    // (account number, period, branch). Scan the first ~15 rows for a row that
    // resolves (date + (amount OR debit OR credit)).
    let headerIdx = -1, map = {};
    for (let i = 0; i < Math.min(rows.length, 15); i++) {
      const candidate = resolveHeaders(rows[i]);
      const hasAmount = candidate.amount !== undefined ||
                        candidate.debit !== undefined ||
                        candidate.credit !== undefined;
      if (candidate.date !== undefined && hasAmount) {
        headerIdx = i; map = candidate; break;
      }
    }
    // If we still didn't find one, try to infer from the first non-empty row.
    if (headerIdx === -1) {
      const inferred = inferHeaderFromSample(rows);
      if (!inferred) {
        const h = (rows[0] || []).slice(0, 10).join(', ');
        return {
          txns: [],
          error: `Couldn't find date and amount columns. First row looked like: "${h}".`
        };
      }
      map = inferred.map; headerIdx = inferred.headerIdx;
    }

    const body = rows.slice(headerIdx + 1);
    const hasSplitColumns = map.debit !== undefined || map.credit !== undefined;
    const txns = [];
    for (const r of body) {
      const d = parseDate(r[map.date]);
      if (!d) continue;

      // Amount + type — either one amount column + a type column, or split
      // Debit/Credit columns (Indian bank statements).
      let amount = 0, type = 'sent', amountStr = '';
      if (hasSplitColumns) {
        const dr = map.debit !== undefined ? parseAmount(r[map.debit]) : 0;
        const cr = map.credit !== undefined ? parseAmount(r[map.credit]) : 0;
        if (dr > 0) { amount = dr; type = 'sent'; amountStr = r[map.debit]; }
        else if (cr > 0) { amount = cr; type = 'received'; amountStr = r[map.credit]; }
        else if (map.amount !== undefined) {
          amountStr = r[map.amount];
          amount = parseAmount(amountStr);
          type = parseType(map.type !== undefined ? r[map.type] : '', amountStr);
        }
      } else {
        amountStr = r[map.amount];
        amount = parseAmount(amountStr);
        type = parseType(map.type !== undefined ? r[map.type] : '', amountStr);
      }
      if (amount <= 0) continue;

      // Pick the non-empty party value from whichever To/From/etc. column has one.
      let partyValue = '';
      if (map._partyCols && map._partyCols.length) {
        for (const c of map._partyCols) {
          const v = (r[c] || '').toString().trim();
          if (v) { partyValue = v; break; }
        }
      } else if (map.party !== undefined) {
        partyValue = r[map.party] || '';
      }

      txns.push({
        date: d,
        type,
        party: cleanParty(partyValue),
        amount,
        note: map.note !== undefined ? (r[map.note] || '') : ''
      });
    }
    if (!txns.length) {
      return { txns: [], error: 'Found a header but no rows with a valid date and amount.' };
    }
    return { txns, error: null };
  };

  /* Infer which column is date / amount when headers are missing or odd. */
  function inferHeaderFromSample(rows) {
    // Look at up to 15 body rows under each candidate header row, pick the
    // header row where most body rows yield a date in some column and an
    // amount in some column (possibly different column than headers suggest).
    for (let h = 0; h < Math.min(rows.length, 5); h++) {
      const hdr = rows[h];
      const body = rows.slice(h + 1, h + 16);
      if (!body.length) continue;
      const cols = hdr.length;
      let dateCol = -1, amtCol = -1;
      for (let c = 0; c < cols; c++) {
        let dateHits = 0, amtHits = 0;
        for (const r of body) {
          if (parseDate(r[c])) dateHits++;
          if (parseAmount(r[c]) > 0 && /\d/.test(r[c] || '')) amtHits++;
        }
        if (dateHits > body.length * 0.6 && dateCol === -1) dateCol = c;
        if (amtHits > body.length * 0.6 && amtCol === -1 && c !== dateCol) amtCol = c;
      }
      if (dateCol !== -1 && amtCol !== -1) {
        // Guess party and type columns too, by name if possible.
        const named = resolveHeaders(hdr);
        return {
          headerIdx: h,
          map: {
            date: dateCol,
            amount: amtCol,
            party: named.party,
            type: named.type,
            note: named.note
          }
        };
      }
    }
    return null;
  }

  /* ---------- Stats ---------- */
  GPW.stats = function (txns) {
    const sent = txns.filter(t => t.type === 'sent');
    const recv = txns.filter(t => t.type === 'received');

    const sum = a => a.reduce((s, x) => s + x.amount, 0);
    const totalSent = sum(sent);
    const totalRecv = sum(recv);

    // Highest single payment sent
    const highest = sent.reduce((m, t) => (!m || t.amount > m.amount) ? t : m, null);

    // Most paid-to recipient (by sent amount)
    const byParty = new Map();
    for (const t of sent) {
      const p = byParty.get(t.party) || { party: t.party, amount: 0, count: 0 };
      p.amount += t.amount; p.count++;
      byParty.set(t.party, p);
    }
    const topRecipients = [...byParty.values()].sort((a, b) => b.amount - a.amount);

    // Most paid to by count (frequency king)
    const topFreq = [...byParty.values()].sort((a, b) => b.count - a.count);

    // Month aggregates — Jan .. Dec for the dominant year
    const months = Array.from({ length: 12 }, () => ({ amount: 0, count: 0 }));
    const yearCounts = new Map();
    for (const t of sent) {
      months[t.date.getMonth()].amount += t.amount;
      months[t.date.getMonth()].count++;
      const y = t.date.getFullYear();
      yearCounts.set(y, (yearCounts.get(y) || 0) + 1);
    }
    let year = new Date().getFullYear();
    let best = -1;
    for (const [y, c] of yearCounts) if (c > best) { best = c; year = y; }

    const expensiveMonth = months.reduce((m, x, i) => (x.amount > m.amount ? { amount: x.amount, i } : m), { amount: -1, i: 0 });
    const peakMonth = months.reduce((m, x, i) => (x.count > m.count ? { count: x.count, i } : m), { count: -1, i: 0 });

    // Peak hour / time of day
    const hourBuckets = Array.from({ length: 24 }, () => 0);
    for (const t of sent) hourBuckets[t.date.getHours()]++;
    const peakHour = hourBuckets.reduce((m, c, i) => c > m.c ? { c, i } : m, { c: -1, i: 0 }).i;

    const todBuckets = { morning: 0, afternoon: 0, evening: 0, night: 0 };
    for (const t of sent) {
      const h = t.date.getHours();
      if (h >= 5 && h < 12) todBuckets.morning++;
      else if (h >= 12 && h < 17) todBuckets.afternoon++;
      else if (h >= 17 && h < 21) todBuckets.evening++;
      else todBuckets.night++;
    }
    const peakTOD = Object.entries(todBuckets).sort((a, b) => b[1] - a[1])[0][0];

    // Day of week
    const dow = [0, 0, 0, 0, 0, 0, 0];
    for (const t of sent) dow[t.date.getDay()]++;
    const peakDow = dow.indexOf(Math.max(...dow));

    // Average
    const avg = sent.length ? totalSent / sent.length : 0;

    // UPI payment "streak" — longest run of consecutive days
    const days = new Set(sent.map(t => `${t.date.getFullYear()}-${t.date.getMonth()}-${t.date.getDate()}`));
    const sortedDays = [...days].map(k => {
      const [y, m, d] = k.split('-').map(Number);
      return new Date(y, m, d).getTime();
    }).sort((a, b) => a - b);
    let longest = 1, run = 1;
    for (let i = 1; i < sortedDays.length; i++) {
      if (sortedDays[i] - sortedDays[i - 1] === 86400000) { run++; longest = Math.max(longest, run); }
      else run = 1;
    }
    if (!sortedDays.length) longest = 0;

    return {
      year, totalSent, totalRecv, count: txns.length, sentCount: sent.length, recvCount: recv.length,
      highest, topRecipients, topFreq, months, expensiveMonth, peakMonth,
      peakHour, peakTOD, dow, peakDow, avg, longestStreak: longest
    };
  };

  /* ---------- Formatters ---------- */
  GPW.fmt = {
    inr(n) {
      if (n == null || isNaN(n)) return '₹0';
      n = Math.round(n);
      return '₹' + n.toLocaleString('en-IN');
    },
    month(i) {
      return ['January','February','March','April','May','June','July','August','September','October','November','December'][i];
    },
    monthShort(i) {
      return ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][i];
    },
    dow(i) {
      return ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][i];
    },
    dowShort(i) {
      return ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][i];
    },
    hour(h) {
      const ampm = h >= 12 ? 'PM' : 'AM';
      const hh = ((h + 11) % 12) + 1;
      return `${hh} ${ampm}`;
    },
    initial(s) {
      if (!s) return '?';
      const parts = s.trim().split(/\s+/);
      const a = parts[0]?.[0] || '';
      const b = parts.length > 1 ? parts[parts.length - 1][0] : '';
      return (a + b).toUpperCase() || '?';
    }
  };

  /* ---------- Session storage (hand-off between pages) ---------- */
  GPW.save = function (txns) {
    const slim = txns.map(t => ({
      d: t.date.getTime(), t: t.type, p: t.party, a: t.amount, n: t.note || ''
    }));
    sessionStorage.setItem('gpw.txns', JSON.stringify(slim));
  };
  GPW.load = function () {
    const raw = sessionStorage.getItem('gpw.txns');
    if (!raw) return null;
    try {
      return JSON.parse(raw).map(x => ({
        date: new Date(x.d), type: x.t, party: x.p, amount: x.a, note: x.n
      }));
    } catch { return null; }
  };

  window.GPW = GPW;
})();
