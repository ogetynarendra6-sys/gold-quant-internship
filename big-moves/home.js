// The home page: the live map that follows Mayank's order of checks (mayank.js), and one yes or no about today's US news.
(function () {
  const E = window.GoldEngine, Y = window.Mayank, $ = (id) => document.getElementById(id), esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const tz = window.GM_TZ; // zone.js
  const nowS = () => Date.now() / 1000, M = (x) => '$' + Math.round(x).toLocaleString('en-US'), P1 = E.money, at = (t, o) => new Date(t * 1000).toLocaleString('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit', ...o });
  const UP = '#0c7a3d', DN = '#c81e1e', INK = '#0b1b33', pips = (d) => Math.round(Math.abs(d) / Y.HIS.pip).toLocaleString('en-US') + ' pips';
  // what can be drawn, each with the color it has on the button and on the chart
  const PICK = { fib: ['Pullback 50 to 61%', '#c98f00'], zone: ['Buy and sell zones', '#23808f'], sweep: ['Stops taken', '#8057e8'], ema: ['EMA 9 and 15', '#12a150'], ma: ['MA 200', '#1553e0'], past: ['Past signals', '#53617a'] }, TF = { h4: ['4H', 14400], h1: ['1H', 3600], m15: ['15m', 900], m5: ['5m', 300] };
  const chart = window.GoldChart($('chart'), () => tz, true), ribbon = window.GoldRibbon($('rib')), feed = window.GoldFeed(onFeed, 200), on = new Set(Object.keys(PICK));
  let R = null, F = null, trades = [], tf = 'm15', lastBar = 0, stats = null, zoomed = '', pickedNews = null, tickAt = 0, dollar = null, Z = null;

  const price = () => feed.m5[feed.m5.length - 1].c, cl = (d) => (d > 0 ? 'up' : d < 0 ? 'dn' : ''), ar = (d) => (d > 0 ? '▲' : d < 0 ? '▼' : '•'), act = (d) => (d > 0 ? 'buy' : 'sell'), Act = (d) => (d > 0 ? 'Buy' : 'Sell');
  const say = (t) => { $('msg').hidden = !t; $('msg').textContent = t; }, put = (id, h) => { const e = $(id); if (e._h !== h) e.innerHTML = e._h = h; };
  const nextOpen = () => { let t = Math.ceil(nowS() / 300) * 300; for (let i = 0; i < 2100 && !E.isOpen(t); i++) t += 300; return t; };
  function status() { const open = E.isOpen(nowS()), ok = open && feed.ok && feed.fresh(); $('live').className = 'live' + (ok ? ' on' : ''); $('live').lastElementChild.textContent = !open ? 'Market closed' : ok ? 'Live' : feed.ok ? 'Reconnecting' : 'Connecting'; }

  // ---------- live prices in, a new read at every 15 minute close ----------
  function onFeed(kind) {
    status(); if (!feed.ok) { if (kind === 'error') say('The live gold feed did not answer. It retries every minute.'); return; }
    if (kind !== 'history' && kind !== 'tick') return;
    const closed = feed.m5.filter((b) => b.t + 300 <= nowS()), c = closed[closed.length - 1]; if (closed.length < 1000) return say('Not enough history from the feed yet. It retries every minute.');
    if (kind === 'history' || c.t !== lastBar) { lastBar = c.t; think(closed); say(''); draw(); show(); news(); }
    else { const b = bars(), x = b[b.length - 1]; if (x.t !== chart.lastT) return draw(); chart.tick(x); if (Date.now() - tickAt > 1500) { tickAt = Date.now(); show(); shapes(); } }
  }
  const nextNews = () => { const W = window.newsWeek && window.newsWeek(), n = nowS(); return W ? W.filter((x) => x.hi && x.ts / 1000 > n).sort((a, b) => a.ts - b.ts)[0] || null : null; };
  function think(closed) {
    const end = closed[closed.length - 1].t + 300, t = E.isOpen(end) ? Math.floor(end / 900) * 900 : end, x = nextNews(), D = { m15: E.resample(closed, 900), h1: E.hours(closed, feed.h1, end) };
    R = Y.read(Y.cut(D, t), t, { news: x ? x.ts / 1000 : null, dollar });
    if (!F || F.m15[F.m15.length - 1].t !== D.m15[D.m15.length - 1].t || !trades.length) trades = Y.past(D, D.m15[0].t, t);
    F = D;
  }
  // The dollar, from the euro price on Kraken: the same trend rule on its 4H candles, turned around
  async function loadDollar() {
    const c = new AbortController(), to = setTimeout(() => c.abort(), 10000);
    try { const r = await (await fetch('https://api.kraken.com/0/public/OHLC?pair=EURUSD&interval=240', { signal: c.signal })).json(), a = Object.values(r.result || {}).find(Array.isArray); if (a && a.length > 60) { dollar = -Y.trend(a.slice(0, -1).map((k) => ({ t: k[0], h: +k[2], l: +k[3], c: +k[4] }))).dir; if (R) show(); } } catch (e) {} finally { clearTimeout(to); }
  }

  // ---------- the answer, in his order ----------
  const openTrade = () => { const z = trades[trades.length - 1]; if (!z || z.end) return null; const c = price(), s = z.side; return (c - z.stop) * s <= 0 || (z.target - c) * s <= 0 ? null : z; };
  function answer() {
    const c = price(), s = R.dir, L = R.leg, z = openTrade(), T = R.T;
    if (!E.isOpen(nowS())) return { k: '', big: 'CLOSED', title: 'Gold is closed', text: `Gold opens ${at(nextOpen(), { weekday: 'long' })}. The map shows the last prices.` };
    if (R.state === 'enter') return { k: act(s), big: `${ar(s)} ${act(s).toUpperCase()}`, title: `${Act(s)} setup now`, text: `${R.count} of 4 reasons agree and a 15m candle closed ${s > 0 ? 'above' : 'below'} EMA 9 and 15.`, z: R.trade, d: s };
    if (z) { const cutNow = (R.c - Math.max(R.e9, R.e15)) * (z.side < 0) > 0 || (Math.min(R.e9, R.e15) - R.c) * (z.side > 0) > 0; return { k: '', big: 'TOO LATE', title: `${Act(z.side)} already started`, text: `It began ${at(z.t, { weekday: 'short' })} at ${P1(z.entry)}. Do not chase it.${cutNow ? ` A 15m candle closed back ${z.side > 0 ? 'below' : 'above'} both EMAs: the move is not confirmed. In a case like this he got out before the stop.` : ''}`, z, d: z.side }; }
    if (!s) return { k: '', big: 'WAIT', title: 'Wait, the trends disagree', text: `Daily points ${T.d.dir > 0 ? 'up' : 'down'}, 4H points ${T.h4.dir > 0 ? 'up' : 'down'}. He trades only with the big trend, and says he loses when Daily or 4H turns against him.` };
    const side = s > 0 ? 'up' : 'down', want = `${act(s)}s`, band = `${M(Math.min(L.f50, L.f61))} to ${M(Math.max(L.f50, L.f61))}`;
    return {
      pullback: { k: '', big: 'WAIT', title: `Trend is ${side}, wait for the pullback`, text: `Only ${want}. Price is ${pips(c - L.b.p)} from the ${s > 0 ? 'top' : 'bottom'}, so do not ${s > 0 ? 'buy the top' : 'sell the bottom'}. Wait for ${band}.`, d: s },
      close: { k: 'ready', big: 'GET READY', title: `Get ready to ${act(s)}`, text: `Price is back in the ${s > 0 ? 'buying' : 'selling'} area. Now wait for a 15m candle to close ${s > 0 ? 'above' : 'below'} EMA 9 and 15, ${M(s > 0 ? Math.max(R.e9, R.e15) : Math.min(R.e9, R.e15))} now.`, d: s },
      deep: { k: '', big: 'WAIT', title: 'The pullback went too deep', text: `Price took back more than 78% of the last move. For him that is almost a turn. A ${act(s)} counts again only after a 15m close ${s > 0 ? 'above' : 'below'} ${M(L.f61)}.`, d: s },
      weak: { k: '', big: 'WAIT', title: 'Too few reasons', text: `Only ${R.count} of 4 reasons agree. He wants several together, never the EMA alone.`, d: s },
      side: { k: '', big: 'WAIT', title: 'Sideways, wait', text: 'The EMAs are flat and the candles change color. He waits for a big candle to leave the range.', d: s },
      news: { k: '', big: 'WAIT', title: 'Big US news within an hour', text: 'He closes trades about an hour before big news.', d: s },
      late: { k: '', big: 'TOO LATE', title: `The ${act(s)} already started`, text: 'He does not chase a move that has run. Wait for the next pullback.', d: s },
      broken: { k: '', big: 'WAIT', title: 'The last move is broken', text: `Price closed past ${M(L.a.p)}, where the last move ${side} began. Wait for a new move.` },
    }[R.state];
  }
  const link = (k) => ` <a href="${Y.SRC[k]}" rel="noopener" target="_blank">his words</a>`;
  function show() {
    if (!R) return; const a = answer(), c = price(), s = R.dir, T = R.T, L = R.leg, W = R.broken ? {} : R.why, open = E.isOpen(nowS());
    put('h', esc(a.title)); put('s', `${open ? `<b>${M(c)}</b> now.` : `Last price <b>${M(c)}</b>.`} ${esc(a.text)}`);
    const d = open && a.d && (a.z || R.state === 'close') ? a.d : 0; if (ribbon.key !== lastBar + '/' + d) { ribbon.key = lastBar + '/' + d; ribbon(feed.m5, d); }
    $('ans').className = 'ans ' + a.k; const z = a.z;
    put('ans', `<strong>${a.big}</strong><span>${esc(a.text)}</span>` + (z ? `<dl><div><dt>Entry</dt><dd>${P1(z.entry)}</dd></div><div><dt>Stop, ${pips(z.risk)}</dt><dd>${P1(z.stop)}</dd></div><div><dt>Target 1:2, ${pips(z.risk * 2)}</dt><dd>${P1(z.target)}</dd></div></dl>` : ''));
    // his checks, one under the other. ok: yes, no: not yet, na: does not count now
    const li = (k, name, body, src) => `<li class="${k}"><b>${name}</b><span>${body}${link(src)}</span></li>`, dir = (x) => `<i class="${cl(x.dir)}">${ar(x.dir)}</i>`, x = nextNews(), soon = x && x.ts / 1000 - nowS() <= Y.HIS.news, D = dollar, na = 'Comes after the trend is clear.', z0 = R.hit;
    put('steps', li(s ? 'ok' : 'no', 'Big trend', `Week ${dir(T.w)} Day ${dir(T.d)} 4H ${dir(T.h4)}. ${s ? `Only ${act(s)}s count.` : 'Day and 4H must agree.'}${T.d.flip ? ` The Day turns ${T.d.dir > 0 ? 'down below' : 'up above'} ${M(T.d.flip.p)}.` : ''}`, 'trend')
      + li(!D ? 'na' : !s ? 'na' : D === -s ? 'ok' : 'no', 'US dollar', D == null ? 'No live dollar price right now.' : `4H trend ${D > 0 ? 'up, which pushes gold down' : D < 0 ? 'down, which lifts gold' : 'not clear'}.`, 'dollar')
      + li(!L ? 'na' : W.fib ? 'ok' : 'no', 'Pullback to 50 to 61%', !L ? na : `Price took back ${Math.round(Math.max(0, L.now) * 100)}% of the last move, ${Math.round(L.deep * 100)}% at most. The area is ${M(Math.min(L.f50, L.f61))} to ${M(Math.max(L.f50, L.f61))}.`, 'fib')
      + li(!L ? 'na' : W.zone ? 'ok' : 'no', s > 0 ? 'Buying zone' : s < 0 ? 'Selling zone' : 'Zone', !L ? na : z0 ? `The pullback touched ${M(z0.lo)} to ${M(z0.hi)}.` : 'The pullback has not touched one.', 'zone')
      + li(!L ? 'na' : W.sweep ? 'ok' : 'no', 'Stops taken', !L ? na : R.sweeps.length ? `Price went past ${M(R.sweeps[R.sweeps.length - 1].p)} and closed back.${R.sweeps.length > 1 ? ` That is ${R.sweeps.length} times. If it still does not move, he drops the idea.` : ''}` : `He likes to see early ${s > 0 ? 'buyers' : 'sellers'} stopped out first.`, 'sweep')
      + li(!L ? 'na' : W.close ? 'ok' : 'no', '15m candle close', !L ? na : `A ${s > 0 ? 'green' : 'red'} candle must close ${s > 0 ? 'above' : 'below'} EMA 9 (${M(R.e9)}) and EMA 15 (${M(R.e15)}). A candle still moving does not count.`, 'close')
      + li(!L ? 'na' : !R.broken && R.count >= Y.SET.reasons ? 'ok' : 'no', 'Reasons together', !L ? na : `${R.count} of 4: pullback, zone, stops taken, close.`, 'reasons')
      + li(R.side ? 'no' : 'ok', 'Not sideways', R.side ? 'EMA flat and mixed candles. Wait.' : 'The 15m chart is moving.', 'side')
      + li(soon ? 'no' : 'ok', 'No big news close', x ? `Next: ${esc(plain(x))}, ${at(x.ts / 1000, { weekday: 'short' })}.` : 'No big US news left this week.', 'news')
      + li(z ? 'ok' : 'na', 'Stop and target', z ? `Stop behind the ${z0 ? 'zone' : 'pullback'}. Target twice the stop.` : 'Stop behind the zone, target at least twice the stop.', 'stop'));
    const done = trades.filter((q) => q.end), won = done.filter((q) => q.hit === 'target').length;
    put('odds', `<b>How these rules did</b> ${done.length ? `Last ${Math.round((lastBar - F.m15[0].t) / 86400) - 4} days on these prices: ${done.length} signal${done.length > 1 ? 's' : ''}, <i class="up">${won} reached the target</i>, <i class="dn">${done.length - won} hit the stop</i>.` : 'No finished signal in the last days on these prices.'} In our longer test, Nov 7 to Dec 24 2026, 4 of 10 signals reached the target and 6 hit the stop. That is far too few to say it works. Demo account only.`);
    const f = `<b>MA 200 is our line, not his.</b> It only shows, it does not block a trade. Price is ${side200() > 0 ? 'above' : 'below'} it on 1H.`; put('ours', f);
  }

  // ---------- chart ----------
  const bars = (k = tf) => { if (k === 'm5') return feed.m5; if (k === 'm15') return E.resample(feed.m5, 900); const own = E.resample(feed.m5, 3600), h = feed.h1.filter((b) => b.t < own[1].t).concat(own.slice(1)); return k === 'h1' ? h : E.resample(h, 14400); };
  const sma = (B, n) => { let q = 0; return B.map((b, i) => { q += b.c - (i >= n ? B[i - n].c : 0); return i >= n - 1 ? q / n : null; }); };
  const side200 = () => { const x = sma(bars('h1'), 200).pop(); return x == null ? 0 : Math.sign(price() - x); };
  function draw() {
    const B = bars(), V = B.slice(-420), off = B.length - V.length, sec = TF[tf][1], last = V[V.length - 1], fut = [], small = innerWidth < 760, ahead = small ? 10 : { h4: 14, h1: 18, m15: 26, m5: 36 }[tf];
    for (let t = last.t + sec, g = 0; fut.length < ahead && g < 1200; t += sec, g++) if (E.isOpen(t)) fut.push(t);
    chart.data(V, fut, sec); chart.lastT = last.t; Z = { V, fut, last };
    const L = (on.has('ema') ? [['EMA 9', '#12a150', 2, E.ema(B, 9)], ['EMA 15', '#e0322b', 2, E.ema(B, 15)]] : []).concat(on.has('ma') ? [['MA 200', '#1553e0', 4, sma(B, 200)]] : []);
    chart.lines(L.map(([, color, w, q]) => ({ name: '', color, w, data: q.slice(off).map((y, i) => ({ time: V[i].t, value: y })).filter((y) => y.value != null) })));
    put('lg', L.map(([n, color, , q]) => { const y = q[q.length - 1]; return `<span>${n}<b style="color:${color}">${y == null ? '' : y.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</b></span>`; }).join(''));
    if (zoomed !== tf) { zoomed = tf; chart.zoom((small ? 52 : 110) + fut.length); }
    shapes(); buttons();
  }
  function shapes() {
    const { V, fut, last } = Z, c = price(), a = E.atr(V), S = [], add = (k, o) => S.push({ k, ...o }), seen = [c - 3 * a, c + 3 * a], L = R.leg, s = R.dir, A = answer(), z = A.z, small = innerWidth < 760, T = [last.t, ...fut], pt = (f) => T[Math.min(T.length - 1, Math.round(f * (T.length - 1)))], near = (p) => Math.abs(p - c) < 14 * R.a1;
    if (on.has('zone')) R.zones.forEach((q) => { if (q && near(q.side < 0 ? q.lo : q.hi)) { add('zone', { back: 1, right: 1, line: 1, lo: q.lo, hi: q.hi, t: q.t, color: q.side > 0 ? UP : DN, text: `${q.side > 0 ? 'Buying' : 'Selling'} zone ${M(q.side > 0 ? q.hi : q.lo)}` }); if (Math.abs((q.lo + q.hi) / 2 - c) < 6 * R.a1) seen.push(q.lo, q.hi); } });
    if (L && on.has('fib')) {
      add('zone', { back: 1, right: 1, lo: Math.min(L.f50, L.f61), hi: Math.max(L.f50, L.f61), t: L.b.t, color: '#c98f00', text: `50 to 61% ${M(L.f50)}` }); add('line', { p: L.f78, t: L.b.t, color: '#a86a00', dash: [3, 5], text: `78% ${M(L.f78)}`, right: 1 });
      add('seg', { t0: L.a.t, t1: L.b.t, p0: L.a.p, p1: L.b.p, color: '#a86a00', dash: [6, 5], w: 2 }); seen.push(L.f50, L.f61, L.b.p);
    }
    if (L && on.has('sweep')) for (const q of R.sweeps.slice(-3)) if (q.t >= V[0].t) add('mark', { t: q.t, p: q.x, up: s > 0, color: '#8057e8', text: 'Stops taken' });
    if (on.has('past')) for (const q of trades) if (q.t >= V[0].t && q !== z) add('mark', { t: q.t - 900, p: q.entry, up: q.side > 0, big: 1.1, color: q.side > 0 ? UP : DN, text: `${Act(q.side)}${q.hit ? (q.hit === 'target' ? ' ✓' : ' ✗') : ''}` });
    const arrow = (pts, color, w, text, dash) => { add('arrow', { pts, color, w, text, dash }); seen.push(...pts.map((p) => p[1])); };
    if (z) {
      for (const [p, color, text] of [[z.entry, '#53617a', 'Entry'], [z.stop, DN, 'Stop'], [z.target, UP, 'Target']]) { add('line', { p, t: z.t, color, w: 2.5, right: 1, text: `${text} ${P1(p)}` }); seen.push(p); }
      arrow([[last.t, c], [pt(0.6), z.target]], z.side > 0 ? UP : DN, R.state === 'enter' ? 10 : 6, R.state === 'enter' ? Act(z.side) : 'Already running', R.state === 'enter' ? null : [12, 9]);
    } else if (!s) { // two ways it can go: which close brings each side back
      const day = R.T.d.dir; for (const d of [1, -1]) { // the trend that points the other way has to turn first
        const q = (day === d ? R.T.h4 : R.T.d).flip; if (!q) continue; const name = day === d ? '4H' : 'Day', text = `${d > 0 ? 'Buys' : 'Sells'} if the ${name} closes ${d > 0 ? 'above' : 'below'} ${M(q.p)}`, f = (q.p - c) * d, near = f > 0 && f < 5 * R.a1;
        if (near) add('line', { p: q.p, color: d > 0 ? UP : DN, dash: [6, 4], w: 2, right: 1, text }); arrow([[last.t, c], [pt(0.5), c + d * Math.max(2 * R.a1, Math.min(4 * R.a1, near ? f : 4 * R.a1))]], d > 0 ? UP : DN, 4, near ? '' : text, [9, 7]);
      }
    } else if (R.state === 'pullback') arrow([[last.t, c], [pt(0.35), (L.f50 + L.f61) / 2], [pt(0.8), L.b.p]], INK, 5, `Plan: pullback, then ${act(s)}`, [12, 9]);
    else if (R.state !== 'broken') arrow([[last.t, c], [pt(0.25), R.state === 'late' ? c - s * a : s > 0 ? Math.max(R.e9, R.e15) : Math.min(R.e9, R.e15)], [pt(0.75), L.b.p]], INK, 5, R.state === 'close' ? `${Act(s)} only after a 15m close` : 'Plan, not an entry', [12, 9]);
    chart.shapes(S, [Math.min(...seen), Math.max(...seen)]);
  }
  function buttons() {
    if (!$('pick').children.length) $('pick').innerHTML = Object.entries(PICK).map(([k, [n, c]]) => `<button data-k="${k}" style="--c:${c}"><i></i>${esc(n)}</button>`).join('');
    for (const b of $('pick').children) b.setAttribute('aria-pressed', on.has(b.dataset.k));
    for (const b of $('tf').children) b.setAttribute('aria-pressed', b.dataset.k === tf);
  }
  $('pick').onclick = (e) => { const b = e.target.closest('button'); if (!b || !R) return; const k = b.dataset.k; if (!on.delete(k)) on.add(k); draw(); };
  $('tf').onclick = (e) => { const b = e.target.closest('button'); if (b && R) { tf = b.dataset.k; draw(); } };

  // ---------- today's red US news: one question, one answer ----------
  const PLAIN = { NFP: 'jobs report', CPI: 'inflation (CPI)', PPI: 'factory inflation (PPI)', PCE: 'inflation (PCE)', FOMC: 'Fed interest rates', 'Fed speech': 'Fed speech', ADP: 'private jobs (ADP)', 'Jobless Claims': 'jobless claims', JOLTS: 'job openings', 'Retail Sales': 'retail sales', 'UoM Sentiment': 'consumer mood', 'Consumer Confidence': 'consumer confidence' };
  const plain = (x) => PLAIN[x.fam] || x.name, big = (d) => `<svg viewBox="0 0 80 90" aria-hidden="true"><path${d < 0 ? ' transform="rotate(180 40 45)"' : ''} d="M40 2L78 44H54V88H26V44H2Z" fill="currentColor"/></svg>`;
  const box = (q, d, word, small, k = '') => `<div><p>${q}</p><div class="huge ${cl(d)} ${k}">${d ? big(d) : ''}${word}</div><small>${small}</small></div>`;
  const NY = { timeZone: 'America/New_York' }, day = (t) => new Date(t * 1000).toLocaleDateString('en-US', NY), hour = (t) => +new Date(t * 1000).toLocaleString('en-US', { ...NY, hour: 'numeric', hourCycle: 'h23' });
  function news() {
    const W = window.newsWeek && window.newsWeek(); if (!W || !R) return; const n = nowS(), red = W.filter((x) => x.hi && hour(x.ts / 1000) >= 8 && hour(x.ts / 1000) < 17), T = new Map();
    for (const x of red) { const t = x.ts / 1000; if (day(t) === day(n)) T.set(t, (T.get(t) || []).concat(x)); }
    const L = [...T].sort((a, b) => a[0] - b[0]), title = (X) => { const P = [...new Set(X.map(plain))]; return P.length > 1 ? P.slice(0, -1).join(', ') + ' and ' + P[P.length - 1] : P[0]; }, c = price(), d1 = side200();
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
  const text = (id) => $(id).innerHTML.replace(/<\/(li|div|b|strong|span|dt|dd)>/g, '\n').replace(/ <a [^>]*>[^<]*<\/a>/g, '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/\s*\n\s*/g, '\n').trim(), loading = 'The live prices are still loading. Try again in a few seconds.';
  const calendar = () => { const W = (window.newsWeek && window.newsWeek()) || [], L = W.filter((x) => x.hi && x.ts / 1000 > nowS() - 43200).map((x) => `- ${at(x.ts / 1000, { weekday: 'short' })}: ${plain(x)}`); return L.length ? L.join('\n') : 'No big US news left this week.'; };
  const steps = () => [...$('steps').children].map((e, i) => `${i + 1}. ${{ ok: 'YES', no: 'NOT YET', na: 'NOT NOW' }[e.className]}: ${e.firstChild.textContent}. ${e.lastChild.firstChild ? e.lastChild.textContent.replace(/ his words$/, '') : ''}`).join('\n');
  window.liveChat = {
    questions: ['Buy or sell now?', 'What is he waiting for?', 'Which checks are done?', 'Big US news?'],
    brief() { if (!R) return loading; const a = answer(); return `**${a.title}.** ${a.text}`; },
    answer(i) { if (!R) return loading; return i < 2 ? this.brief() + '\n\nThis is a study of his rules, not advice. Demo account only.' : i === 2 ? steps() : calendar(); },
    context() { if (!R) return loading; const a = answer(); return `PAGE: Live gold map that follows the public teaching of the trader Mayank Raj (The Trade Room), in his order of checks. He did not make or approve it. TIME: ${new Date().toLocaleString('en-US', { timeZone: tz })} (${tz}). Every time below is in this time zone. PRICE ${M(price())}${feed.source === 'backup' ? ' (backup feed, a gold token: it can sit $20 or more away from the broker price, say so when you give a price)' : ''}.\nANSWER NOW: ${a.title}. ${text('ans')}\nHIS CHECKS IN ORDER:\n${steps()}\nPAST SIGNALS: ${text('odds')}\n${text('ours')}\nBIG US NEWS:\n${calendar()}\nRULE: Never tell the visitor to enter when ANSWER NOW does not say BUY or SELL. The number settings (swing size, zone size, how many reasons) are the map's, not his.`; },
  };

  fetch('live-stats.json?v=20261224g').then((r) => r.json()).then((j) => { stats = j; news(); }).catch(() => {});
  const refresh = () => { status(); show(); news(); }; setInterval(refresh, 10000); [1200, 3000, 6000].forEach((ms) => setTimeout(refresh, ms)); loadDollar(); setInterval(loadDollar, 600000); feed.start();
})();
