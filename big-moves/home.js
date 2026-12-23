// The home page: one live chart with one arrow, and one yes or no about today's US news. All the detail is on details.html.
(function () {
  const E = window.GoldEngine, $ = (id) => document.getElementById(id), esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  let tz = store.get('gm_tz') || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; try { new Intl.DateTimeFormat('en', { timeZone: tz }); } catch (e) { tz = 'UTC'; } window.GM_TZ = tz;
  const nowS = () => Date.now() / 1000, M = (x) => '$' + Math.round(x).toLocaleString('en-US'), at = (t, o) => new Date(t * 1000).toLocaleString('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit', ...o });
  const UP = '#0c7a3d', DN = '#c81e1e', FLAT = '#53617a', still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const NAME = { pa: 'Price action', sr: 'Support & resistance', liq: 'Liquidity', lev: 'Levels', vol: 'Volume', delta: 'Delta', heat: 'Order heatmap' }, HEAT = 0.1; // the heatmap has no past to test, so it counts only when it is chosen
  const chart = window.GoldChart($('chart'), () => tz), ribbon = window.GoldRibbon($('rib')), feed = window.GoldFeed(onFeed), on = new Set();
  let R = null, book = null, tf = 'm15', lastBar = 0, stats = null, run = 0, zoomed = '', keep = { S: [], range: [0, 0] }, pickedNews = null, bookAt = 0, tickAt = 0, busyUntil = 0;

  // ---------- the arrow: the chosen reads, each by its weight. Nothing chosen means all of them ----------
  const price = () => feed.m5[feed.m5.length - 1].c, cl = (d) => (d > 0 ? 'up' : d < 0 ? 'dn' : ''), ar = (d) => (d > 0 ? '▲' : d < 0 ? '▼' : '•');
  function read(keys, k = tf) {
    let s = 0, w = 0; for (const x of keys.length ? keys : Object.keys(E.WEIGHT)) { const v = x === 'heat' ? book : R.tf[k][x], q = x === 'heat' ? HEAT : E.WEIGHT[x]; if (v) { s += q * v.dir; w += q; } }
    s = w ? s / w : 0; return { d: Math.abs(s) < 0.02 ? 0 : Math.sign(s), s: Math.abs(s) };
  }
  const goal = (d) => { const x = d > 0 ? R.up : R.down, c = price(); return Math.abs(x.p - c) < R.tf.m15.atr * 1.2 || (x.p - c) * d <= 0 ? x.next : x.p; };

  function onFeed(kind) {
    status(); if (!feed.ok) { if (kind === 'error') say('The live gold feed did not answer. It retries every minute.'); return; }
    if (kind === 'book') { if (R && Date.now() - bookAt > 3000) { bookAt = Date.now(); book = E.bookRead(feed.book, price()); buttons(); if (on.has('heat')) draw(false); } return; }
    if (kind === 'status') { if (!feed.book && book) { book = null; on.delete('heat'); if (R) draw(false); } return; }
    if (kind === 'error') return;
    const closed = feed.m5.filter((b) => b.t + 300 <= nowS()), c = closed[closed.length - 1]; if (closed.length < 1000) return say('Not enough history from the feed yet. It retries every minute.');
    if (kind === 'history' || c.t !== lastBar) { const first = !R; R = E.analyze(closed.slice(-1101), E.hours(closed, feed.h1, c.t + 300)); book = E.bookRead(feed.book, price()); lastBar = c.t; say(''); draw(first); hero(); news(); }
    else { const b = bars(), x = b[b.length - 1]; if (x.t !== chart.lastT) return draw(false); chart.tick(x); if (Date.now() - tickAt > 1500) { tickAt = Date.now(); hero(); if (performance.now() > busyUntil) arrow(1); } }
  }
  const say = (t) => { $('msg').hidden = !t; $('msg').textContent = t; };
  const nextOpen = () => { let t = Math.ceil(nowS() / 300) * 300; for (let i = 0; i < 2100 && !E.isOpen(t); i++) t += 300; return t; };
  function status() { const open = E.isOpen(nowS()), ok = open && feed.ok && feed.fresh(); $('live').className = 'live' + (ok ? ' on' : ''); $('live').lastElementChild.textContent = !open ? 'Market closed' : ok ? 'Live' : feed.ok ? 'Reconnecting' : 'Connecting'; }
  const put = (id, h) => { const e = $(id); if (e._h !== h) e.innerHTML = e._h = h; };
  function hero() {
    if (!R) return; const c = price(), v = read([], 'm15'), open = E.isOpen(nowS());
    put('h', !open ? 'Gold is closed right now' : v.d ? `Gold is leaning ${v.d > 0 ? 'up' : 'down'}` : 'Gold is going sideways');
    put('s', !open ? `Last price <b>${M(c)}</b>. Opens ${at(nextOpen(), { weekday: 'long' })}.` : v.d ? `<b>${M(c)}</b> now. Next stop <b>${M(goal(v.d))}</b>.` : `<b>${M(c)}</b> now, between <b>${M(goal(-1))}</b> and <b>${M(goal(1))}</b>.`);
    if (ribbon.key !== lastBar + '/' + v.d) { ribbon.key = lastBar + '/' + v.d; ribbon(feed.m5, v.d); }
  }

  // ---------- chart ----------
  const bars = () => (tf === 'm5' ? feed.m5 : tf === 'm15' ? E.resample(feed.m5, 900) : (() => { const own = E.resample(feed.m5, 3600); return feed.h1.filter((b) => b.t < own[1].t).concat(own.slice(1)); })());
  const ema = (B, n) => { let e = B[0].c; return B.map((b) => (e += 2 / (n + 1) * (b.c - e))); }, smma = (B, n) => { let e = B[0].c; return B.map((b) => (e += (b.c - e) / n)); };
  function draw(animate) {
    const B = bars(), V = B.slice(-420), off = B.length - V.length, sec = E.TF[tf].sec, last = V[V.length - 1], fut = []; for (let t = last.t + sec, g = 0; fut.length < Math.max(6, 14400 / sec) && g < 1200; t += sec, g++) if (E.isOpen(t)) fut.push(t);
    const q = R.tf[tf], a = q.atr, c = price(), S = [], add = (k, o) => S.push({ k, ...o }); let lo = c - 3 * a, hi = c + 3 * a; const see = (...p) => { lo = Math.min(lo, ...p); hi = Math.max(hi, ...p); };
    const near = (L, f) => [1, -1].map((d) => L.filter((x) => (f(x) - c) * d > 0.15 * a).sort((x, y) => Math.abs(f(x) - c) - Math.abs(f(y) - c))[0]).filter((x) => x && Math.abs(f(x) - c) < 14 * a); // the closest one above and below, nothing else
    if (on.has('sr')) for (const z of near(q.sr.zones, (z) => z.mid)) { add('zone', { back: 1, lo: z.lo, hi: z.hi, t: z.t, color: z.mid < c ? UP : DN, text: `${z.mid < c ? 'Support' : 'Resistance'} ${M(z.mid)}` }); see(z.lo, z.hi); }
    if (on.has('liq')) for (const x of near(q.liq.pools.filter((x) => (x.p - c) * x.side > 0), (x) => x.p)) { add('line', { p: x.p, t: x.t, color: '#7a3fd1', w: 3, dash: [3, 5], text: `Stops waiting ${x.side > 0 ? 'above' : 'below'} ${M(x.p)}` }); see(x.p); }
    if (on.has('lev')) for (const l of near(R.K.list.filter((l) => l.k !== 'R'), (l) => l.p)) { add('line', { p: l.p, color: '#0b1b33', w: 2, text: `${l.name} ${M(l.p)}` }); see(l.p); }
    if (on.has('pa')) { const h = q.pa.channel; for (const p of [h.up, -h.dn]) add('seg', { t0: h.t0, t1: h.t1, p0: h.mid0 + p, p1: h.mid1 + p, color: FLAT, w: 2 }); see(h.mid1 + h.up, h.mid1 - h.dn); }
    if (on.has('vol')) { const x = q.vol; add('bars', { back: 1, left: 1, width: 0.26, step: x.step, rows: x.bins.map((b) => ({ p: b.p, v: b.v, color: b.p >= x.val && b.p <= x.vah ? 'rgba(247,187,12,.5)' : 'rgba(83,97,122,.18)' })) }); add('line', { p: x.poc, color: '#8a6200', w: 2, text: `Most traded ${M(x.poc)}` }); see(x.poc); }
    if (on.has('heat') && feed.book && book) {
      const top = Math.max(...feed.book.bids.concat(feed.book.asks).map((x) => x.s)) || 1; add('heat', { back: 1, t: V[Math.max(0, V.length - 14)].t, step: 1, rows: [[feed.book.bids, UP], [feed.book.asks, DN]].flatMap(([L, color]) => L.map((x) => ({ p: x.p, v: x.s / top, color }))) });
      for (const [w, color, n] of [[book.wallBid, UP, 'Buy'], [book.wallAsk, DN, 'Sell']]) if (w) { add('line', { p: w.p, color, w: 2, t: last.t, text: `${n} wall ${M(w.p)}` }); see(w.p); }
    }
    chart.data(V, fut, sec); chart.lastT = last.t;
    const ser = (x) => x.slice(off).map((y, i) => ({ time: V[i].t, value: y })), lines = [{ name: '', color: '#1553e0', w: 4, data: ser(ema(B, 200)) }, { name: '', color: '#ff7b72', data: ser(ema(B, 25)) }, { name: '', color: '#5fd08c', data: ser(smma(B, 15)) }];
    if (on.has('delta')) lines.push({ name: 'Delta', bars: true, pane: 1, color: UP, data: V.slice(-300).map((b) => { const d = E.barDelta(b); return { time: b.t, value: d, color: d >= 0 ? UP : DN }; }) });
    chart.lines(lines); if (zoomed !== tf) { zoomed = tf; chart.zoom(innerWidth < 600 ? 64 : 130); }
    keep = { S, range: [lo, hi], T: [last.t, ...fut] }; const me = ++run, t0 = performance.now();
    if (!animate || still || document.hidden) arrow(1); else { busyUntil = t0 + 700; const step = (n) => { if (me !== run) return; const u = Math.min(1, (n - t0) / 650); arrow(1 - (1 - u) ** 3); if (u < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); }
    buttons();
  }
  function arrow(grown) { // from the live price to the next level; it grows after a click
    const v = read([...on]), c = price(), end = v.d ? goal(v.d) : c, T = keep.T, n = (T.length - 1) * 0.8, k = Math.max(1, Math.round(grown * n)), pts = []; for (let i = 0; i <= k; i++) { const z = Math.min(1, i / n); pts.push([T[i], c + (end - c) * z * z * (3 - 2 * z)]); }
    chart.shapes(keep.S.concat({ k: 'arrow', pts: pts.length > 3 ? [...pts.slice(0, -2), pts[pts.length - 1]] : pts, color: v.d > 0 ? UP : v.d < 0 ? DN : FLAT, w: v.s > 0.35 ? 11 : 8, text: grown === 1 && v.d ? `Next ${M(end)}` : '' }), [Math.min(keep.range[0], end), Math.max(keep.range[1], end)]);
  }
  function buttons() {
    const v = read([...on]), names = on.size > 2 ? `${on.size} indicators together` : [...on].map((k) => NAME[k]).join(' + ') || 'Everything together', all = read([]).d, f = document.activeElement && document.activeElement.closest && document.activeElement.closest('#pick button');
    put('t', `${esc(names)}: <span class="${cl(v.d)}">${ar(v.d)} ${v.d > 0 ? 'up' : v.d < 0 ? 'down' : 'sideways'}</span>`);
    put('pick', `<button data-k="" aria-pressed="${!on.size}">Overall<i class="${cl(all)}">${ar(all)}</i></button>` + Object.keys(NAME).map((k) => { const d = read([k]).d, no = k === 'heat' && !book; return `<button data-k="${k}" aria-pressed="${on.has(k)}"${no ? ' disabled title="Waiting for live orders"' : ''}>${esc(NAME[k])}<i class="${cl(d)}">${ar(d)}</i></button>`; }).join(''));
    if (f && !$('pick').contains(document.activeElement)) { const b = $('pick').querySelector(`[data-k="${f.dataset.k}"]`); if (b) b.focus({ preventScroll: true }); }
    for (const b of $('tf').children) b.setAttribute('aria-pressed', b.dataset.k === tf);
  }
  $('pick').onclick = (e) => { const b = e.target.closest('button'); if (!b || !R) return; const k = b.dataset.k; if (!k) on.clear(); else if (on.has(k)) on.delete(k); else on.add(k); draw(true); };
  $('tf').onclick = (e) => { const b = e.target.closest('button'); if (b && R) { tf = b.dataset.k; draw(true); } };

  // ---------- today's red US news: one question, one answer ----------
  const PLAIN = { NFP: 'jobs report', CPI: 'inflation (CPI)', PPI: 'factory inflation (PPI)', PCE: 'inflation (PCE)', FOMC: 'Fed interest rates', 'Fed speech': 'Fed speech', ADP: 'private jobs (ADP)', 'Jobless Claims': 'jobless claims', JOLTS: 'job openings', 'Retail Sales': 'retail sales', 'UoM Sentiment': 'consumer mood', 'Consumer Confidence': 'consumer confidence' };
  const plain = (x) => PLAIN[x.fam] || x.name, big = (d) => `<svg viewBox="0 0 80 90" aria-hidden="true"><path${d < 0 ? ' transform="rotate(180 40 45)"' : ''} d="M40 2L78 44H54V88H26V44H2Z" fill="currentColor"/></svg>`;
  const box = (q, d, word, small, k = '') => `<div><p>${q}</p><div class="huge ${cl(d)} ${k}">${d ? big(d) : ''}${word}</div><small>${small}</small></div>`;
  const NY = { timeZone: 'America/New_York' }, day = (t) => new Date(t * 1000).toLocaleDateString('en-US', NY), hour = (t) => +new Date(t * 1000).toLocaleString('en-US', { ...NY, hour: 'numeric', hourCycle: 'h23' });
  function news() {
    const W = window.newsWeek && window.newsWeek(); if (!W || !R) return; const n = nowS(), red = W.filter((x) => x.hi && hour(x.ts / 1000) >= 8 && hour(x.ts / 1000) < 17), T = new Map();
    for (const x of red) { const t = x.ts / 1000; if (day(t) === day(n)) T.set(t, (T.get(t) || []).concat(x)); }
    const L = [...T].sort((a, b) => a[0] - b[0]), title = (X) => { const P = [...new Set(X.map(plain))]; return P.length > 1 ? P.slice(0, -1).join(', ') + ' and ' + P[P.length - 1] : P[0]; }, v = read([], 'm15'), c = price();
    const next = box('Where can gold go next?', v.d, v.d ? M(goal(v.d)) : 'Sideways', v.d ? `From ${M(c)} now` : `Between ${M(goal(-1))} and ${M(goal(1))}`, v.d ? '' : 'word');
    $('ns').hidden = L.length < 2;
    if (!L.length) { const f = red.find((x) => x.future); put('nt', 'No big US news today'); put('q', box('Next big US news', 0, f ? esc(at(f.ts / 1000, { weekday: 'short', hour: undefined, minute: undefined })) : 'None yet', f ? `${esc(plain(f))}, ${at(f.ts / 1000)}` : 'Nothing more on this week\'s calendar', 'word') + next); return; }
    // open on the release that just came out (last 3 hours) or the next one, else the last one
    const auto = L.find((g) => g[0] <= n && n < g[0] + 10800) || L.find((g) => g[0] > n) || L[L.length - 1], g = L.find((x) => x[0] === pickedNews) || auto, [t, X] = g;
    put('ns', L.map((x) => `<button data-t="${x[0]}" aria-pressed="${x === g}">${at(x[0])}</button>`).join('')); put('nt', `Today's news: ${esc(title(X))}`);
    const B = window.newsCalls && window.newsCalls(), k = B && B.calls.find((x) => x.t === t);
    if (n < t) {
      const d = k ? k.d : 0, m = stats && Math.max(...X.map((x) => (stats.impact[x.fam] ? stats.impact[x.fam].m30 : 0)));
      put('q', (d ? box('Will gold go up?', d, d > 0 ? 'Yes' : 'No', `A slight lean, not a sure thing. News at ${at(t)}`) : box('Will gold go up?', 0, k ? 'Too close' : 'Soon', k ? `No lean either way. News at ${at(t)}` : `The answer is on its way. News at ${at(t)}`, 'word')) + (m ? box('How far can it move?', 0, M(m / 100 * c), 'The usual move in 30 minutes, either way') : next)); return;
    }
    const i = feed.m5.findIndex((b) => b.t === t - (t % 300)), before = i > 0 && feed.m5[i - 1].c, done = n >= t + 1800, z = done ? feed.m5.find((b) => b.t === t - (t % 300) + 1500) : feed.m5[feed.m5.length - 1], mv = before && z ? z.c - before : k && k.out ? k.out.move : null;
    if (mv == null) { put('q', box('Did gold go up?', 0, 'No price', 'The live feed has no candle for that time', 'word') + next); return; }
    const d = Math.abs(mv) < 0.5 ? 0 : Math.sign(mv); put('q', box(done ? 'Did gold go up?' : 'Is gold going up?', d, d > 0 ? 'Yes' : 'No', d ? `It ${d > 0 ? 'rose' : 'fell'} ${M(Math.abs(mv))} in ${done ? '30 minutes' : 'the first minutes so far'}` : 'It barely moved') + next);
  }
  $('ns').onclick = (e) => { const b = e.target.closest('button'); if (b) { pickedNews = +b.dataset.t; news(); const f = $('ns').querySelector(`[data-t="${pickedNews}"]`); if (f) f.focus({ preventScroll: true }); } };

  fetch('live-stats.json?v=20261223g').then((r) => r.json()).then((j) => { stats = j; news(); }).catch(() => {});
  const refresh = () => { status(); hero(); news(); }; setInterval(refresh, 10000); [1200, 3000, 6000].forEach((ms) => setTimeout(refresh, ms)); feed.start();
})();
