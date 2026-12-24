// The home page: the live map with Naren's four indicators and three averages, the Asia hours signal under it, and one yes or no about today's US news.
(function () {
  const E = window.GoldEngine, $ = (id) => document.getElementById(id), esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  let tz = store.get('gm_tz') || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; try { new Intl.DateTimeFormat('en', { timeZone: tz }); } catch (e) { tz = 'UTC'; } window.GM_TZ = tz;
  const nowS = () => Date.now() / 1000, M = (x) => '$' + Math.round(x).toLocaleString('en-US'), at = (t, o) => new Date(t * 1000).toLocaleString('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit', ...o });
  const UP = '#0c7a3d', DN = '#c81e1e', FLAT = '#53617a', still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  // the four indicators, each in one color on the button, on the chart and in the text below it
  const FOUR = { pa: ['Price action', '#a86a00'], sr: ['Support & resistance', '#23808f'], liq: ['Liquidity', '#8057e8'], lev: ['Levels', '#cf2a62'] };
  const chart = window.GoldChart($('chart'), () => tz, true), ribbon = window.GoldRibbon($('rib')), feed = window.GoldFeed(onFeed), on = new Set(Object.keys(FOUR)), map = window.DayMap(() => tz, () => { if (R) { hero(); news(); } });
  let R = null, tf = 'm5', lastBar = 0, stats = null, run = 0, zoomed = '', keep = { S: [], range: [0, 0] }, pickedNews = null, tickAt = 0, F = null, busyUntil = 0, shown = '', averages = [];

  const price = () => feed.m5[feed.m5.length - 1].c, cl = (d) => (d > 0 ? 'up' : d < 0 ? 'dn' : ''), ar = (d) => (d > 0 ? '▲' : d < 0 ? '▼' : '•');

  function onFeed(kind) {
    status(); if (!feed.ok) { if (kind === 'error') say('The live gold feed did not answer. It retries every minute.'); return; }
    if (kind !== 'history' && kind !== 'tick') return;
    const closed = feed.m5.filter((b) => b.t + 300 <= nowS()), c = closed[closed.length - 1]; if (closed.length < 1000) return say('Not enough history from the feed yet. It retries every minute.');
    if (kind === 'history' || c.t !== lastBar) { const first = !R; const H = E.hours(closed, feed.h1, c.t + 300); R = E.analyze(closed.slice(-1101), H); map.update(closed, H); guess(closed); lastBar = c.t; say(''); draw(first); hero(); news(); }
    else { const b = bars(), x = b[b.length - 1]; if (x.t !== chart.lastT) return draw(false); chart.tick(x); if (Date.now() - tickAt > 1500) { tickAt = Date.now(); hero(); if (performance.now() > busyUntil) arrow(1); } }
  }
  const say = (t) => { $('msg').hidden = !t; $('msg').textContent = t; };
  const nextOpen = () => { let t = Math.ceil(nowS() / 300) * 300; for (let i = 0; i < 2100 && !E.isOpen(t); i++) t += 300; return t; };
  const spare = () => feed.ok && feed.source === 'backup'; // the main feed is down: a gold token's price, seen $25 away from the main one
  function status() { const open = E.isOpen(nowS()), ok = open && feed.ok && feed.fresh(); $('spare').hidden = !spare(); $('live').className = 'live' + (ok && !spare() ? ' on' : ''); $('live').lastElementChild.textContent = !open ? 'Market closed' : ok ? (spare() ? 'Backup price' : 'Live') : feed.ok ? 'Reconnecting' : 'Connecting'; }
  const put = (id, h) => { const e = $(id); if (e._h !== h) e.innerHTML = e._h = h; };
  const first = (t) => t.match(/^.*?\.(?=\s|$)/)[0]; // the hero needs one sentence, the map has the rest
  function hero() {
    if (!R) return; const c = price(), open = E.isOpen(nowS());
    const a = answer();
    put('h', open ? esc(a.title) : 'Gold is closed');
    put('s', open ? `<b>${M(c)}</b> now${spare() ? ' (backup price)' : ''}. ${esc(first(a.text))}` : `Last price <b>${M(c)}</b>. ${first(closedText())}`); panel();
    const d = open && a.state !== 'watch' ? a.side : 0; if (ribbon.key !== lastBar + '/' + d) { ribbon.key = lastBar + '/' + d; ribbon(feed.m5, d); } // the big arrow says the same as the headline
  }

  // ---------- the final arrow: the four indicators and the three averages on 1H, 15m and 5m, added up once an hour ----------
  // Tested on Dec 30 2025 to Dec 22 2026, 5,599 hours: price was on its side 4 hours later 51% of the time, a coin toss. So it is drawn as a guess, never as an entry.
  const PART = { pa: 0.3, sr: 0.15, liq: 0.15, lev: 0.15 }, FRAME = { h1: 0.45, m15: 0.35, m5: 0.2 }; // the averages count inside price action
  function guess(closed) {
    const t = Math.floor(nowS() / 3600) * 3600; if (F && F.t === t) return; const B = closed.filter((b) => b.t + 300 <= t), H = E.hours(B, feed.h1, t); if (B.length < 1101 || H.length < 210) { F = null; return; }
    const r = E.analyze(B.slice(-1101), H); let s = 0; for (const k in FRAME) for (const x in PART) s += FRAME[k] * PART[x] * r.tf[k][x].dir; F = { t, d: Math.sign(s), r };
  }
  function goal(c) { const x = F.d > 0 ? F.r.up : F.r.down, a = F.r.tf.m15.atr; return [x.p, x.next].find((p) => (p - c) * F.d > a * 1.2) || c + F.d * a * 2; } // the next level on that side, not one that is already reached

  // ---------- the Asia signal: what to do in this part of the day ----------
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
    const n = nowS(), A = w.k === 'asia' ? w.asia : map.next('asia', n), U = w.k === 'us' ? w.us : map.next('us', n), O = w.inLondon ? w.london : map.next('london', n), day = (t) => (t - n > 43200 ? { weekday: 'short' } : {}), when = (t) => (t ? at(t, day(t)) + ' to ' + at(t + 10800) : 'Closed');
    const drift = e.drift && n < w.asia + 10800 && !e.skip, d = -e.drift;
    put('steps', li('asia', open && w.k === 'asia', 'Asia', when(A), drift ? `<span>Gold went <i class="${cl(e.drift)}">${e.drift > 0 ? 'up' : 'down'} ${M(Math.abs(e.to - e.from))}</i> before the open, so only a <i class="${cl(d)}">${d > 0 ? 'buy' : 'sell'}</i> counts.${e.box && n >= w.asia ? ` Box: ${M(e.box.lo)} to ${M(e.box.hi)}.` : ''}</span>` : '<span>The only hours with an entry. The arrow comes when a 5m candle closes outside the first 30 minutes, against the earlier move.</span>')
      + li('london', open && w.inLondon, 'London', when(O), `<span>${a.lon ? `So far ${M(a.lon.lo)} to ${M(a.lon.hi)}. ` : ''}The calmest of the three. Usual move last year: $25, against $34 in Asia and $46 in the US. On half the days it passed the high or low made earlier that day. No $6 stop entry held up here, so only watch.</span>`)
      + li('us', open && w.k === 'us', 'US', when(U), a.us ? `<span>Price began in the ${a.us.edge > 0 ? 'top quarter' : a.us.edge < 0 ? 'bottom quarter' : 'middle'} of its last 12 hours, and the 1H trend (EMA 200) is ${trend() > 0 ? 'up' : 'down'}. ${a.us.side ? 'They agree.' : 'They do not agree.'}</span>` : '<span>The biggest moves, but no entry rule held up. The map shows a lean, to watch and learn.</span>')
      + li('other', open && w.k === 'other' && !w.inLondon, 'All other hours', 'Wait', '<span>The quiet hours. No entry rule has been solid enough here yet.</span>'));
    const D0 = map.dollar(), D = D0 == null ? 0 : Math.abs(D0) < 0.03 ? 0 : Math.sign(D0), x = bigNews();
    put('mood', `<li><b>US dollar</b><span>${D0 == null ? 'No live dollar price right now.' : D ? `${D > 0 ? 'Up' : 'Down'} ${Math.abs(D0).toFixed(2)}% in the last hour. That usually ${D > 0 ? 'pulls gold down' : 'lifts gold'}.` : 'Flat in the last hour.'}</span></li>`
      + `<li><b>US news</b><span>${x ? `Next big one: ${esc(plain(x.x))}, ${at(x.t, { weekday: 'short' })}. Expect a bigger move, either way.` : 'No big US news left this week.'}</span></li>`);
    const key = [a.mode, a.state, a.side, a.trigger, a.eve.box && a.eve.box.done].join(); if (key !== shown) { shown = key; draw(true); }
  }
  const closedText = () => { const t = map.next('asia', nowS()); return `Gold opens ${at(nextOpen(), { weekday: 'long' })}.${t ? ` The next Asia hours with a possible entry are ${at(t, { weekday: 'long', month: 'short', day: 'numeric' })}.` : ''}`; };
  function signalShapes(c, from, to) { // where each part of the day starts, and the box, entry, stop and target while the Asia signal is on
    const a = answer(), S = [], add = (k, o) => S.push({ k, ...o }), seen = [], w = a.w, b = a.eve.box, n = nowS();
    for (const x of map.opens()) if (x.t >= from && x.t <= to) add('vline', x);
    if (!E.isOpen(n) || !(a.trade || a.trigger)) { if (!E.isOpen(n) || !F || !F.d) return { S, seen, d: 0 }; const end = goal(c); return { S, seen: [end], d: F.d, end, guess: 1, text: `Final guess: ${F.d > 0 ? 'up' : 'down'}` }; }
    if (b) { add('zone', { back: 1, lo: b.lo, hi: b.hi, t: w.asia, t1: w.asia + 10800, color: '#c98f00' }); seen.push(b.lo, b.hi); }
    if (a.trade) { const x = a.trade; for (const [p, color, text] of [[x.entry, '#53617a', 'Entry'], [x.stop, DN, 'Stop'], [x.target, UP, 'Target']]) { add('line', { p, t: x.t, color, w: 2.5, right: 1, text: `${text} ${P1(p)}` }); seen.push(p); } }
    else { add('line', { p: a.trigger, color: a.side > 0 ? UP : DN, w: 2.5, right: 1, text: `${a.side > 0 ? 'Buy above' : 'Sell below'} ${P1(a.trigger)}` }); seen.push(a.trigger); }
    const d = a.side, end = a.trade ? a.trade.target : c + d * R.tf.m15.atr * 1.5; seen.push(end);
    return { S, seen, d, end, strong: a.state === 'enter', text: a.trade ? (a.state === 'enter' ? (d > 0 ? 'Buy' : 'Sell') : 'Too late to enter') : `Wait for the close ${d > 0 ? 'above' : 'below'}` };
  }

  // ---------- chart ----------
  const bars = (k = tf) => (k === 'm5' ? feed.m5 : k === 'm15' ? E.resample(feed.m5, 900) : (() => { const own = E.resample(feed.m5, 3600); return feed.h1.filter((b) => b.t < own[1].t).concat(own.slice(1)); })());
  // the same three lines as on Naren's own chart: simple 25 and 200, smoothed 15
  const sma = (B, n) => { let s = 0; return B.map((b, i) => { s += b.c - (i >= n ? B[i - n].c : 0); return i >= n - 1 ? s / n : null; }); }, smma = (B, n) => { const S = sma(B, n); let e = null; return B.map((b, i) => (e = e == null ? S[i] : e + (b.c - e) / n)); };
  const TFN = { h1: '1H', m15: '15m', m5: '5m' }, side200 = (k) => { const x = sma(bars(k), 200).pop(); return x == null ? 0 : Math.sign(price() - x); }; // which side of the blue 200 line
  // What each indicator sees on this timeframe: the closest thing above and below the price. The chart and the text use the same picks.
  function look(q, c, tf) {
    const near = (L, f, side) => L.filter((x) => (f(x) - c) * side > 0.15 * q.atr && Math.abs(f(x) - c) < 14 * q.atr).sort((x, y) => Math.abs(f(x) - c) - Math.abs(f(y) - c))[0], both = (L, f) => [near(L, f, 1), near(L, f, -1)];
    const pv = E.pivots(q.bars), name = (L, a, b) => L.map((p, i) => i && { ...p, up: b === 'LL', text: p.p > L[i - 1].p ? a : b }).filter(Boolean);
    // support is the closest box below the price, resistance the closest above. When this timeframe has none, the next bigger one is used
    const box = (side) => { for (const k of ['m5', 'm15', 'h1'].slice(['m5', 'm15', 'h1'].indexOf(tf))) { const z = near(R.tf[k].sr.zones, (x) => x.mid, side); if (z) return { ...z, from: k === tf ? '' : ` (${TFN[k]})` }; } };
    return { sr: [box(1), box(-1)], liq: both(q.liq.pools.filter((x) => (x.p - c) * x.side > 0), (x) => x.p), lev: both(R.K.list.filter((l) => l.k !== 'R'), (l) => l.p), swings: name(pv.hi, 'HH', 'LH').slice(-4).concat(name(pv.lo, 'HL', 'LL').slice(-4)) };
  }
  function words(q, X) {
    const st = q.pa.structure, [ra, rb] = X.sr, [la, lb] = X.liq, [ka, kb] = X.lev, sw = q.liq.sweep, list = (a, b, none) => [a, b].filter(Boolean).join(' ') || none;
    return {
      pa: st > 0 ? 'Higher highs and higher lows. The swings point up.' : st < 0 ? 'Lower highs and lower lows. The swings point down.' : 'Mixed highs and lows. No clear direction in the swings.',
      sr: `${ra ? `▼ Resistance ${M(ra.mid)}${ra.from}, touched ${ra.n} times.` : '▼ No resistance close above.'}\n${rb ? `▲ Support ${M(rb.mid)}${rb.from}, touched ${rb.n} times.` : '▲ No support close below.'}`,
      liq: list(sw && `Price went past ${M(sw.p)} at ${at(sw.t)} and closed back ${sw.side > 0 ? 'below' : 'above'} it.`, la || lb ? `Stops are likely ${[la && `above ${M(la.p)}`, lb && `below ${M(lb.p)}`].filter(Boolean).join(' and ')}.` : '', 'No untouched high or low near the price.'),
      lev: list(ka && `Above: ${ka.name} ${M(ka.p)}.`, kb && `Below: ${kb.name} ${M(kb.p)}.`, 'No key level near the price.'),
    };
  }
  function draw(animate) {
    const B = bars(), V = B.slice(-420), off = B.length - V.length, sec = E.TF[tf].sec, last = V[V.length - 1], fut = [], small = innerWidth < 600, soon = map.opens().filter((x) => x.t > last.t && x.t < last.t + 21600).pop(), ahead = Math.max(6, (tf === 'h1' ? (small ? 43200 : 72000) : small ? 7200 : Math.max(tf === 'm15' ? 25200 : 14400, soon ? soon.t - last.t + 1800 : 0)) / sec); // far enough to show the next opens
    for (let t = last.t + sec, g = 0; fut.length < ahead && g < 1200; t += sec, g++) if (E.isOpen(t)) fut.push(t);
    const q = R.tf[tf], a = q.atr, c = price(), S = [], add = (k, o) => S.push({ k, ...o }), seen = [c - 3 * a, c + 3 * a], X = look(q, c, tf), C = (k) => FOUR[k][1];
    if (on.has('sr')) X.sr.forEach((z, i) => { // support: a green box with an up arrow under it. Resistance: a red box with a down arrow over it
      if (!z) return; const up = i === 1, color = up ? UP : DN, p = up ? z.lo : z.hi;
      add('zone', { back: 1, right: 1, line: 1, lo: z.lo, hi: z.hi, t: z.t, color, text: `${up ? '▲ Support' : '▼ Resistance'} ${M(z.mid)}${z.from}` }); seen.push(z.lo - (up ? a : 0), z.hi + (up ? 0 : a));
      add('mark', { t: small ? V[V.length - 16].t : (fut[tf === 'm5' ? 7 : 4] || last.t), p, up, color, big: 1.5 }); // on a phone the names fill the space beside the price
    });
    if (on.has('liq')) for (const x of X.liq) if (x) { add('line', { p: x.p, t: x.t, color: C('liq'), w: 3, dash: [3, 5], right: 1, text: `Stops ${x.side > 0 ? 'above' : 'below'} ${M(x.p)}` }); seen.push(x.p); }
    if (on.has('lev')) for (const l of X.lev) if (l) { add('line', { p: l.p, color: C('lev'), w: 2, right: 1, text: `${l.name} ${M(l.p)}` }); seen.push(l.p); }
    if (on.has('pa')) for (const p of X.swings) if (p.t >= V[0].t) add('mark', { t: p.t, p: p.p, up: p.up, plain: 1, color: C('pa'), text: p.text });
    chart.data(V, fut, sec); chart.lastT = last.t;
    averages = [['MA 25', '#ee5f57', 2, sma(B, 25)], ['MA 200', '#1553e0', 4, sma(B, 200)], ['SMMA 15', '#3aa648', 2, smma(B, 15)]];
    chart.lines(averages.map(([, color, w, L]) => ({ name: '', color, w, data: L.slice(off).map((y, i) => ({ time: V[i].t, value: y })).filter((x) => x.value != null) })));
    put('lg', averages.map(([n, color, , L]) => { const y = L[L.length - 1]; return `<span>${n}<b style="color:${color}">${y == null ? '' : y.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</b></span>`; }).join(''));
    const blue = averages[1][3][B.length - 1]; if (blue != null && Math.abs(blue - c) < a * 16) seen.push(blue); // the thick blue 200 line stays in view
    if (zoomed !== tf) { zoomed = tf; chart.zoom(tf === 'h1' ? (small ? 42 : 93) : (small ? 64 : 82 + fut.length)); }
    const G = signalShapes(c, V[0].t, fut.length ? fut[fut.length - 1] : last.t); keep = { ...G, S: G.S.concat(S), range: [Math.min(...seen, ...G.seen), Math.max(...seen, ...G.seen)], T: [last.t, ...fut.slice(0, { h1: 7, m15: 16, m5: 36 }[tf])] }; const me = ++run, t0 = performance.now();
    if (!animate || still || document.hidden) arrow(1); else { busyUntil = t0 + 700; const step = (n) => { if (me !== run) return; const u = Math.min(1, (n - t0) / 650); arrow(1 - (1 - u) ** 3); if (u < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); }
    put('final', keep.guess ? `<b>Final arrow: ${keep.d > 0 ? '▲ up' : '▼ down'} toward ${M(keep.end)}</b> The four indicators and three lines added up on 1H, 15m and 5m, new every hour. This is a guess, not an entry: in one year of tests it was right 51 of 100 times after 4 hours, like tossing a coin.` : keep.d ? '<b>The arrow now is the Asia signal.</b> Its entry, stop and target are below.' : '<b>No final arrow now.</b> Gold is closed or the prices are still loading.');
    const W = words(q, X); put('reads', Object.keys(FOUR).filter((k) => on.has(k)).map((k) => `<li class="${k}" style="--c:${C(k)}"><b><i></i>${esc(FOUR[k][0])}</b><span>${esc(W[k])}</span></li>`).join(''));
    buttons();
  }
  function arrow(grown) { // green or red: the Asia signal. Dark and dashed: the final guess
    const m = keep; if (!m.d) return chart.shapes(m.S, m.range);
    const c = price(), T = m.T, n = (T.length - 1) * 0.8, k = Math.max(1, Math.round(grown * n)), pts = []; for (let i = 0; i <= k; i++) { const z = Math.min(1, i / n); pts.push([T[i], c + (m.end - c) * z * z * (3 - 2 * z)]); }
    chart.shapes(m.S.concat({ k: 'arrow', pts: pts.length > 3 ? [...pts.slice(0, -2), pts[pts.length - 1]] : pts, color: m.guess ? '#0b1b33' : m.d > 0 ? UP : DN, w: m.strong ? 11 : m.guess ? 6 : 8, dash: m.strong ? null : [14, 10], text: grown === 1 ? m.text : '' }), m.range);
  }
  function buttons() {
    if (!$('pick').children.length) $('pick').innerHTML = Object.entries(FOUR).map(([k, [n, c]]) => `<button data-k="${k}" style="--c:${c}"><i></i>${esc(n)}</button>`).join('');
    for (const b of $('pick').children) b.setAttribute('aria-pressed', on.has(b.dataset.k));
    for (const b of $('tf').children) { const k = b.dataset.k, d = side200(k), t = `${TFN[k]}<i class="${cl(d)}">${ar(d)}</i>`; b.setAttribute('aria-pressed', k === tf); b.title = d ? `Price is ${d > 0 ? 'above' : 'below'} the blue MA 200 on ${TFN[k]}` : TFN[k]; if (b._h !== t) b.innerHTML = b._h = t; }
  }
  $('pick').onclick = (e) => { const b = e.target.closest('button'); if (!b || !R) return; const k = b.dataset.k; if (!on.delete(k)) on.add(k); draw(false); };
  $('tf').onclick = (e) => { const b = e.target.closest('button'); if (b && R) { tf = b.dataset.k; draw(true); } };

  // ---------- today's red US news: one question, one answer ----------
  const PLAIN = { NFP: 'jobs report', CPI: 'inflation (CPI)', PPI: 'factory inflation (PPI)', PCE: 'inflation (PCE)', FOMC: 'Fed interest rates', 'Fed speech': 'Fed speech', ADP: 'private jobs (ADP)', 'Jobless Claims': 'jobless claims', JOLTS: 'job openings', 'Retail Sales': 'retail sales', 'UoM Sentiment': 'consumer mood', 'Consumer Confidence': 'consumer confidence' };
  const plain = (x) => PLAIN[x.fam] || x.name, big = (d) => `<svg viewBox="0 0 80 90" aria-hidden="true"><path${d < 0 ? ' transform="rotate(180 40 45)"' : ''} d="M40 2L78 44H54V88H26V44H2Z" fill="currentColor"/></svg>`;
  const box = (q, d, word, small, k = '') => `<div><p>${q}</p><div class="huge ${cl(d)} ${k}">${d ? big(d) : ''}${word}</div><small>${small}</small></div>`;
  const NY = { timeZone: 'America/New_York' }, day = (t) => new Date(t * 1000).toLocaleDateString('en-US', NY), hour = (t) => +new Date(t * 1000).toLocaleString('en-US', { ...NY, hour: 'numeric', hourCycle: 'h23' });
  function news() {
    const W = window.newsWeek && window.newsWeek(); if (!W || !R) return; const n = nowS(), red = W.filter((x) => x.hi && hour(x.ts / 1000) >= 8 && hour(x.ts / 1000) < 17), T = new Map();
    for (const x of red) { const t = x.ts / 1000; if (day(t) === day(n)) T.set(t, (T.get(t) || []).concat(x)); }
    const L = [...T].sort((a, b) => a[0] - b[0]), title = (X) => { const P = [...new Set(X.map(plain))]; return P.length > 1 ? P.slice(0, -1).join(', ') + ' and ' + P[P.length - 1] : P[0]; }, c = price(), d1 = side200('h1');
    const next = box('Is gold above its 1H MA 200?', d1, d1 ? (d1 > 0 ? 'Yes' : 'No') : 'Soon', d1 ? `${M(c)} now` : 'Reading the chart', d1 ? '' : 'word');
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
  const text = (id) => $(id).innerHTML.replace(/<\/(li|div|b|strong|span|dt|dd)>/g, '\n').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/\s*\n\s*/g, '\n').trim(), trends = () => ['h1', 'm15', 'm5'].map((k) => `${TFN[k]} ${side200(k) > 0 ? 'up' : 'down'}`).join(', '), loading = 'The live prices are still loading. Try again in a few seconds.';
  const calendar = () => { const W = (window.newsWeek && window.newsWeek()) || [], L = W.filter((x) => x.hi && x.ts / 1000 > nowS() - 43200).map((x) => `- ${at(x.ts / 1000, { weekday: 'short' })}: ${plain(x)}`); return L.length ? L.join('\n') : 'No big US news left this week.'; };
  // the final arrow in one line, and each timeframe in one line, for the chat
  const side = () => (!keep.d ? '**No direction call now.**' : keep.guess ? `**${keep.d > 0 ? '▲ Up' : '▼ Down'}, toward ${M(keep.end)}.** Only a guess: it was right 51 of 100 times in tests.` : `**${keep.d > 0 ? '▲ Up' : '▼ Down'}, toward ${M(keep.end)}.** This is the Asia signal.`);
  const frames = (all) => ['h1', 'm15', 'm5'].map((k) => { const q = R.tf[k], W = words(q, look(q, price(), k)), s = side200(k); return `- **${TFN[k]}:** ${s ? (s > 0 ? 'above' : 'below') + ' the blue MA 200' : 'no MA 200 yet'}. ${W.pa}${all ? ` ${W.sr.replace('\n', ' ')} Liquidity: ${W.liq} Levels: ${W.lev}` : ''}`; }).join('\n');
  window.liveChat = {
    questions: ['Up or down?', 'Can I enter now?', 'How do 1H, 15m and 5m look?', 'Big US news?'],
    brief() { if (!R) return loading; const a = answer(); return `${spare() ? '**Backup price: do not trade from these levels or this arrow.**\n' : ''}${side()}\n\n**${E.isOpen(nowS()) ? a.title : 'Gold is closed'}.** ${E.isOpen(nowS()) ? a.text : closedText()}`; },
    answer(i) {
      if (!R) return loading; const a = answer(), open = E.isOpen(nowS());
      return i === 0 ? this.brief() : i === 1 ? `**${open ? a.title : 'Gold is closed'}.** ${open ? a.text : closedText()}\n\nMost Asia trades lose: 42 of 100 made money in past tests. Demo account only.` : i === 2 ? frames() + '\n\nThis describes the chart. It is not an entry.' : calendar();
    },
    context() { return R ? `PAGE: Live gold map. TIME: ${new Date().toLocaleString('en-US', { timeZone: tz })} (${tz}). PRICE ${M(price())}${spare() ? ' (BACKUP PRICE from a gold token, because the main feed is down. It can sit $20 or more away from the broker price, so its levels, arrow and entry must not be used for a trade. Say this in every answer about price, direction or entry)' : ''}.\nANSWER NOW: ${$('h').textContent}. ${text('ans')}\nHOW OFTEN IT IS WRONG:\n${text('odds')}\nPARTS OF THE DAY:\n${text('steps')}\nTHE FOUR INDICATORS ON EACH TIMEFRAME (they describe the chart, tested alone as an entry they lost money). The visitor is looking at ${TFN[tf]}:\n${frames(true)}\nFINAL ARROW (a guess, never an entry):\n${text('final')}\nSIDE OF THE SIMPLE 200 AVERAGE: ${trends()}\nBACKGROUND:\n${text('mood')}\nBIG US NEWS:\n${calendar()}\nRULE: Asia hours only. London and US hours are for watching. Box is the first 30 minutes. Entry when a 5m candle closes outside it against the earlier move. Stop 1.5 times the usual 15m candle, target 3 times the stop, out after 6 hours. Never tell the visitor to enter when ANSWER NOW does not say BUY or SELL.` : loading; },
  };

  fetch('live-stats.json?v=20261224g').then((r) => r.json()).then((j) => { stats = j; news(); }).catch(() => {});
  const refresh = () => { status(); hero(); news(); }; setInterval(refresh, 10000); [1200, 3000, 6000].forEach((ms) => setTimeout(refresh, ms)); map.start(); feed.start();
})();
