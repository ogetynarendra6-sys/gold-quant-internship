// The home page: the Main map (1H side, 15m setup, 5m entry, one arrow), and one yes or no about today's US news. All the detail is on details.html.
(function () {
  const E = window.GoldEngine, $ = (id) => document.getElementById(id), esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  let tz = store.get('gm_tz') || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; try { new Intl.DateTimeFormat('en', { timeZone: tz }); } catch (e) { tz = 'UTC'; } window.GM_TZ = tz;
  const nowS = () => Date.now() / 1000, M = (x) => '$' + Math.round(x).toLocaleString('en-US'), at = (t, o) => new Date(t * 1000).toLocaleString('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit', ...o });
  const UP = '#0c7a3d', DN = '#c81e1e', FLAT = '#53617a', still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const NAME = { pa: 'Price action', sr: 'Support & resistance', liq: 'Liquidity', lev: 'Levels', vol: 'Volume', delta: 'Delta', heat: 'Order heatmap' }, HEAT = 0.1; // the heatmap has no past to test, so it counts only when it is chosen
  const chart = window.GoldChart($('chart'), () => tz), ribbon = window.GoldRibbon($('rib')), feed = window.GoldFeed(onFeed), on = new Set(), map = window.MainMap(() => { if (R) { hero(); news(); if (mapOn) draw(false); } });
  let R = null, book = null, tf = 'm5', lastBar = 0, stats = null, run = 0, zoomed = '', keep = { S: [], range: [0, 0] }, pickedNews = null, bookAt = 0, tickAt = 0, busyUntil = 0, mapOn = true, shown = ''; // mapOn: the Main map, off when single indicators are looked at

  // ---------- the arrow: the chosen reads, each by its weight. Nothing chosen means all of them ----------
  const price = () => feed.m5[feed.m5.length - 1].c, cl = (d) => (d > 0 ? 'up' : d < 0 ? 'dn' : ''), ar = (d) => (d > 0 ? '▲' : d < 0 ? '▼' : '•');
  function read(keys, k = tf) {
    let s = 0, w = 0; for (const x of keys.length ? keys : Object.keys(E.WEIGHT)) { const v = x === 'heat' ? book : R.tf[k][x], q = x === 'heat' ? HEAT : E.WEIGHT[x]; if (v) { s += q * v.dir; w += q; } }
    s = w ? s / w : 0; return { d: Math.abs(s) < 0.02 ? 0 : Math.sign(s), s: Math.abs(s) };
  }
  const goal = (d) => { const x = d > 0 ? R.up : R.down, c = price(); return Math.abs(x.p - c) < R.tf.m15.atr * 1.2 || (x.p - c) * d <= 0 ? x.next : x.p; };

  function onFeed(kind) {
    status(); if (!feed.ok) { if (kind === 'error') say('The live gold feed did not answer. It retries every minute.'); return; }
    if (kind === 'book') { if (R && Date.now() - bookAt > 3000) { bookAt = Date.now(); book = E.bookRead(feed.book, price()); buttons(); if (mapOn) panel(); if (on.has('heat')) draw(false); } return; }
    if (kind === 'status') { if (!feed.book && book) { book = null; on.delete('heat'); if (R) draw(false); } return; }
    if (kind === 'error') return;
    const closed = feed.m5.filter((b) => b.t + 300 <= nowS()), c = closed[closed.length - 1]; if (closed.length < 1000) return say('Not enough history from the feed yet. It retries every minute.');
    if (kind === 'history' || c.t !== lastBar) { const first = !R; const H = E.hours(closed, feed.h1, c.t + 300); R = E.analyze(closed.slice(-1101), H); map.update(closed, H); book = E.bookRead(feed.book, price()); lastBar = c.t; say(''); draw(first); hero(); news(); }
    else { const b = bars(), x = b[b.length - 1]; if (x.t !== chart.lastT) return draw(false); chart.tick(x); if (Date.now() - tickAt > 1500) { tickAt = Date.now(); hero(); if (performance.now() > busyUntil) arrow(1); } }
  }
  const say = (t) => { $('msg').hidden = !t; $('msg').textContent = t; };
  const nextOpen = () => { let t = Math.ceil(nowS() / 300) * 300; for (let i = 0; i < 2100 && !E.isOpen(t); i++) t += 300; return t; };
  function status() { const open = E.isOpen(nowS()), ok = open && feed.ok && feed.fresh(); $('live').className = 'live' + (ok ? ' on' : ''); $('live').lastElementChild.textContent = !open ? 'Market closed' : ok ? 'Live' : feed.ok ? 'Reconnecting' : 'Connecting'; }
  const put = (id, h) => { const e = $(id); if (e._h !== h) e.innerHTML = e._h = h; };
  function hero() {
    if (!R) return; const c = price(), v = { d: trend() }, open = E.isOpen(nowS());
    const a = answer(); if (!a) return;
    put('h', open ? TITLE(a) : 'Gold is closed right now');
    put('s', open ? `<b>${M(c)}</b> now. ${esc(a.next)}` : `Last price <b>${M(c)}</b>. Opens ${at(nextOpen(), { weekday: 'long' })}.`); if (mapOn) panel();
    if (ribbon.key !== lastBar + '/' + v.d) { ribbon.key = lastBar + '/' + v.d; ribbon(feed.m5, v.d); }
  }

  // ---------- the Main map: 1H side, 15m setup, 5m entry, one answer ----------
  
  const bigNews = () => { const W = window.newsWeek && window.newsWeek(), n = nowS(); return W ? W.filter((x) => x.hi && x.ts / 1000 > n - 900).map((x) => ({ t: x.ts / 1000, name: "Big US news, " + plain(x) + ",", x })).sort((a, b) => a.t - b.t)[0] || null : null; };
  const answer = () => map.answer(feed.m5[feed.m5.length - 1], bigNews()), trend = () => { const a = map.get(); return a ? a.now.h1 : 0; };
  const P1 = (x) => '$' + x.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const TITLE = (a) => (a.state === 'enter' ? (a.side > 0 ? 'Buy setup now' : 'Sell setup now') : a.state === 'ready' ? (a.side > 0 ? 'Get ready to buy' : 'Get ready to sell') : 'Wait, no entry yet');
  function panel() {
    const a = answer(); if (!a) return; const open = E.isOpen(nowS()), K = ['Price action', 'Levels', 'Volume', 'Buying and selling'], go = a.state === 'enter', tag = (d, t) => `<strong class="${cl(d)}">${ar(d)} ${t}</strong>`, p1 = P1;
    put('t', `Main map <small>(1H) (15m) (5m)</small>`);
    $('ans').className = 'ans ' + (open && go ? (a.side > 0 ? 'buy' : 'sell') : open && a.state === 'ready' ? 'ready' : '');
    put('ans', `<strong>${open ? { enter: a.side > 0 ? '▲ BUY' : '▼ SELL', ready: 'GET READY' }[a.state] || 'WAIT' : 'CLOSED'}</strong><span>${open ? (go ? '1H, 15m and 5m agree. Always place the stop. Demo account only.' : esc(a.next)) : `Opens ${at(nextOpen(), { weekday: 'long' })}.`}</span>` + (go && open ? `<dl><div><dt>Entry</dt><dd>${p1(a.trade.entry)}</dd></div><div><dt>Stop, ${p1(a.trade.risk)} away</dt><dd>${p1(a.trade.stop)}</dd></div><div><dt>Target, ${p1(a.trade.risk * 2)} away</dt><dd>${p1(a.trade.target)}</dd></div></dl>` : ''));
    put('steps', `<li><b>1H</b>${tag(a.h1, a.h1 > 0 ? 'Look for buys only' : 'Look for sells only')}<span>Price is ${a.h1 > 0 ? 'above' : 'below'} the blue 1H line at ${M(a.line)}.</span></li>`
      + `<li><b>15m</b>${tag(a.lead, a.lead ? `${a.count} of 4 point ${a.lead > 0 ? 'up' : 'down'}` : 'No side yet')}<span class="four">${K.map((k, i) => `<em class="${cl(a.four[i])}">${ar(a.four[i])} ${k}</em>`).join('')}</span></li>`
      + `<li><b>5m</b>${a.trade ? tag(a.side, go ? 'Entry is on' : 'Already started') : a.ready ? tag(a.ready, `Close ${a.ready > 0 ? 'above' : 'below'} ${p1(a.trigger)}`) : '<strong>No entry yet</strong>'}<span>${a.trade ? `Entry ${p1(a.trade.entry)}, stop ${p1(a.trade.stop)}, target ${p1(a.trade.target)}.` : a.ready ? 'That close is the entry.' : 'Opens only when 1H and 15m agree.'}</span></li>`);
    const d = map.dollar(), D = d == null ? 0 : Math.abs(d) < 0.03 ? 0 : Math.sign(d), w = book, B = w ? (Math.abs(w.ratio) < 0.1 ? 0 : Math.sign(w.ratio)) : 0, n = bigNews(), done = a.done.slice(-5);
    put('mood', `<li><b>Big players</b><span>${w ? `${B ? `More ${B > 0 ? 'buy' : 'sell'} orders are waiting.` : 'Buy and sell orders are about equal.'} ${w.wallBid ? `Biggest buy order ${M(w.wallBid.p)}.` : ''} ${w.wallAsk ? `Biggest sell order ${M(w.wallAsk.p)}.` : ''}` : 'Waiting for the order book.'}</span></li>`
      + `<li><b>US dollar</b><span>${d == null ? 'No live dollar price right now.' : D ? `${D > 0 ? 'Up' : 'Down'} ${Math.abs(d).toFixed(2)}% in the last hour. That usually ${D > 0 ? 'pulls gold down' : 'lifts gold'}.` : 'Flat in the last hour.'}</span></li>`
      + `<li><b>US news</b><span>${n ? `Next big one: ${esc(plain(n.x))}, ${at(n.t, { weekday: 'short' })}. No entries 15 minutes before and after.` : 'No big US news left this week.'}</span></li>`
      + `<li><b>Last ${done.length || ''} signals</b><span>${done.length ? `${done.filter((x) => x.R > 0).length} right, ${done.filter((x) => x.R <= 0).length} wrong. Last one: ${done[done.length - 1].side > 0 ? 'buy' : 'sell'} at ${M(done[done.length - 1].entry)}, ${{ target: 'reached the target', stop: 'hit the stop', time: 'ran out of time' }[done[done.length - 1].hit]}.` : 'None in the last days.'}</span></li>`);
    const key = [a.state, a.side, a.h1, a.trigger].join(); if (key !== shown) { shown = key; draw(true); }
  }
  function mapShapes(V, c) { // everything the trade needs, each with its timeframe in brackets
    const a = answer(), S = [], add = (k, o) => S.push({ k, ...o }), o = map.get(), seen = [c]; if (!a || !o) return { S, range: [c, c], pts: null };
    const near = o.known.concat(o.now.zone ? [{ p: o.now.zone.hi, name: 'Top of busy zone' }, { p: o.now.zone.lo, name: 'Bottom of busy zone' }] : []), reach = (o.now.stop || 10) * 3;
    for (const d of [1, -1]) { const x = near.filter((l) => (l.p - c) * d > 1 && Math.abs(l.p - c) < reach).sort((p, q) => Math.abs(p.p - c) - Math.abs(q.p - c))[0]; if (x) { add('line', { p: x.p, color: FLAT, w: 1.5, dash: [6, 5], text: `(15m) ${x.name} ${M(x.p)}` }); seen.push(x.p); } }
    if (a.trade) { const x = a.trade; add('zone', { back: 1, lo: Math.min(x.entry, x.target), hi: Math.max(x.entry, x.target), t: x.t, color: UP }); add('zone', { back: 1, lo: Math.min(x.entry, x.stop), hi: Math.max(x.entry, x.stop), t: x.t, color: DN });
      for (const [p, color, text] of [[x.entry, '#0b1b33', '(5m) Entry'], [x.stop, DN, 'Stop'], [x.target, UP, 'Target']]) { add('line', { p, t: x.t, color, w: 2.5, right: 1, text: `${text} ${P1(p)}` }); seen.push(p); } }
    else if (a.trigger) { add('line', { p: a.trigger, color: a.side > 0 ? UP : DN, w: 2.5, right: 1, text: `(5m) ${a.side > 0 ? 'Buy above' : 'Sell below'} ${P1(a.trigger)}` }); seen.push(a.trigger); }
    if (Math.abs(a.line - c) < reach * 0.7) seen.push(a.line);
    const d = a.side || a.h1, end = a.trade ? a.trade.target : c + d * (o.now.stop || 10) * (a.ready ? 2 : 1.2); seen.push(end, c - d * 5);
    return { S, range: [Math.min(...seen), Math.max(...seen)], d, end, strong: !!a.trade, text: a.trade ? (a.side > 0 ? 'Buy' : 'Sell') : a.ready ? `(1H) (15m) ${a.ready > 0 ? 'up' : 'down'}, wait for (5m)` : `(1H) ${d > 0 ? 'up' : 'down'}, wait` };
  }

  // ---------- chart ----------
  const bars = () => (tf === 'm5' ? feed.m5 : tf === 'm15' ? E.resample(feed.m5, 900) : (() => { const own = E.resample(feed.m5, 3600); return feed.h1.filter((b) => b.t < own[1].t).concat(own.slice(1)); })());
  const ema = (B, n) => { let e = B[0].c; return B.map((b) => (e += 2 / (n + 1) * (b.c - e))); }, smma = (B, n) => { let e = B[0].c; return B.map((b) => (e += (b.c - e) / n)); };
  function draw(animate) {
    const B = bars(), V = B.slice(-420), off = B.length - V.length, sec = E.TF[tf].sec, last = V[V.length - 1], fut = []; for (let t = last.t + sec, g = 0; fut.length < Math.max(6, (mapOn && innerWidth < 600 ? 7200 : 14400) / sec) && g < 1200; t += sec, g++) if (E.isOpen(t)) fut.push(t);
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
    if (mapOn) { // the blue line is the 200 average of the 1H chart, stepped onto the 5m candles
      const H = E.hours(feed.m5.filter((b) => b.t + 300 <= nowS()), feed.h1, last.t + 300), h = window.MapRule.ema(H.map((b) => b.c), 2 / 201); let j = -1;
      lines[0].data = V.map((b) => { while (j + 1 < H.length && H[j + 1].t + 3600 <= b.t + 300) j++; return { time: b.t, value: h[Math.max(0, j)] }; });
    }
    chart.lines(lines); if (zoomed !== tf) { zoomed = tf; chart.zoom(innerWidth < 600 ? 64 : 130); }
    const X = mapOn ? mapShapes(V, c) : null; keep = X ? { ...X, T: [last.t, ...fut.slice(0, 36)] } : { S, range: [lo, hi], T: [last.t, ...fut] }; const me = ++run, t0 = performance.now();
    if (!animate || still || document.hidden) arrow(1); else { busyUntil = t0 + 700; const step = (n) => { if (me !== run) return; const u = Math.min(1, (n - t0) / 650); arrow(1 - (1 - u) ** 3); if (u < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); }
    buttons();
  }
  function arrow(grown) { // from the live price to the next level; it grows after a click
    const m = mapOn ? keep : null, v = m ? { d: m.d || 0, s: m.strong ? 1 : 0 } : read([...on]), c = price(), end = m ? m.end ?? c : v.d ? goal(v.d) : c, T = keep.T, n = (T.length - 1) * 0.8, k = Math.max(1, Math.round(grown * n)), pts = []; for (let i = 0; i <= k; i++) { const z = Math.min(1, i / n); pts.push([T[i], c + (end - c) * z * z * (3 - 2 * z)]); }
    chart.shapes(keep.S.concat({ k: 'arrow', pts: pts.length > 3 ? [...pts.slice(0, -2), pts[pts.length - 1]] : pts, color: v.d > 0 ? UP : v.d < 0 ? DN : FLAT, w: v.s > 0.35 ? 11 : 8, dash: m && !m.strong ? [14, 10] : null, text: grown === 1 && v.d ? (m ? m.text : `Next ${M(end)}`) : '' }), [Math.min(keep.range[0], end), Math.max(keep.range[1], end)]);
  }
  function buttons() {
    const v = read([...on]), names = on.size > 2 ? `${on.size} indicators together` : [...on].map((k) => NAME[k]).join(' + ') || 'Everything together', f = document.activeElement && document.activeElement.closest && document.activeElement.closest('#pick button');
    if (!mapOn) put('t', `${esc(names)}: <span class="${cl(v.d)}">${ar(v.d)} ${v.d > 0 ? 'up' : v.d < 0 ? 'down' : 'sideways'}</span>`);
    put('pick', `<button data-k="" aria-pressed="${mapOn}">Main map</button>` + Object.keys(NAME).map((k) => { const d = read([k]).d, no = k === 'heat' && !book; return `<button data-k="${k}" aria-pressed="${on.has(k)}"${no ? ' disabled title="Waiting for live orders"' : ''}>${esc(NAME[k])}<i class="${cl(d)}">${ar(d)}</i></button>`; }).join(''));
    if (f && !$('pick').contains(document.activeElement)) { const b = $('pick').querySelector(`[data-k="${f.dataset.k}"]`); if (b) b.focus({ preventScroll: true }); }
    for (const b of $('tf').children) b.setAttribute('aria-pressed', b.dataset.k === tf);
  }
  $('pick').onclick = (e) => { const b = e.target.closest('button'); if (!b || !R) return; const k = b.dataset.k; if (!k) on.clear(); else if (on.has(k)) on.delete(k); else on.add(k); mode(!on.size); };
  function mode(x) { mapOn = x; if (x) tf = 'm5'; $('map').hidden = !x; $('tf').hidden = x; $('ma').textContent = x ? '200 average (1H)' : 'MA 200'; shown = ''; if (x) panel(); else draw(true); }
  $('more').onclick = () => { const x = $('pick').hidden; $('pick').hidden = !x; $('more').setAttribute('aria-expanded', x); if (!x && !mapOn) { on.clear(); mode(true); } };
  $('tf').onclick = (e) => { const b = e.target.closest('button'); if (b && R) { tf = b.dataset.k; draw(true); } };

  // ---------- today's red US news: one question, one answer ----------
  const PLAIN = { NFP: 'jobs report', CPI: 'inflation (CPI)', PPI: 'factory inflation (PPI)', PCE: 'inflation (PCE)', FOMC: 'Fed interest rates', 'Fed speech': 'Fed speech', ADP: 'private jobs (ADP)', 'Jobless Claims': 'jobless claims', JOLTS: 'job openings', 'Retail Sales': 'retail sales', 'UoM Sentiment': 'consumer mood', 'Consumer Confidence': 'consumer confidence' };
  const plain = (x) => PLAIN[x.fam] || x.name, big = (d) => `<svg viewBox="0 0 80 90" aria-hidden="true"><path${d < 0 ? ' transform="rotate(180 40 45)"' : ''} d="M40 2L78 44H54V88H26V44H2Z" fill="currentColor"/></svg>`;
  const box = (q, d, word, small, k = '') => `<div><p>${q}</p><div class="huge ${cl(d)} ${k}">${d ? big(d) : ''}${word}</div><small>${small}</small></div>`;
  const NY = { timeZone: 'America/New_York' }, day = (t) => new Date(t * 1000).toLocaleDateString('en-US', NY), hour = (t) => +new Date(t * 1000).toLocaleString('en-US', { ...NY, hour: 'numeric', hourCycle: 'h23' });
  function news() {
    const W = window.newsWeek && window.newsWeek(); if (!W || !R) return; const n = nowS(), red = W.filter((x) => x.hi && hour(x.ts / 1000) >= 8 && hour(x.ts / 1000) < 17), T = new Map();
    for (const x of red) { const t = x.ts / 1000; if (day(t) === day(n)) T.set(t, (T.get(t) || []).concat(x)); }
    const L = [...T].sort((a, b) => a[0] - b[0]), title = (X) => { const P = [...new Set(X.map(plain))]; return P.length > 1 ? P.slice(0, -1).join(', ') + ' and ' + P[P.length - 1] : P[0]; }, c = price(), d1 = trend();
    const next = box('Which way is the 1H trend?', d1, d1 ? (d1 > 0 ? 'Up' : 'Down') : 'Soon', d1 ? `${M(c)} now. The Main map shows when to enter` : 'Reading the chart', d1 ? '' : 'word');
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

  fetch('live-stats.json?v=20261223m').then((r) => r.json()).then((j) => { stats = j; news(); }).catch(() => {});
  const refresh = () => { status(); hero(); news(); }; setInterval(refresh, 10000); [1200, 3000, 6000].forEach((ms) => setTimeout(refresh, ms)); map.start(); feed.start();
})();
