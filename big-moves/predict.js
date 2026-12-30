// The Prediction page: which side it is right now, then the charts from big to small, and a 5 minute chart with every step.
// The rule is in structure_rule.js, signal.js picks its settings. This file only draws and explains them.
(function () {
  const E = window.GoldEngine, F = window.GoldFakeout, Q = window.GoldSignal, G = window.GoldStructure, $ = (id) => document.getElementById(id), tz = window.GM_TZ; // zone.js
  const UP = '#0c7a3d', DN = '#c81e1e', INK = '#0b1b33', BLUE = '#1553e0', GREY = '#53617a', DAY = 86400, nowS = () => Date.now() / 1000, small = () => innerWidth < 760;
  const M = (x) => '$' + x.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }), word = (d) => (d > 0 ? 'up' : d < 0 ? 'down' : 'not clear'), html = (id, x) => { if ($(id).innerHTML !== x) $(id).innerHTML = x; };
  const at = (t) => { const d = new Date(t * 1000), o = { timeZone: tz }, same = d.toLocaleDateString('en-US', o) === new Date().toLocaleDateString('en-US', o); return d.toLocaleString('en-US', { ...o, hour: 'numeric', minute: '2-digit', ...(same ? {} : { weekday: 'short', month: 'short', day: 'numeric' }) }); };
  // The five charts and the main one. n: candles in view, on a computer and on a phone
  const P = { main: { sec: 3600, n: [130, 50] }, d1: { sec: DAY, n: [70, 40] }, h4: { sec: 14400, n: [80, 42] }, h1: { sec: 3600, n: [80, 42] }, m15: { sec: 900, n: [90, 44] }, m5: { sec: 300, n: [110, 52] } };
  for (const k in P) P[k].C = window.GoldChart($('c-' + k), () => tz, true);
  const vol = P.m5.C.chart.addSeries(window.LightweightCharts.HistogramSeries, { priceFormat: { type: 'volume' }, priceLineVisible: false, lastValueVisible: false }, 1);
  { const p = P.m5.C.chart.panes(); p[0].setStretchFactor(5); p[1].setStretchFactor(1); }
  // The averages of Naren's Elefin chart, in its colors. They are only drawn: the signal does not read them.
  // Blue has no name on that chart. A 200 candle average is within $0.15 of both of its values, on 5m and 15m.
  const sma = (B, n) => { let s = 0; return B.map((b, i) => { s += b.c - (i >= n ? B[i - n].c : 0); return i >= n - 1 ? s / n : null; }); };
  const AVG = [['MA 200', '#2f8df5', 4, (B) => sma(B, 200)], ['MA 25', '#f0474f', 2, (B) => sma(B, 25)], ['SMMA 15', '#43a047', 2, (B) => E.smma(B, 15).map((v, i) => (i < 60 ? null : v))]];
  for (const k of ['main', 'm15', 'm5']) P[k].avg = AVG.map(([, color, lineWidth]) => P[k].C.chart.addSeries(window.LightweightCharts.LineSeries, { color, lineWidth, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, autoscaleInfoProvider: () => null }));
  function averages(k, B, tick) { // tick: only the last candle moved
    if (!P[k].avg) return; const T = P[k].C.candles.data(), V = AVG.map((a) => a[3](B)), i = B.length - 1;
    P[k].avg.forEach((s, j) => { if (!tick) s.setData(B.flatMap((b, q) => (V[j][q] == null ? [] : [{ time: T[q].time, value: V[j][q] }]))); else if (V[j][i] != null && T[i]) s.update({ time: T[i].time, value: V[j][i] }); });
    html('a-' + k, AVG.map(([name, color], j) => (V[j][i] == null ? '' : `<span><i style="background:${color}"></i>${name} <b>${M(V[j][i])}</b></span>`)).join(''));
  }
  const feed = window.GoldFeed(onFeed, 200, true); let R = null, calls = [], X = null, key = '', sel = -1, big = [], plan = null, results = {}, fixed = [], lim = null, lastBook = 0; // sel: the past signal in view, -1 is now. big: high-impact US news, plan: all the release dates, results: the official numbers by month

  // ---------- what is true now ----------
  // Vamshhi's Part 3 (structure.js), drawn: Daily, 4H, 1H, 15m and 5m, each worked out again when one of its candles closes
  const ST = {}; let drawn = true; const TF = { [DAY]: 'Daily', 14400: '4H', 3600: '1H', 900: '15m', 300: '5m' };
  function structure(shut, done, days) {
    const sets = { [DAY]: days, 14400: F.group(done, 14400).filter((b) => b.t + 14400 <= nowS()), 3600: done, 900: F.group(shut, 900).filter((b) => b.t + 900 <= nowS()), 300: shut };
    for (const s in sets) { const B = sets[s], id = B.length ? `${feed.source} ${B[0].t} ${B[B.length - 1].t}` : ''; if (B.length && (!ST[s] || ST[s].id !== id)) ST[s] = { id, ...G.read(B, +s) }; }
  }
  const RS = Q.SET.big, BIG = RS === 900 ? '15 minute' : '1 hour', BM = TF[RS]; // the chart that gives the side
  function work() { // the candle still open may end a trade, but it never starts one
    const B = feed.m5, z = B[B.length - 1], run = z.t + 300 > nowS(), shut = run ? B.slice(0, -1) : B;
    R = Q.read(shut, run ? z : null); calls = R.calls.filter((c) => c.t > B[0].t + 10 * DAY || c === R.open); // the structure needs about ten days of candles before it is complete
    const H = E.hours(B, feed.h1, nowS() + 3600), done = H.filter((b) => b.t + 3600 <= nowS()), D = []; let x = null;
    for (const b of H) { const t = E.goldDay(b.t) * DAY + DAY / 2; if (x && x.t === t) { x.h = Math.max(x.h, b.h); x.l = Math.min(x.l, b.l); x.c = b.c; } else D.push(x = { t, o: b.o, h: b.h, l: b.l, c: b.c }); }
    const full = E.isOpen(nowS()) ? D.slice(0, -1) : D, T = { d1: F.trend(full, DAY), h4: F.trend(F.group(done, 14400), 14400), h1: F.trend(done, 3600) };
    structure(shut, done, full);
    const c = z.c, o = R.open, w = R.now, side = o ? o.side : w.side, avg = shut.slice(-20).reduce((s, b) => s + (b.h - b.l) / 20, 0), h4 = T.h4(Infinity), h1 = T.h1(Infinity);
    // where the lower high (or higher low) must form: from a third of the way back up to the old high
    const born = (p, s) => { const b = shut.filter((x) => w.broke && x.t >= w.broke.from).find((x) => (s > 0 ? x.h : x.l) === p); return b ? b.t : w.broke ? w.broke.t : z.t; };
    const own = w.side ? { p: w.guard, b: w.need, s: -w.side, t: born(w.guard, -w.side) } : null, leg = w.side ? { p: w.leg, t: born(w.leg, w.side) } : null;
    const near = w.step === 'ready', fresh = !!o && nowS() - o.t < 600 && o.stops.length === 1 && (c - o.entry) * side < 0.3 * o.risk;
    X = { H, D, T, c, o, w, side, avg, own, leg, h4, h1, near, fresh, open: E.isOpen(nowS()), day: T.d1(Infinity) };
  }
  // No new entry from 30 minutes before to 60 minutes after big US news. It is for safety: in our tests it changed the results very little.
  // The minutes are ours. He says to respect the news, but gives no exact time.
  const BEFORE = 1800, AFTER = 3600, news = () => big.filter((e) => e.t > nowS() - AFTER && e.t <= nowS() + BEFORE).pop(), known = () => !!plan && Date.parse(plan.until) / 1000 > nowS() + 7 * DAY; // past its last dates the calendar is not trusted
  const zoneAt = (t) => `${at(t)} ${new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'short' }).formatToParts(t * 1000).find((x) => x.type === 'timeZoneName').value}`;
  const clock = (t) => new Date(t * 1000).toLocaleTimeString('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' });

  // ---------- the words ----------
  function head() {
    const n = nowS(), open = E.isOpen(n), ok = open && feed.ok && feed.fresh(); $('live').className = 'live' + (ok ? ' on' : ''); $('live').lastElementChild.textContent = !open ? 'Market closed' : ok ? 'Live' : 'Connecting'; if (!X) return;
    const { side: d, o, w, own, c, fresh } = X, nw = news(), buy = d > 0, name = buy ? 'buy' : 'sell', turn = buy ? 'higher low' : 'lower high', old = buy ? 'old low' : 'old high', back = buy ? 'down' : 'up', color = buy ? 'green' : 'red';
    // full color only when there is something to do
    $('now').className = 'now' + (d ? ' ' + name : '') + (d && open && fresh && !nw && known() ? ' hot' : ''); $('h').textContent = d ? (buy ? 'Buy side' : 'Sell side') : 'No side';
    $('act').textContent = !open ? 'Gold is closed' : nw ? 'Wait, big news' : !d ? 'Wait' : o ? (fresh ? (known() ? `${buy ? 'Buy' : 'Sell'} now` : 'Check the news first') : 'Running, do not enter late') : w.step === 'ready' ? 'Get ready' : `Wait, do not ${name} yet`;
    let t = !d ? `The last ${BIG} move ended. ${w.low ? `A ${BIG} close below <b>${M(w.low.p)}</b> starts the sell side.` : ''} ${w.high ? `A close above <b>${M(w.high.p)}</b> starts the buy side.` : ''}`
      : o ? `A ${turn} formed at <b>${M(o.turn)}</b> and a strong ${color} candle closed at ${at(o.t)}. Entry <b>${M(o.entry)}</b>, stop now <b>${M(o.last)}</b>. No fixed target: the stop follows each new ${BIG} ${turn}.${w.side === d ? '' : ` The ${BIG} structure has ${w.side ? 'turned the other way' : 'ended'} since then. The test stays in until the stop.`}`
      : `The ${BIG} broke ${buy ? 'above' : 'below'} <b>${M(w.broke.p)}</b>, so we look for ${name}s only. ` + { wait: `Do not ${name} here. Wait for price to come back ${back} to <b>${M(w.need)}</b> or ${buy ? 'lower' : 'higher'}, but not to the ${old} at <b>${M(w.guard)}</b>. Then a strong ${color} 5 minute candle is the ${name}.`,
        ready: `Price came back ${back} to <b>${M(w.pull ?? c)}</b> and did not touch the ${old} at <b>${M(w.guard)}</b>. If a strong ${color} 5 minute candle closes now, that is the ${turn}, and the ${name}.`,
        touch: `But price touched the ${old} at <b>${M(w.guard)}</b>, so this is not a ${turn}. No ${name} until price makes a new ${buy ? 'high' : 'low'}, past <b>${M(w.leg)}</b>.`,
        done: `This pullback already gave its signal. The next one needs a new ${buy ? 'high' : 'low'} first, past <b>${M(w.leg)}</b>.` }[w.step];
    t += ` Gold ${open ? 'is' : 'closed at'} <b>${M(c)}</b>${open ? ' now' : ''}.`;
    if (nw) t += ` <b>${nw.name} ${nw.t > n ? 'comes' : 'came'} at ${at(nw.t)}. Do not enter before ${at(nw.t + AFTER)}.</b>`;
    if (feed.source === 'backup') t += ' <b>The main price feed is not answering.</b> These are prices of a gold token, which can sit $20 or more away from your broker.'; html('s', t);
    const e = big.find((x) => x.t > n - AFTER);
    html('nw', !known() ? '<b>News calendar is not up to date.</b> Check Forex Factory yourself before you enter.' : e ? `<b>${e.name}</b> ${zoneAt(e.t)}. No entry from ${clock(e.t - BEFORE)} to ${clock(e.t + AFTER)}.` : '<b>None in our calendar.</b>');

    const says = (k, T) => { const v = T(Infinity), b = v > 0 ? T.lo : T.hi; return `<b>${v > 0 ? 'Going up.' : v < 0 ? 'Going down.' : 'Not clear.'}</b> ${v && b != null ? `It turns ${v > 0 ? 'down' : 'up'} if a candle closes ${v > 0 ? 'below' : 'above'} ${M(b)}.` : ''}`; };
    const against = (v) => (d && v && v !== d ? ` It is against the ${name}, so be careful.` : ''); html('t-d1', says('d1', X.T.d1) + against(X.day)); html('t-h4', says('h4', X.T.h4) + against(X.h4)); const rule = !w.side ? 'No side here now. We wait for a candle to close past the last high or low.' : `<b>${w.side > 0 ? 'Up: buy the higher low.' : 'Down: sell the lower high.'}</b> This chart gives the side. It ends if a candle closes ${w.side > 0 ? 'below' : 'above'} ${M(w.flip)}.`;
    html('t-h1', RS === 3600 ? rule : says('h1', X.T.h1) + against(X.h1));
    html('t-m15', RS === 900 ? rule : o ? `A ${name} is running. The stop is at ${M(o.last)} now.` : w.step === 'wait' || w.step === 'ready' ? `${w.step === 'ready' ? 'Price is in' : 'We wait for price to come to'} the ${w.side > 0 ? 'buy' : 'sell'} zone, ${M(Math.min(own.p, own.b))} to ${M(Math.max(own.p, own.b))}.` : 'The same lines, closer. Nothing to wait for here right now.');
    story(); list();
  }
  function story() { // what the structure says on the chart in view, on every timeframe, and next to our signal
    const r = ST[P.main.sec], q = ST[14400], d = X.side, v = X.w.side, mine = P.main.sec === RS; if (!r || !q) return; const top = P.main.sec >= 14400, w = r.wait, up = w && w.s > 0, NOW = { up: 'Up', down: 'Down', side: 'Sideways', none: 'Not clear' }, call = (x) => (x === ST[RS] ? (v > 0 ? 'Up' : v < 0 ? 'Down' : 'Not clear') : x.state === 'wait' ? `Broke ${x.wait.s > 0 ? 'up' : 'down'}, not confirmed` : NOW[x.state]), tone = (x) => (x === ST[RS] ? (v > 0 ? 'up' : v < 0 ? 'dn' : '') : x.state === 'up' ? 'up' : x.state === 'down' ? 'dn' : x.state === 'wait' ? 'wt' : '');
    html('st-tf', [DAY, 14400, 3600, 900].filter((s) => ST[s]).map((s) => `<span class="${tone(ST[s])}"><small>${TF[s]}</small> ${call(ST[s])}</span>`).join(''));
    let t = `<b>${TF[P.main.sec]}: ${call(r)}.</b> `;
    if (mine) t += v ? `A candle closed ${v > 0 ? 'above the old high' : 'below the old low'}, ${M(X.w.broke.p)}. We ${v > 0 ? 'buy the higher low, when a green candle forms' : 'sell the lower high, when a red candle forms'}. If a candle closes ${v > 0 ? 'below' : 'above'} ${M(X.w.flip)}, this is over.` : 'There is no side now. We wait for a candle to close past the last high or low.';
    else if (r.state === 'wait') t += `A candle closed ${up ? 'above the last high' : 'below the last low'}, ${M(w.level.p)}. That is only a warning. Wait for a ${up ? 'higher low' : 'lower high'} to confirm it${top ? `, then look for ${up ? 'buys' : 'sells'}` : ''}.${w.ref ? ` A close ${up ? 'below' : 'above'} ${M(w.ref.p)} means the break failed.` : ''}`;
    else if (r.state === 'side') t += `Price moves between ${M(r.side.low[0])} and ${M(r.side.top[1])}. Wait for it to break out. The break can be fake, so take it only if it agrees with the bigger trend${P.main.sec < 14400 ? ` (4H: ${call(q).toLowerCase()})` : ''}.`;
    else if (r.state === 'none') t += 'There is no confirmed trend yet.';
    else { const a = r.state === 'up', l = a ? r.lo : r.hi; t += `${top ? `Look for ${a ? 'buys' : 'sells'} only.` : `The swings on this chart go ${a ? 'up' : 'down'}. The side comes from the ${BM}, not from here.`}${l ? ` The first warning is a candle closing ${a ? 'below the last low' : 'above the last high'}, ${M(l.p)}.` : ''}`; }
    html('st', t); const side = d > 0 ? 'buy' : 'sell', same = q.state === (d > 0 ? 'up' : 'down'), other = q.state === (d > 0 ? 'down' : 'up');
    html('st-us', !d ? '' : same ? `The 4H goes the same way as this ${side}.` : other ? `<b>Be careful:</b> the 4H goes against this ${side}.` : `The 4H does not confirm this ${side} (${call(q).toLowerCase()}).`);
  }
  function plan15(right = 1) { // what the rule waits for, on its own chart and the smaller ones
    const { w, own, leg } = X, d = w.side, line = (x, text, color) => ({ k: 'line', p: x.p, t: x.t, color, w: 2, dash: [7, 4], right, text }), S = [];
    if (!d) { if (w.low) S.push(line(w.low, `Close below ${M(w.low.p)}: sell side`, DN)); if (w.high) S.push(line(w.high, `Close above ${M(w.high.p)}: buy side`, UP)); return S; } if (X.o) return S;
    const n = d > 0 ? 'low' : 'high'; if (w.step === 'wait' || w.step === 'ready') S.push({ k: 'zone', back: 1, line: 1, lo: Math.min(own.p, own.b), hi: Math.max(own.p, own.b), t: own.t, color: d > 0 ? UP : DN, right, text: d > 0 ? 'Buy zone: higher low forms here' : 'Sell zone: lower high forms here' });
    S.push(line(own, `Old ${n} ${M(own.p)}`, INK), line(leg, `Last ${d > 0 ? 'high' : 'low'} ${M(leg.p)}`, GREY)); return S;
  }
  function shape(sec, end) { // the same thing as lines and names on the main chart
    const r = ST[sec], S = [], from = P.main.B && P.main.B[0].t; if (!r || !drawn) return S; const Z = r.swings.filter((w) => w.t >= from).slice(-24), w = r.wait;
    Z.slice(1).forEach((x, i) => S.push({ k: 'seg', t0: Z[i].t, p0: Z[i].p, t1: x.t, p1: x.p, color: '#6b4fd8', w: 1.5 })); for (const x of Z) if (x.name) S.push({ k: 'mark', plain: 1, clip: 1, up: x.s < 0, t: x.t, p: x.p, color: '#4d33b5', text: x.name });
    if (sec <= RS) S.push(...plan15()); else if (r.state === 'side') for (const [[lo, hi], n] of [[r.side.top, 'Top'], [r.side.low, 'Bottom']]) S.push({ k: 'zone', back: 1, line: 1, lo, hi, t: r.side.t, color: '#6b4fd8', right: 1, text: `${n} of the range` });
    else if (r.state === 'wait') S.push({ k: 'line', p: w.level.p, t: w.level.t, color: '#6b4fd8', w: 2, dash: [7, 4], right: 1, text: `${w.s > 0 ? 'Old high' : 'Last low'} broken, not confirmed` });
    for (const e of r.equal) if (Math.abs(e.p - X.c) < X.c * 0.02) S.push({ k: 'line', p: e.p, t: e.t, color: '#a15c00', w: 1.5, dash: [2, 4], text: `Equal ${e.s > 0 ? 'highs, stops above' : 'lows, stops below'}` });
    return S;
  }
  function list() { // the steps of one side, in the order a trader looks
    const z = calls[sel], { w } = X, o = z || X.o, d = z ? z.side : X.side; if (!d) { $('lt').textContent = 'No side right now'; html('list', `<li class="n"><i>✕</i><div><b>No clear ${BIG} structure</b><span>Wait for a ${BIG} candle to close past the last high or low. Then the steps of that side come here.</span></div></li>`); return; }
    const buy = d > 0, N = buy ? 'buy' : 'sell', turn = buy ? 'higher low' : 'lower high', color = buy ? 'green' : 'red', side = buy ? 'low' : 'high', q0 = o || w, Q3 = o ? F.parts(feed.m5.filter((b) => b.t + 300 <= nowS()), o) : [], nw = news(), touch = !o && w.step === 'touch', over = !o && w.step === 'done', back = !!o || w.step === 'ready'; let now = false;
    const st = (ok) => (ok ? 'y' : now ? '' : ((now = true), 'w')), part = (n) => { const q = Q3.find((x) => x.n === n); return `${n}%${q ? ` at ${M(q.p)}` : ''}`; };
    const L = [['y', `${BIG[0].toUpperCase() + BIG.slice(1)} broke the old ${buy ? 'high' : 'low'}`, `A candle closed ${buy ? 'above' : 'below'} ${M(q0.broke.p)}. The market is ${buy ? 'bullish, so we only buy' : 'bearish, so we only sell'}.`],
      ...(z ? [] : [[nw || !known() ? 'n' : 'y', nw ? 'Big US news is close' : known() ? 'No big US news right now' : 'We cannot see the news calendar', nw ? `${nw.name}, ${at(nw.t)}. Do not enter before ${at(nw.t + AFTER)}.` : known() ? 'We do not enter from 30 minutes before to 1 hour after it.' : 'Check Forex Factory yourself before you enter.']]),
      ...(over ? [['w', `Wait for a new ${buy ? 'high' : 'low'}`, `This pullback already gave its ${N}. Price must first go past ${M(w.leg)}.`]] : [
      [touch ? 'y' : st(back), `Price comes back ${buy ? 'down' : 'up'}`, o ? `It came back to ${M(o.turn)}.` : `At least a third of the way, to ${M(w.need)}. Do not ${N} before that.`],
      [touch ? 'n' : back ? 'y' : '', `It does not touch the old ${side}`, `The old ${side} is ${M(q0.guard)}. ${touch ? `Price touched it, so there is no ${N} until a new ${buy ? 'high' : 'low'}.` : `Staying ${buy ? 'above' : 'below'} it makes a ${turn}.`}`],
      [touch ? '' : st(o), `A strong ${color} candle closes`, o ? `The 5 minute candle closed at ${M(o.entry)}. That is the ${N}.` : `A 5 minute candle, ${color}, with a body of at least half its size, closing past the body of the one before.`]]),
      [o && Q3.length === 3 ? 'y' : o ? st(false) : '', `${buy ? 'Buy' : 'Sell'} in 3 parts`, `${part(30)}, then ${part(50)}, then ${part(20)}. The first goes at the candle close, the second when price moves on, the third on a small step back. Only the first price was tested.`],
      [o ? 'y' : '', 'Stop', `${o ? `First stop ${M(o.stop)}.` : `Just ${buy ? 'below the higher low' : 'above the lower high'}.`} Risk 1% or less on all three parts together.`],
      [o ? 'y' : '', 'No fixed target, move the stop', `When a new ${BIG} ${turn} forms, move the stop just ${buy ? 'below' : 'above'} it. Get out when price hits it.${o ? (o.stops.length > 1 ? ` It moved ${o.stops.length - 1} time${o.stops.length > 2 ? 's' : ''}, ${z && z.end ? 'last' : 'now'} at ${M(o.last)}.` : ' It has not moved' + (z && z.end ? '.' : ' yet.')) : ''}`],
      ['n', `No ${N}`, `${z ? `If price goes back past the old ${side}, the idea is wrong.` : w.side === d ? `If a ${BIG} candle closes ${buy ? 'below' : 'above'} ${M(w.flip)}, this side is over.` : 'The structure has changed since the entry.'} Also not in the middle, and not late.`]];
    $('lt').textContent = `${z ? 'Past signal: ' : ''}${buy ? 'Buy' : 'Sell'} side, step by step`; html('list', L.map(([k, b, x], i) => `<li class="${k}"><i>${k === 'y' ? '✓' : k === 'n' ? '✕' : i + 1}</i><div><b>${b}</b><span>${x}</span></div></li>`).join(''));
  }

  // ---------- the charts ----------
  const barsOf = (k) => (k === 'd1' ? X.D : P[k].sec === 300 ? feed.m5 : P[k].sec === 900 ? E.resample(feed.m5, 900) : P[k].sec === 3600 ? X.H : F.group(X.H, 14400));
  const here = (B, up = true) => ({ k: 'mark', plain: 1, up, clip: 1, t: B[B.length - 1].t, p: up ? B[B.length - 1].l : B[B.length - 1].h, color: INK, text: 'Price is here' });
  // ---------- heat map and volume profile (heat.js), under the candles of the main and the 5 minute chart ----------
  let store = null; try { store = window.localStorage; } catch (e) { store = null; } const rec = window.GoldHeat.recorder(store), show = { heat: true, vp: true }; let lastRec = 0;
  setInterval(() => rec.save(), 60000); addEventListener('pagehide', () => rec.save());
  function heat(sec) {
    const cols = rec.columns(sec), all = cols.flatMap((c) => c.rows.map((r) => r[2])).sort((a, b) => a - b), top = all[Math.floor(all.length * 0.98)] || 1, last = cols[cols.length - 1]; // the darkest color starts at the biggest 2%
    return cols.length ? [{ k: 'heatmap', back: 1, live: X.open && feed.source === 'main' && nowS() - rec.last < 60 && last.t + sec > nowS(), cols: cols.map((c) => ({ t: c.t, rows: c.rows.map(([p, h, v]) => [p, h, Math.min(1, v / top) ** 0.8]) })) }] : [];
  }
  // The volume the way he draws it in Part 4: a profile for every day of gold (6 PM to 5 PM in New York), with VAH, POC and VAL.
  const days = new Map(); let ends = 0; // finished days are worked out once
  function volumes() {
    const B = feed.m5, G = new Map(); for (const b of B) { const d = E.goldDay(b.t); if (!G.has(d)) G.set(d, []); G.get(d).push(b); }
    const L = [...G].slice(1), id = `${feed.source} ${B[0].t}`; if (ends !== id) { days.clear(); ends = id; } // the first day is cut off by the feed
    return L.map(([d, b], i) => { const last = i === L.length - 1, id = `${b.length} ${b[b.length - 1].h} ${b[b.length - 1].l}`; let v = days.get(d); if (!v || (last && v.id !== id)) { const p = window.GoldHeat.profile(b.map((x) => window.GoldHeat.futures(x, Math.floor(((x.t + E.nyOffset(x.t)) % 86400) / 3600))), 120); if (!p) return null; days.set(d, v = { id, d, t: b[0].t, last: b[b.length - 1].t, ...p }); } return v; }).filter(Boolean);
  }
  function under(k) {
    if (!X || !P[k].B) return; const S = show.heat && k !== 'm15' ? heat(P[k].sec) : [], V = show.vp ? volumes() : []; if (!V.length) return P[k].C.under(S);
    const n = V.length - 1, live = X.open && V[n].d === E.goldDay(nowS()), old = live ? n - 1 : n; // old: the last finished day, its lines run on to the right
    V.forEach((v, i) => { const to = i < n ? V[i + 1].t : live ? Math.max(v.last, v.t + 23 * 3600) : v.last + P[k].sec; S.push({ k: 'day', back: 1, t: v.t, t1: to, step: v.step, rows: v.rows, high: v.high, top: v.top, low: v.low, color: '#1f46d8', keep: i === old, names: i === old ? (live ? 'Yesterday ' : 'Last day ') : P[k].sec > 3600 ? '' : i === n ? 'Today ' : small() ? '' : ' ' }); });
    P[k].C.under(S);
  }
  function volumeText() {
    const V = show.vp ? volumes() : []; if (!V.length) return html('vp', ''); const n = V.length - 1, live = X.open && V[n].d === E.goldDay(nowS()), v = V[live ? n - 1 : n], c = X.c; if (!v) return html('vp', '');
    html('vp', `<b>${live ? "Yesterday's" : "The last day's"} value area is ${M(v.low)} to ${M(v.high)}</b>, with the most volume (POC) at ${M(v.top)}. ${!live ? '' : c > v.high ? 'Price is above it now.' : c < v.low ? 'Price is below it now.' : 'Price is inside it now.'}${live && (c > v.high || c < v.low) ? ` His lesson: do not ${c < v.low ? 'sell' : 'buy'} the break at once. If price comes back inside, the break was fake. If it stays outside, it can be a trend.` : ''}`);
  }
  function heatText() {
    const K = X.open && feed.source === 'main' ? feed.book : null, big1 = (L) => L.reduce((a, b) => (b.s > a.s ? b : a)), sz = (x) => Math.round(x).toLocaleString('en-US');
    html('hm', !show.heat ? '' : feed.source !== 'main' ? '<b>Heat map:</b> not recording, because the main feed is not answering.' : !X.open ? '<b>Heat map:</b> it records again when gold opens.' : K && K.bids.length && K.asks.length ? `<b>Biggest waiting orders within $20:</b> ${sz(big1(K.bids).s)} ounces to buy at ${M(big1(K.bids).p)}, ${sz(big1(K.asks).s)} ounces to sell at ${M(big1(K.asks).p)}. They can be taken away at any time.` : '<b>Heat map:</b> waiting for the first orders.');
    html('hm-at', rec.since ? `On this device it starts at ${at(rec.since)}.` : '');
  }
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-show]'); if (!b) return; const n = b.dataset.show; show[n] = !show[n]; document.querySelectorAll(`[data-show="${n}"]`).forEach((x) => x.setAttribute('aria-pressed', show[n])); if (R) { under('main'); under('m15'); under('m5'); volumeText(); heatText(); } });
  const barAt = (B, t, sec) => B.find((b) => b.t + sec > t) || B[B.length - 1];
  function steps(B, sec) { // one line through the tops and bottoms, so higher or lower is easy to see
    const W = F.swings(B, sec, 2), Z = []; for (const w of W.sort((a, b) => a.t - b.t)) { const q = Z[Z.length - 1]; if (q && q.s === w.s) { if ((w.p - q.p) * w.s > 0) Z[Z.length - 1] = w; } else Z.push(w); }
    return Z.slice(1).map((w, i) => ({ k: 'seg', t0: Z[i].t, p0: Z[i].p, t1: w.t, p1: w.p, color: BLUE, w: 2 }));
  }
  const trade = (z) => [['Entry', z.entry, INK], z.end ? ['Out', z.exit, z.r > 0 ? UP : DN] : ['Stop now', z.last, DN]].map(([n, p, color]) => ({ k: 'line', p, t: n === 'Stop now' ? z.stops[z.stops.length - 1][0] : z.bar, color, w: 2, right: 1, text: `${n} ${M(p)}` }));
  const trail = (z, t1) => z.stops.flatMap(([t, p], i) => { const e = z.stops[i + 1]; return [{ k: 'seg', t0: i ? t : z.bar, p0: p, t1: e ? e[0] : t1, p1: p, color: DN, w: 2 }, ...(e ? [{ k: 'seg', t0: e[0], p0: p, t1: e[0], p1: e[1], color: DN, w: 2 }] : [])]; }); // every move of the stop
  const area = (z, t1) => [{ k: 'zone', back: 1, lo: Math.min(z.entry, z.stop), hi: Math.max(z.entry, z.stop), t: z.bar, t1: z.stops[1] ? z.stops[1][0] : t1, color: '#e0454a' }, ...(z.end && z.r > 0 ? [{ k: 'zone', back: 1, lo: Math.min(z.entry, z.exit), hi: Math.max(z.entry, z.exit), t: z.bar, t1, color: '#1f9d69' }] : []), ...trail(z, t1)];
  const arrow = (z, B, sec) => { const b = barAt(B, z.bar, sec); return { k: 'mark', t: z.bar, p: z.side > 0 ? b.l : b.h, up: z.side > 0, big: 1, clip: 1, color: z.side > 0 ? UP : DN, text: `${z.side > 0 ? 'BUY' : 'SELL'}${z.r == null ? '' : z.r > 0 ? ', won' : ', lost'}` }; };

  function put(k, fit) {
    const p = P[k], B = barsOf(k), sec = p.sec, end = B[B.length - 1].t, fut = []; for (let i = 1; i <= (small() ? 14 : k === 'm5' ? 24 : 16); i++) fut.push(end + i * sec);
    const v = p.C.chart.timeScale().getVisibleLogicalRange(), add = p.end && end > p.end ? Math.round((end - p.end) / sec) : 0; p.C.data(B, fut, sec); averages(k, B); p.end = end; p.B = B; const t1 = fut[fut.length - 1], S = []; let L = null;
    if (k === 'd1' || k === 'h4' || k === 'h1') { const T = X.T[k], v = T(Infinity), b = v > 0 ? T.lo : T.hi; S.push(...steps(B, sec)); if (sec === RS) S.push(...plan15()); else if (v && b != null) S.push({ k: 'line', p: b, color: GREY, w: 2, dash: [6, 4], right: 1, text: `Turns ${v > 0 ? 'down below' : 'up above'} ${M(b)}` }); }
    else if (k === 'm15') S.push(...plan15(), here(B), ...(X.o ? [...trail(X.o, t1), ...trade(X.o)] : []));
    else if (k === 'main') { S.push(...shape(sec, end)); for (const z of calls) S.push(...area(z, z.end || t1), arrow(z, B, sec)); if (X.o) { S.push(...trade(X.o)); L = [Math.min(X.o.entry, X.o.last, X.c), Math.max(X.o.entry, X.o.last, X.c)]; } }
    else { const M5 = five(B, t1); S.push(...M5.S); L = M5.L; fixed = S; lim = L; volume(B); }
    if (k === 'm5' || k === 'main' || k === 'm15') for (const e of big) if (e.t >= B[0].t && e.t <= t1) S.push({ k: 'vline', t: e.t, text: small() ? 'Big news' : e.name });
    if (k === 'm5') flow(true); else p.C.shapes(S, L); const n = p.n[small() ? 1 : 0];
    if (fit || !v) { if (k === 'm5' && sel >= 0) { const i = B.findIndex((b) => b.t === calls[sel].bar); p.C.chart.timeScale().setVisibleLogicalRange({ from: i - n * 0.5, to: i + n * 0.5 }); } else p.C.zoom(n); }
    else { const j = add < 3 && !(k === 'm5' && sel >= 0) ? add : 0; p.C.chart.timeScale().setVisibleLogicalRange({ from: v.from + j, to: v.to + j }); }
  }
  function five(B, t1) { // everything on the 5 minute chart
    const old = sel >= 0 ? calls[sel] : null, z = old || X.o, last = z || calls[calls.length - 1], S = []; let L = null;
    if (last && !z) S.push(...area(last, last.end || t1), arrow(last, B, 300)); if (z) { // the story of one signal: the old high, the lower high, the candle, the three parts
      const buy = z.side > 0, W = B.filter((b) => b.t <= z.bar), find = (p, up) => W.filter((b) => (up ? b.h : b.l) === p).pop(), g = find(z.guard, !buy), x = find(z.turn, !buy);
      S.push(...area(z, z.end || t1), arrow(z, B, 300), ...trade(z)); if (g) S.push({ k: 'line', p: z.guard, t: g.t, color: INK, w: 2, dash: [7, 4], text: `Old ${buy ? 'low' : 'high'} ${M(z.guard)}` }); if (x) S.push({ k: 'mark', plain: 1, clip: 1, up: buy, t: x.t, p: buy ? x.l - X.avg * 1.6 : x.h + X.avg * 1.6, color: INK, text: buy ? 'Higher low' : 'Lower high' });
      F.parts(B.filter((b) => b.t + 300 <= nowS()), z).forEach((q) => { const b = barAt(B, q.t, 300); S.push({ k: 'mark', clip: 1, up: !buy, t: q.t, p: buy ? b.h : b.l, color: INK, text: `${q.n}%` }); });
      if (!old) S.push(here(B, buy)); const A = [z.entry, z.stop, z.last, z.end ? z.exit : X.c]; return { S, L: [Math.min(...A), Math.max(...A)] };
    }
    const { w, own, leg } = X, d = w.side, close = (p) => Math.abs(p - X.c) < X.c * 0.011; S.push(...plan15(), here(B, d <= 0));
    const all = (d ? [own.p, own.b, leg.p] : [w.low && w.low.p, w.high && w.high.p]).filter((p) => p && close(p)); if (all.length) L = [Math.min(...all) - 3 * X.avg, Math.max(...all) + 3 * X.avg];
    if (d && w.step === 'wait' && close(own.b)) { const t = B[B.length - 1].t, m = (own.p + 2 * own.b) / 3; S.push({ k: 'arrow', dash: [5, 5], w: 2, color: d > 0 ? UP : DN, pts: [[t, X.c], [t + 8 * 300, m], [t + 15 * 300, m + d * 5 * X.avg]] }); }
    return { S, L };
  }
  function volume(B) { const T = P.m5.C.candles.data(); vol.setData(B.map((b, i) => ({ time: T[i].time, value: b.v || 0, color: b.c >= b.o ? '#1f9d6999' : '#e0454a99' }))); }
  function flow(force) { // waiting orders move all the time, so they are drawn on their own, at most once a second
    if (!X || (!force && Date.now() - lastBook < 1000)) return; lastBook = Date.now(); const K = X.open && sel < 0 && feed.source === 'main' ? feed.book : null, S = fixed.slice(), B = feed.m5, b = B[B.length - 1], sz = (x) => Math.round(x).toLocaleString('en-US');
    P.m5.C.shapes(S, lim); const part = Math.max(60, nowS() - b.t) / 300, usual = B.slice(-49, -1).reduce((s, x) => s + x.v / 48, 0);
    let t = !X.open ? '<b>Live volume and waiting orders</b> come back when gold opens.' : feed.source !== 'main' ? '<b>Waiting orders</b> are not shown, because the main feed is not answering.' : `<b>Live volume:</b> ${sz(b.v)} ounces in this candle so far${usual && part <= 1 ? `, ${b.v / part > 1.4 * usual ? 'faster than usual' : b.v / part < 0.6 * usual ? 'slower than usual' : 'about usual'}` : ''}. `;
    if (K && K.bids.length) { const l = X.own, buy = X.side > 0, A = buy ? K.bids : K.asks, far = A[A.length - 1].p, a = l && Math.min(l.p, l.b) - 3, z = l && Math.max(l.p, l.b) + 3, sum = l ? A.filter((q) => q.p >= a && q.p <= z).reduce((s, q) => s + q.s, 0) : 0; t += (!l || X.o || (buy ? K.bids[0].p < a : K.asks[0].p > z) ? '' : (buy ? z < far : a > far) ? `The ${buy ? 'buy' : 'sell'} zone is too far to see its orders yet.` : `In the ${buy ? 'buy' : 'sell'} zone, ${sz(sum)} ounces wait to ${buy ? 'buy' : 'sell'}.`); }
    html('flow', t + ' The bars under the candles are volume.');
  }
  function nav() {
    $('prev').disabled = !calls.length || sel === 0; $('next').disabled = sel < 0 || sel === calls.length - 1; $('back').disabled = sel < 0; const z = calls[sel]; $('past').hidden = !z;
    if (z) $('past').textContent = `A past signal, not now: ${z.side > 0 ? 'Buy' : 'Sell'} on ${new Date(z.t * 1000).toLocaleString('en-US', { timeZone: tz, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}. ${z.r == null ? 'It is still running.' : `The stop ${z.stops.length > 1 ? 'had moved and ' : ''}closed it at ${M(z.exit)}, ${z.r > 0 ? 'won' : 'lost'} ${Math.abs(z.r).toFixed(1)} times the risk after costs.`}`;
  }
  function tally() { // the signals this page can see now, win or lose
    const L = calls.filter((z) => z.r != null), n = L.filter((z) => z.r > 0).length, sum = L.reduce((s, z) => s + z.r, 0); html('tally', !L.length ? '' : `<b>On this chart since ${new Date(L[0].t * 1000).toLocaleDateString('en-US', { timeZone: tz, month: 'short', day: 'numeric' })}:</b> ${L.length} finished signal${L.length > 1 ? 's' : ''}, ${n} won, ${L.length - n} lost. Together ${sum < 0 ? 'minus' : 'plus'} ${Math.abs(sum).toFixed(1)} times the risk of one trade, after costs. A few days prove nothing.`);
  }
  const all = (fit) => { for (const k in P) put(k, fit); nav(); tally(); under('main'); under('m15'); under('m5'); volumeText(); heatText(); };

  function onFeed(kind) {
    if (kind === 'error' && !feed.ok) { $('msg').hidden = false; $('msg').textContent = 'The live price did not load. It tries again every minute.'; return; }
    if (kind === 'book') { if (Date.now() - lastRec > 1000 && X && X.open) { lastRec = Date.now(); rec.add(feed.book, feed.far, nowS()); rec.last = nowS(); if (show.heat) { under('main'); under('m5'); } heatText(); } return flow(); } if (kind !== 'history' && kind !== 'tick') return head(); if (!feed.m5.length) return;
    const z = feed.m5[feed.m5.length - 1], first = !R, at0 = sel >= 0 && calls[sel] ? calls[sel].t : 0; work(); sel = at0 ? calls.findIndex((c) => c.t === at0) : -1; $('msg').hidden = true;
    const k = JSON.stringify([z.t, feed.m5[0].t, feed.source, calls.map((c) => [c.t, c.r, c.last]), X.side, X.own && [X.own.p, X.own.b], X.leg && X.leg.p, X.w.step, X.w.low, X.w.high]);
    if (first || k !== key || kind === 'history') { key = k; all(first); }
    else { for (const n in P) { const L = barsOf(n); P[n].C.tick(L[L.length - 1]); averages(n, L, true); } const T = P.m5.C.candles.data(), i = feed.m5.length - 1; if (T[i]) vol.update({ time: T[i].time, value: z.v || 0, color: z.c >= z.o ? '#1f9d6999' : '#e0454a99' }); flow(); }
    head();
  }
  $('tf').onclick = (e) => { const b = e.target.closest('button'); if (!b || !R) return; P.main.sec = +b.dataset.k; P.main.end = 0; for (const x of $('tf').children) x.setAttribute('aria-pressed', x === b); put('main', true); under('main'); story(); };
  $('st-on').onclick = () => { drawn = !drawn; $('st-on').setAttribute('aria-pressed', drawn); $('st-key').hidden = !drawn; if (R) put('main', false); };
  const move = (i) => { sel = i; put('m5', true); nav(); list(); };
  $('prev').onclick = () => move(sel < 0 ? calls.length - 1 : sel - 1); $('next').onclick = () => move(sel + 1); $('back').onclick = () => move(-1);
  // ---------- the news calendar: official release dates (news/schedule.json) and results (news/results.json) ----------
  const ABOUT = { jobs: 'New jobs and unemployment. Often the biggest move of the month.', cpi: 'Prices people pay. It drives what the Fed does.', ppi: 'Prices companies get.', jolts: 'How many jobs are open.', gdp: 'How fast the economy grows.', pce: 'The inflation number the Fed watches most.', retail: 'How much people spend in shops.', fed: 'The interest rate. It moves gold a lot.', press: 'The Fed chair explains and answers questions.', minutes: 'What the Fed talked about at its last meeting.', claims: 'New people asking for jobless pay. Usually a small move.', ism: 'Are factories growing? Above 50 is growth.', isms: 'Are services growing? Above 50 is growth.' };
  function calendar() { // from 3 days back to 2 weeks ahead
    if (!plan) return; const n = nowS(), L = plan.events.map((e) => ({ ...e, t: Date.parse(e.date) / 1000 })).filter((e) => e.t > n - 3 * DAY && e.t < n + 14 * DAY), next = L.find((e) => e.t > n), day = (t) => new Date(t * 1000).toLocaleDateString('en-US', { timeZone: tz, weekday: 'long', month: 'short', day: 'numeric' }), num = (rows) => rows.map(([a, b]) => `${a} <b>${b}</b>`).join('<br>');
    let last = '', out = ''; for (const e of L) {
      const d = day(e.t), M = results[e.key], prev = e.ref && new Date(Date.parse(e.ref + '-15') - 30 * DAY * 1000).toISOString().slice(0, 7), now = M && M[e.ref], was = M && M[prev]; if (d !== last) { out += `${last ? '</ul>' : ''}<h3>${d}</h3><ul>`; last = d; }
      out += `<li class="${e.t < n ? 'done' : ''}${e === next ? ' next' : ''}"><time>${clock(e.t)}</time><em class="${e.impact === 'High' ? 'hi' : ''}">${e.impact === 'High' ? 'Big' : 'Medium'}</em><div><a href="${plan.sources[e.key]}" rel="noopener">${e.name}</a><span>${ABOUT[e.key]}${e.impact === 'High' && e.t + AFTER > n ? ` No entry from ${clock(e.t - BEFORE)} to ${clock(e.t + AFTER)}.` : ''}</span></div><div class="nums">${was ? `<p><small>Last time</small>${num(was)}</p>` : ''}${now && e.t < n ? `<p><small>Result</small>${num(now)}</p>` : e.t < n && M ? '<p><small>Result</small>Not here yet</p>' : ''}</div></li>`;
    }
    html('cal', out ? out + '</ul>' : '<p>Nothing in the next 2 weeks.</p>');
    html('cal-at', `Dates checked against the official calendars on ${new Date(plan.checked + 'T12:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}. ${results.got ? `Results last read ${at(results.got)}.` : 'Results are not loaded yet.'}`);
  }
  const load = (f) => fetch(`news/${f}.json?t=${Math.floor(nowS() / 600)}`).then((q) => { if (!q.ok) throw new Error(f); return q.json(); });
  const read = () => Promise.allSettled([load('schedule'), load('results')]).then(([a, b]) => {
    if (b.status === 'fulfilled') results = { ...b.value.months, got: b.value.got }; if (a.status !== 'fulfilled') return head(); plan = a.value;
    const same = {}; for (const x of plan.events) if (x.impact === 'High') (same[Date.parse(x.date) / 1000] ||= []).push(x.name);
    big = Object.entries(same).map(([t, q]) => ({ t: +t, name: q.join(' and ') })).sort((x, y) => x.t - y.t); if (R) all(false); head(); calendar();
  }); read(); setInterval(read, 600000); setInterval(calendar, 60000);
  setInterval(head, 10000); head(); feed.start();
})();
