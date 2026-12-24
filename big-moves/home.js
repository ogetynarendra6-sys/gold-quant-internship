// The home page: the Main map (one answer for the Asia, US and other hours), and one yes or no about today's US news. All the detail is on details.html.
(function () {
  const E = window.GoldEngine, $ = (id) => document.getElementById(id), esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  let tz = store.get('gm_tz') || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; try { new Intl.DateTimeFormat('en', { timeZone: tz }); } catch (e) { tz = 'UTC'; } window.GM_TZ = tz;
  const nowS = () => Date.now() / 1000, M = (x) => '$' + Math.round(x).toLocaleString('en-US'), at = (t, o) => new Date(t * 1000).toLocaleString('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit', ...o });
  const UP = '#0c7a3d', DN = '#c81e1e', FLAT = '#53617a', still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const NAME = { pa: 'Price action', sr: 'Support & resistance', liq: 'Liquidity', lev: 'Levels', vol: 'Volume', delta: 'Delta', heat: 'Order heatmap' }, HEAT = 0.1; // the heatmap has no past to test, so it counts only when it is chosen
  const chart = window.GoldChart($('chart'), () => tz), ribbon = window.GoldRibbon($('rib')), feed = window.GoldFeed(onFeed), on = new Set(), map = window.DayMap(() => tz, () => { if (R) { hero(); news(); } });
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
  const first = (t) => t.match(/^.*?\.(?=\s|$)/)[0]; // the hero needs one sentence, the map has the rest
  function hero() {
    if (!R) return; const c = price(), open = E.isOpen(nowS());
    const a = answer();
    put('h', open ? esc(a.title) : 'Gold is closed');
    put('s', open ? `<b>${M(c)}</b> now. ${esc(first(a.text))}` : `Last price <b>${M(c)}</b>. ${first(closedText())}`); if (mapOn) panel();
    const d = open && a.state !== 'watch' ? a.side : 0; if (ribbon.key !== lastBar + '/' + d) { ribbon.key = lastBar + '/' + d; ribbon(feed.m5, d); } // the big arrow says the same as the headline
  }

  // ---------- the Main map: what to do in this part of the day ----------
  const bigNews = () => { const W = window.newsWeek && window.newsWeek(), n = nowS(); return W ? W.filter((x) => x.hi && x.ts / 1000 > n).map((x) => ({ t: x.ts / 1000, x })).sort((a, b) => a.t - b.t)[0] || null : null; };
  const answer = () => map.answer(feed.m5[feed.m5.length - 1]), trend = () => map.trend(), P1 = E.money;
  const span = (a, h) => `${at(a)} to ${at(a + h * 3600)}`;
  function panel() {
    const a = answer(), open = E.isOpen(nowS()), go = open && a.state === 'enter', live = open && a.trade, w = a.w, e = a.eve, c = price(), li = (k, on, name, time, body) => `<li${on ? ' class="now"' : ''}><b>${name}</b>${on ? '<em>Now</em>' : ''}<strong>${time}</strong>${body}</li>`;
    $('ans').className = 'ans ' + (go ? (a.side > 0 ? 'buy' : 'sell') : open && a.state === 'ready' ? 'ready' : '');
    put('ans', `<strong>${!open ? 'CLOSED' : { enter: a.side > 0 ? '▲ BUY' : '▼ SELL', ready: 'GET READY', watch: 'WATCH ONLY', running: 'TOO LATE' }[a.state] || 'WAIT'}</strong><span>${open ? esc(a.text) : closedText()}</span>`
      + (live ? `<dl><div><dt>Entry</dt><dd>${P1(a.trade.entry)}</dd></div><div><dt>Stop, ${P1(a.trade.risk)} away</dt><dd>${P1(a.trade.stop)}</dd></div><div><dt>Target, ${P1(a.trade.risk * 3)} away</dt><dd>${P1(a.trade.target)}</dd></div></dl>` : ''));
    // how often it is wrong, always next to the signal
    const N = a.done.filter((x) => !x.skip && x.box && (!x.trade || !x.trade.open)), T = N.filter((x) => x.trade), won = T.filter((x) => x.trade.R > 0).length;
    put('odds', `<div><b>Most of these trades lose</b><span>In past tests 42 of 100 Asia trades made money and 58 lost. A win paid about twice what a loss cost. Ten losses in a row happened.</span></div>`
      + `<div><b>${N.length ? `Last ${N.length} evenings on these prices` : 'Recent evenings'}</b><span>${N.length ? `<i class="up">${won} won</i>, <i class="dn">${T.length - won} lost</i>, ${N.length - T.length} had no trade.` : 'No finished evening in the live prices yet.'}</span></div>`
      + `<div><b>Demo account only</b><span>This is a study, not advice. It has not been proven with real money.</span></div>`);
    // the three parts of the day; a part that is over shows its next date
    const n = nowS(), A = w.k === 'asia' ? w.asia : map.next('asia', n), U = w.k === 'us' ? w.us : map.next('us', n), day = (t) => (t - n > 43200 ? { weekday: 'short' } : {}), when = (t) => (t ? at(t, day(t)) + ' to ' + at(t + 10800) : 'Closed');
    const drift = e.drift && n < w.asia + 10800 && !e.skip, d = -e.drift;
    put('steps', li('asia', open && w.k === 'asia', 'Asia', when(A), drift ? `<span>Gold went <i class="${cl(e.drift)}">${e.drift > 0 ? 'up' : 'down'} ${M(Math.abs(e.to - e.from))}</i> before the open, so only a <i class="${cl(d)}">${d > 0 ? 'buy' : 'sell'}</i> counts.${e.box && n >= w.asia ? ` Box: ${M(e.box.lo)} to ${M(e.box.hi)}.` : ''}</span>` : '<span>The only hours with an entry. The arrow comes when a 5m candle closes outside the first 30 minutes, against the earlier move.</span>')
      + li('us', open && w.k === 'us', 'US', when(U), a.us ? `<span>Price began in the ${a.us.edge > 0 ? 'top quarter' : a.us.edge < 0 ? 'bottom quarter' : 'middle'} of its last 12 hours, and the 1H trend is ${trend() > 0 ? 'up' : 'down'}. ${a.us.side ? 'They agree.' : 'They do not agree.'}</span>` : '<span>The biggest moves, but no entry rule held up. The map shows a lean, to watch and learn.</span>')
      + li('other', open && w.k === 'other', 'All other hours', 'Wait', '<span>London and the quiet hours. No entry rule has been solid enough here yet.</span>'));
    const D0 = map.dollar(), D = D0 == null ? 0 : Math.abs(D0) < 0.03 ? 0 : Math.sign(D0), B0 = book, B = B0 ? (Math.abs(B0.ratio) < 0.1 ? 0 : Math.sign(B0.ratio)) : 0, x = bigNews(), h = trend();
    put('mood', `<li><b>1H trend</b><span>${h ? `Price is ${h > 0 ? 'above' : 'below'} the 1H 200 average, ${M(map.line())}. The bigger trend is ${h > 0 ? 'up' : 'down'}.` : 'Reading the chart.'}</span></li>`
      + `<li><b>Big players</b><span>${B0 ? `${B ? `More ${B > 0 ? 'buy' : 'sell'} orders are waiting.` : 'Buy and sell orders are about equal.'} ${B0.wallBid ? `Biggest buy order ${M(B0.wallBid.p)}.` : ''} ${B0.wallAsk ? `Biggest sell order ${M(B0.wallAsk.p)}.` : ''}` : 'Waiting for the order book.'}</span></li>`
      + `<li><b>US dollar</b><span>${D0 == null ? 'No live dollar price right now.' : D ? `${D > 0 ? 'Up' : 'Down'} ${Math.abs(D0).toFixed(2)}% in the last hour. That usually ${D > 0 ? 'pulls gold down' : 'lifts gold'}.` : 'Flat in the last hour.'}</span></li>`
      + `<li><b>US news</b><span>${x ? `Next big one: ${esc(plain(x.x))}, ${at(x.t, { weekday: 'short' })}. Expect a bigger move, either way.` : 'No big US news left this week.'}</span></li>`);
    const key = [a.mode, a.state, a.side, a.trigger, a.eve.box && a.eve.box.done].join(); if (key !== shown) { shown = key; draw(true); }
  }
  const closedText = () => { const t = map.next('asia', nowS()); return `Gold opens ${at(nextOpen(), { weekday: 'long' })}.${t ? ` The next Asia hours with a possible entry are ${at(t, { weekday: 'long', month: 'short', day: 'numeric' })}.` : ''}`; };
  function mapShapes(V, c) { // the box, the entry, the stop and the target, and where each part of the day starts
    const a = answer(), S = [], add = (k, o) => S.push({ k, ...o }), seen = [c], w = a.w, b = a.eve.box, n = nowS();
    for (const [t, text] of [[w.asia, 'Asia'], [w.asia + 10800, 'Asia ends'], [w.us, 'US'], [w.us + 10800, 'US ends']]) if (t < n + (innerWidth < 600 ? 6600 : 13800)) add('vline', { t, text }); // later than that is off the chart
    if (b && n < w.asia + 21600) { add('zone', { back: 1, lo: b.lo, hi: b.hi, t: w.asia, t1: w.asia + 10800, color: '#c98f00', text: innerWidth < 600 || tf !== 'm5' ? '' : `Box ${M(b.lo)} to ${M(b.hi)}` }); seen.push(b.lo, b.hi); }
    if (a.trade) { const x = a.trade; add('zone', { back: 1, lo: Math.min(x.entry, x.target), hi: Math.max(x.entry, x.target), t: x.t, color: UP }); add('zone', { back: 1, lo: Math.min(x.entry, x.stop), hi: Math.max(x.entry, x.stop), t: x.t, color: DN });
      for (const [p, color, text] of [[x.entry, '#0b1b33', 'Entry'], [x.stop, DN, 'Stop'], [x.target, UP, 'Target']]) { add('line', { p, t: x.t, color, w: 2.5, right: 1, text: `${text} ${P1(p)}` }); seen.push(p); } }
    else if (a.trigger) { add('line', { p: a.trigger, color: a.side > 0 ? UP : DN, w: 2.5, right: 1, text: `${a.side > 0 ? 'Buy above' : 'Sell below'} ${P1(a.trigger)}` }); seen.push(a.trigger); }
    if (a.us) for (const [p, text] of [[a.us.hi, '12 hour high'], [a.us.lo, '12 hour low']]) if (Math.abs(p - c) < 80) { add('line', { p, color: FLAT, w: 1.5, dash: [6, 5], text: `${text} ${M(p)}` }); seen.push(p); }
    const L = ema(bars(), 200), blue = L[L.length - 1], u = R.tf.m15.atr; if (Math.abs(blue - c) < u * 9) seen.push(blue); // the thick blue 200 line stays in view
    const d = a.side, end = a.trade ? a.trade.target : c + d * u * 1.5; seen.push(end, c - u, c + u);
    return { S, range: [Math.min(...seen), Math.max(...seen)], d, end, strong: a.state === 'enter', text: a.trade ? (a.state === 'enter' ? (d > 0 ? 'Buy' : 'Sell') : 'Too late to enter') : a.state === 'ready' ? `Wait for the close ${d > 0 ? 'above' : 'below'}` : `Lean ${d > 0 ? 'up' : 'down'}, watch only` };
  }

  // ---------- chart ----------
  const bars = (k = tf) => (k === 'm5' ? feed.m5 : k === 'm15' ? E.resample(feed.m5, 900) : (() => { const own = E.resample(feed.m5, 3600); return feed.h1.filter((b) => b.t < own[1].t).concat(own.slice(1)); })());
  const ema = (B, n) => { let e = B[0].c; return B.map((b) => (e += 2 / (n + 1) * (b.c - e))); }, smma = (B, n) => { let e = B[0].c; return B.map((b) => (e += (b.c - e) / n)); };
  const TFN = { h1: '1H', m15: '15m', m5: '5m' }, side200 = (k) => { if (k === 'h1') return trend(); const L = ema(bars(k), 200); return Math.sign(price() - L[L.length - 1]); }; // which side of the blue 200 line
  function draw(animate) {
    const B = bars(), V = B.slice(-420), off = B.length - V.length, sec = E.TF[tf].sec, last = V[V.length - 1], fut = []; for (let t = last.t + sec, g = 0; fut.length < Math.max(6, (tf === 'h1' ? 43200 : mapOn && innerWidth < 600 ? 7200 : 14400) / sec) && g < 1200; t += sec, g++) if (E.isOpen(t)) fut.push(t);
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
    chart.lines(lines); if (zoomed !== tf) { zoomed = tf; chart.zoom((innerWidth < 600 ? 64 : 130) * (tf === 'h1' ? 0.65 : 1)); }
    const X = mapOn ? mapShapes(V, c) : null; keep = X ? { ...X, T: [last.t, ...fut.slice(0, tf === 'h1' ? 7 : 36)] } : { S, range: [lo, hi], T: [last.t, ...fut] }; const me = ++run, t0 = performance.now();
    if (!animate || still || document.hidden) arrow(1); else { busyUntil = t0 + 700; const step = (n) => { if (me !== run) return; const u = Math.min(1, (n - t0) / 650); arrow(1 - (1 - u) ** 3); if (u < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); }
    buttons();
  }
  function arrow(grown) { // from the live price to the next level; it grows after a click. No side on the Main map means no arrow
    const m = mapOn ? keep : null; if (m && !m.d) return chart.shapes(keep.S, keep.range);
    const v = m ? { d: m.d || 0, s: m.strong ? 1 : 0 } : read([...on]), c = price(), end = m ? m.end ?? c : v.d ? goal(v.d) : c, T = keep.T, n = (T.length - 1) * 0.8, k = Math.max(1, Math.round(grown * n)), pts = []; for (let i = 0; i <= k; i++) { const z = Math.min(1, i / n); pts.push([T[i], c + (end - c) * z * z * (3 - 2 * z)]); }
    chart.shapes(keep.S.concat({ k: 'arrow', pts: pts.length > 3 ? [...pts.slice(0, -2), pts[pts.length - 1]] : pts, color: v.d > 0 ? UP : v.d < 0 ? DN : FLAT, w: v.s > 0.35 ? 11 : 8, dash: m && !m.strong ? [14, 10] : null, text: grown === 1 && v.d ? (m ? m.text : `Next ${M(end)}`) : '' }), [Math.min(keep.range[0], end), Math.max(keep.range[1], end)]);
  }
  function buttons() {
    const v = read([...on]), names = on.size > 2 ? `${on.size} indicators together` : [...on].map((k) => NAME[k]).join(' + ') || 'Everything together', f = document.activeElement && document.activeElement.closest && document.activeElement.closest('#pick button');
    put('t', mapOn ? 'Main map' : `${esc(names)}: <span class="${cl(v.d)}">${ar(v.d)} ${v.d > 0 ? 'up' : v.d < 0 ? 'down' : 'sideways'}</span>`);
    put('pick', `<button data-k="" aria-pressed="${mapOn}">Main map</button>` + Object.keys(NAME).map((k) => { const d = read([k]).d, no = k === 'heat' && !book; return `<button data-k="${k}" aria-pressed="${on.has(k)}"${no ? ' disabled title="Waiting for live orders"' : ''}>${esc(NAME[k])}<i class="${cl(d)}">${ar(d)}</i></button>`; }).join(''));
    if (f && !$('pick').contains(document.activeElement)) { const b = $('pick').querySelector(`[data-k="${f.dataset.k}"]`); if (b) b.focus({ preventScroll: true }); }
    for (const b of $('tf').children) { const k = b.dataset.k, d = side200(k), t = `${TFN[k]}<i class="${cl(d)}">${ar(d)}</i>`; b.setAttribute('aria-pressed', k === tf); b.title = `${TFN[k]} trend ${d > 0 ? 'up' : 'down'}: price is ${d > 0 ? 'above' : 'below'} its blue 200 line`; if (b._h !== t) b.innerHTML = b._h = t; }
  }
  $('pick').onclick = (e) => { const b = e.target.closest('button'); if (!b || !R) return; const k = b.dataset.k; if (!k) on.clear(); else if (on.has(k)) on.delete(k); else on.add(k); mode(!on.size); };
  function mode(x) { mapOn = x; $('map').hidden = !x; shown = ''; if (x) panel(); else draw(true); }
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

  // ---------- Ask AI (chat.js): what the page knows right now ----------
  const text = (id) => $(id).innerText.replace(/\s*\n\s*/g, '\n').trim(), trends = () => ['h1', 'm15', 'm5'].map((k) => `${TFN[k]} ${side200(k) > 0 ? 'up' : 'down'}`).join(', '), loading = 'The live prices are still loading. Try again in a few seconds.';
  const calendar = () => { const W = (window.newsWeek && window.newsWeek()) || [], L = W.filter((x) => x.hi && x.ts / 1000 > nowS() - 43200).map((x) => `- ${at(x.ts / 1000, { weekday: 'short' })}: ${plain(x)}`); return L.length ? L.join('\n') : 'No big US news left this week.'; };
  window.liveChat = {
    questions: ['What should I do now?', 'How often is this wrong?', 'What do 1H, 15m and 5m say?', 'What big US news is coming?'],
    answer(i) {
      if (!R) return loading; const a = answer(), open = E.isOpen(nowS());
      return i === 0 ? `**${open ? a.title : 'Gold is closed'}.** ${open ? a.text : closedText()}\n\nStudy only, on a demo account.` : i === 1 ? text('odds') : i === 2 ? `Trend by the blue 200 line: **${trends()}**.\n\nThe trend alone is not an entry. The only entry comes in the Asia hours, on the 5m chart.` : calendar();
    },
    context() { return R ? `PAGE: Main map, live gold. TIME: ${new Date().toLocaleString('en-US', { timeZone: tz })} (${tz}). PRICE ${M(price())}.\nANSWER NOW: ${$('h').textContent}. ${text('ans')}\nHOW OFTEN IT IS WRONG:\n${text('odds')}\nPARTS OF THE DAY:\n${text('steps')}\nTREND (side of the 200 average): ${trends()}\nBACKGROUND:\n${text('mood')}\nBIG US NEWS:\n${calendar()}\nRULE: Asia hours only. Box is the first 30 minutes. Entry when a 5m candle closes outside it against the earlier move. Stop 1.5 times the usual 15m candle, target 3 times the stop, out after 6 hours. Never tell the visitor to enter when ANSWER NOW does not say BUY or SELL.` : loading; },
  };

  fetch('live-stats.json?v=20261224c').then((r) => r.json()).then((j) => { stats = j; news(); }).catch(() => {});
  const refresh = () => { status(); hero(); news(); }; setInterval(refresh, 10000); [1200, 3000, 6000].forEach((ms) => setTimeout(refresh, ms)); map.start(); feed.start();
})();
