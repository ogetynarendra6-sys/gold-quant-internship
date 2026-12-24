// News entry check: one entry, two minutes after a key US number. The same decide() runs live and on past releases.
(function () {
  const $ = (id) => document.getElementById(id), esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const RULE = { wait: 2, late: 3, far: 15, dollar: 3, stop: 10, target: 20 };
  // d: +1 softer number, -1 stronger, 0 mixed, null not chosen. min: whole minutes since the number. move: gold in $, euro: euro against the dollar in 0.01%, both after two minutes.
  function decide({ d, min, move, euro }) {
    const known = d === 1 || d === -1, ready = min >= RULE.wait && move != null, C = [
      { t: 'The number has a clear side', ok: d == null ? null : known, n: d == null ? 'Choose above' : known ? `Gold should go ${d > 0 ? 'up' : 'down'}` : 'No clear side' },
      { t: 'Two minutes have passed', ok: min >= RULE.wait ? true : null, n: min < 0 ? 'Waiting for the number' : min < RULE.wait ? 'Hands off until then' : 'Done' },
      { t: `Gold moved that way, by $${RULE.far} or less`, ok: ready && known ? move * d > 0 && move * d <= RULE.far : null, n: ready ? `${move >= 0 ? 'Up' : 'Down'} $${Math.abs(move).toFixed(1)} after two minutes` : 'Checked at two minutes' },
      { t: 'The dollar went the other way', ok: ready && known ? (euro == null ? null : euro * d >= RULE.dollar) : null, n: ready ? (euro == null ? 'No dollar price right now, check it yourself' : `Dollar ${euro > 0 ? 'down' : euro < 0 ? 'up' : 'flat'} ${Math.abs(euro / 100).toFixed(2)}%, needs 0.03%`) : 'Checked at two minutes' }];
    return { C, go: C.some((c) => c.ok === false) ? 'no' : C.every((c) => c.ok) ? (min >= RULE.late ? 'late' : d > 0 ? 'buy' : 'sell') : 'wait' };
  }
  window.EntryRule = { RULE, decide };

  // ---------- chart ----------
  const LC = window.LightweightCharts, tz = () => { try { return localStorage.getItem('gm_zone') || undefined; } catch (e) { return undefined; } };
  const clock = (t, o) => new Date(t * 1000).toLocaleString('en-US', { timeZone: tz(), hour: 'numeric', minute: '2-digit', ...o });
  const chart = LC.createChart($('chart'), { autoSize: true, layout: { textColor: '#0b1b33', background: { color: '#fff' }, fontFamily: 'Schibsted Grotesk', attributionLogo: true }, grid: { vertLines: { color: '#f1f4f7' }, horzLines: { color: '#f1f4f7' } }, timeScale: { timeVisible: true, tickMarkFormatter: (t) => clock(t) }, localization: { timeFormatter: (t) => clock(t) }, rightPriceScale: { borderVisible: false } });
  const S = chart.addSeries(LC.CandlestickSeries, { upColor: '#0c7a3d', downColor: '#c81e1e', wickUpColor: '#0c7a3d', wickDownColor: '#c81e1e', borderVisible: false, priceLineVisible: false }), marks = LC.createSeriesMarkers(S, []); let lines = [];
  const bars = (B) => S.setData(B.map((b) => ({ time: b.t, open: b.o, high: b.h, low: b.l, close: b.c })));
  function levels(v, p) { lines.forEach((l) => S.removePriceLine(l)); lines = []; if (v !== 'buy' && v !== 'sell') return; const s = v === 'buy' ? 1 : -1; for (const [x, color, title] of [[p, '#0b1b33', 'Entry'], [p - s * RULE.stop, '#c81e1e', 'Stop'], [p + s * RULE.target, '#0c7a3d', 'Target']]) lines.push(S.createPriceLine({ price: x, color, lineWidth: 2, lineStyle: 0, title, axisLabelVisible: true })); }

  // ---------- the card ----------
  let mode = 'live', picked = null, last = '';
  const put = (id, h) => { const e = $(id); if (e._h !== h) e.innerHTML = e._h = h; };
  function card(x, entry, extra) {
    const r = decide(x);
    put('checks', r.C.map((c) => `<li><i class="${c.ok ? 'up' : c.ok === false ? 'dn' : ''}">${c.ok ? '✓' : c.ok === false ? '✕' : '·'}</i><span><b>${c.t}</b><span>${esc(c.n)}</span></span></li>`).join(''));
    const s = r.go === 'buy' ? 1 : -1, T = { wait: ['Wait', x.min < 0 ? 'Nothing to do before the number.' : 'Not all checks are in yet.'], no: ['No entry', 'A check failed. Leave this one.'], late: ['Too late', 'The checks passed, but the entry was at two minutes. Do not chase.'] }[r.go] || [r.go === 'buy' ? 'Buy setup' : 'Sell setup', `Entry near $${entry.toFixed(1)}. Stop $${(entry - s * RULE.stop).toFixed(1)}, $10 away. Target $${(entry + s * RULE.target).toFixed(1)}, $20 away. Demo only.`];
    $('verdict').className = 'verdict ' + (r.go === 'buy' || r.go === 'sell' ? r.go : ''); put('verdict', `<strong>${T[0]}</strong>${T[1]}${extra ? `<br><b>${extra}</b>` : ''}`);
    for (const b of $('opts').children) b.setAttribute('aria-pressed', String(picked === +b.dataset.d)); return r.go;
  }

  // ---------- live ----------
  // Key releases for early 2027 from the US statistical release schedule, all 8:30 New York time. The weekly calendar replaces them once it lists the day.
  const PLAN = [['2027-01-08', 'NFP'], ['2027-01-13', 'CPI'], ['2027-01-14', 'PPI'], ['2027-01-15', 'Retail Sales'], ['2027-01-28', 'PCE'], ['2027-02-05', 'NFP'], ['2027-02-11', 'CPI'], ['2027-02-12', 'PPI'], ['2027-02-17', 'Retail Sales'], ['2027-02-25', 'PCE'], ['2027-03-05', 'NFP'], ['2027-03-10', 'CPI'], ['2027-03-12', 'PPI']].map(([d, f]) => ({ ts: Date.parse(d + 'T08:30:00-05:00') / 1000, fam: f, items: [] }));
  const KEY = { NFP: 'Jobs report', CPI: 'CPI', PPI: 'PPI', PCE: 'PCE', 'Retail Sales': 'Retail sales' }, HL = 'https://api.hyperliquid.xyz/info';
  const json = async (u, body) => { const c = new AbortController(), to = setTimeout(() => c.abort(), 8000); try { const r = await fetch(u, { signal: c.signal, ...(body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) }); if (!r.ok) throw new Error(r.status); return await r.json(); } finally { clearTimeout(to); } };
  const hl = (coin) => json(HL, { type: 'candleSnapshot', req: { coin, interval: '1m', startTime: Date.now() - 3 * 36e5, endTime: Date.now() } }).then((a) => a.map((x) => ({ t: x.t / 1000, o: +x.o, h: +x.h, l: +x.l, c: +x.c })));
  const kraken = () => json('https://api.kraken.com/0/public/OHLC?pair=EURUSD&interval=1').then((r) => Object.values(r.result)[0].map((x) => ({ t: x[0], o: +x[1], c: +x[4] })));
  let gold = [], euro = [], busy = false, failed = false, now = () => Date.now() / 1000;
  const EMPTY = 180 * 60;
  function current() { // the release of the last three hours, or the next one
    const n = now(), W = ((window.newsWeek && window.newsWeek()) || []).filter((x) => KEY[x.fam]).map((x) => ({ ts: x.ts / 1000, fam: x.fam, items: x.items })), day = (t) => Math.floor(t / 86400);
    const all = W.concat(PLAN.filter((p) => !W.some((w) => w.fam === p.fam && Math.abs(day(w.ts) - day(p.ts)) < 5))).sort((a, b) => a.ts - b.ts), T = all.find((x) => x.ts <= n && n < x.ts + EMPTY && !all.some((y) => y.ts > x.ts && y.ts <= n)) || all.find((x) => x.ts > n);
    return T && { ts: T.ts, all: all.filter((x) => x.ts === T.ts) };
  }
  const near = (B, t) => { let r = null; for (const b of B) if (b.t <= t) r = b; return r && t - r.t <= 300 ? r : null; }; // the last candle that began by then; quiet minutes have none
  function live() {
    if (mode !== 'live') return; const g = current(), n = now();
    if (!g) { put('next', 'No key number on the calendar yet.'); card({ d: null, min: -1 }, 0); return; }
    const name = [...new Set(g.all.map((x) => KEY[x.fam]))].join(' + '), left = g.ts - n, min = Math.floor((n - g.ts) / 60), key = String(g.ts); if (key !== last) { last = key; picked = null; }
    const span = (s) => s >= 172800 ? `in ${Math.round(s / 86400)} days` : s >= 3600 ? `in ${Math.floor(s / 3600)}h ${Math.floor(s % 3600 / 60)}m` : `in ${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    put('next', left > 0 ? `Next: <b>${esc(name)}</b>, ${clock(g.ts, { weekday: 'short', month: 'short', day: 'numeric' })}, ${span(left)}.` : `<b>${esc(name)}</b> came out ${min} minute${min === 1 ? '' : 's'} ago.`); put('what', esc(name));
    const F = g.all.flatMap((x) => x.items).filter((x) => x.forecast); put('ask', '1. What came out, against the forecast?' + (F.length ? `<br><small>${F.map((x) => `${esc(x.title)}: forecast ${esc(x.forecast)}`).join('<br>')}</small>` : ''));
    for (const b of $('opts').children) b.disabled = left > 0;
    const a = near(gold, g.ts), z = min >= RULE.wait && near(gold, g.ts + 60), p0 = a && (a.t === g.ts ? a.o : a.c), e0 = near(euro, g.ts - 60), e1 = min >= RULE.wait && near(euro, g.ts + 60);
    const v = card({ d: left > 0 ? null : picked, min, move: z && p0 ? z.c - p0 : null, euro: e0 && e1 ? Math.log(e1.c / e0.c) * 1e4 : null }, z ? z.c : 0);
    if (gold.length) { bars(gold); marks.setMarkers(left <= 0 && gold.some((b) => b.t === g.ts) ? [{ time: g.ts, position: 'aboveBar', color: '#0b1b33', shape: 'arrowDown', text: name }] : []); } levels(v, z ? z.c : 0);
    put('cap', gold.length && n - gold[gold.length - 1].t < 600 ? 'Live one minute gold candles.' : failed ? 'The live gold feed did not answer. It tries again.' : gold.length ? 'Gold is quiet or closed right now.' : 'Loading live gold candles.');
  }
  async function pull() { if (busy) return; busy = true; try { const [g, k] = await Promise.allSettled([hl('xyz:GOLD'), kraken().catch(() => hl('xyz:EUR'))]); failed = g.status !== 'fulfilled'; if (!failed) gold = g.value; if (k.status === 'fulfilled') euro = k.value; } finally { busy = false; live(); } }
  let pulled = 0; function beat() { if (mode !== 'live') return; const g = current(), d = g ? now() - g.ts : -1e9, every = d > -120 && d < 300 ? 3 : 30; if (Date.now() / 1000 - pulled >= every) { pulled = Date.now() / 1000; pull(); } live(); }

  // ---------- practice ----------
  let past = [], P = null, step = 0, timer = 0;
  const euroAt2 = (x) => x.e;
  function show() {
    const B = P.k.map((k, i) => ({ t: P.t + (i - 30) * 60, o: k[0], h: k[1], l: k[2], c: k[3] })).slice(0, 30 + step), min = step - 0, m = min >= 2 ? P.k[31][3] - P.k[30][0] : null;
    bars(B); marks.setMarkers(step > 0 ? [{ time: P.t, position: 'aboveBar', color: '#0b1b33', shape: 'arrowDown', text: P.n }] : []); chart.timeScale().fitContent();
    const go = decide({ d: picked, min: Math.min(min, 2), move: m, euro: min >= 2 ? euroAt2(P) : null }).go; let res = '';
    if ((go === 'buy' || go === 'sell') && step > 2) { const s = go === 'buy' ? 1 : -1, e = P.k[31][3]; for (const b of P.k.slice(32, 30 + step)) { if (s > 0 ? b[2] <= e - 10 : b[1] >= e + 10) { res = 'Stop hit: -$10.'; break; } if (s > 0 ? b[1] >= e + 20 : b[2] <= e - 20) { res = 'Target hit: +$20.'; break; } } if (!res && step >= 91) res = 'Still open after 90 minutes.'; }
    if (step >= 91 && picked !== P.d) res = `The number was ${P.d < 0 ? 'stronger' : 'softer'}. ` + res;
    card({ d: step > 0 ? picked : null, min: step === 0 ? -1 : Math.min(min, 2), move: m, euro: min >= 2 ? euroAt2(P) : null }, P.k[31][3], res); levels(go, P.k[31][3]);
    put('next', `Practice: <b>${esc(P.n)}</b>, ${clock(P.t, { month: 'short', day: 'numeric', year: 'numeric' })}. The number was <b>${P.d < 0 ? 'stronger' : 'softer'}</b> than forecast.`); put('what', esc(P.n)); put('ask', '1. What came out, against the forecast?'); for (const b of $('opts').children) b.disabled = false;
    put('cap', step === 0 ? 'The 30 minutes before the number. Choose, then press Play.' : `Minute ${Math.min(step, 90)} after the number.`); $('play').textContent = timer ? 'Pause' : step >= 91 ? 'Again' : 'Play';
  }
  const halt = () => { clearInterval(timer); timer = 0; };
  function load() { halt(); P = past[+$('ev').value]; step = 0; picked = null; show(); }
  $('play').onclick = () => { if (!P) return; if (timer) { halt(); return show(); } if (step >= 91) step = 0; timer = setInterval(() => { step++; if (step >= 91) halt(); show(); }, 450); show(); };
  $('ev').onchange = load;
  $('opts').onclick = (e) => { const b = e.target.closest('button'); if (!b || b.disabled) return; picked = +b.dataset.d; mode === 'live' ? live() : show(); };
  $('mode').onclick = (e) => { const b = e.target.closest('button'); if (!b || (b.dataset.m === 'past' && !past.length)) return; mode = b.dataset.m; halt(); picked = null; for (const x of $('mode').children) x.setAttribute('aria-pressed', String(x === b)); $('prac').hidden = mode === 'live'; if (mode === 'past') load(); else { levels(''); marks.setMarkers([]); bars([]); live(); chart.timeScale().scrollToRealTime(); } };

  fetch('entry-data.json?v=20261223h').then((r) => r.json()).then((j) => {
    past = j.slice().reverse(); $('ev').innerHTML = past.map((x, i) => `<option value="${i}">${clock(x.t, { month: 'short', day: 'numeric', year: 'numeric', hour: undefined, minute: undefined })}: ${esc(x.n)}</option>`).join('');
    const G = j.filter((x) => x.r != null), U = G.filter((x) => x.t < 1764547200), hit = (L) => `${L.filter((x) => x.r > 0).length} of ${L.length}`, avg = (L) => { const v = L.reduce((s, x) => s + x.r, 0) / L.length * 10; return `${v < 0 ? '-' : '+'}$${Math.abs(v).toFixed(1)}`; }, right = j.filter((x) => Math.sign(x.m2) === x.d).length;
    put('proof', [['Gold on the number\'s side after two minutes', `${right} of ${j.length}`], ['Entries that passed all four checks', G.length], ['Those that made money', hit(G)], ['Average per ounce, after cost', avg(G)], ['April to November 2025 only', `${hit(U)}, ${avg(U)}`]].map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join(''));
  }).catch(() => { put('proof', '<tr><td>The past releases did not load.</td><td></td></tr>'); });
  window.EntryPage = { set now(f) { now = f; }, feed(g, e) { gold = g; euro = e; live(); } };
  live(); beat(); setInterval(beat, 1000);
})();
