// The Prediction page: the candles we imagined (big-moves/predict/, written by scripts/predict.js) on the left, the real ones on the right,
// both with EMA 9, EMA 15 and MA 200, and under them the three trends that made the side and what happened.
(function () {
  const E = window.GoldEngine, Y = window.Mayank, C = window.GoldChecks, A = window.GoldAgain, { averages } = window.GoldMarks, $ = (id) => document.getElementById(id), esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const tz = window.GM_TZ; // zone.js
  const nowS = () => Date.now() / 1000, M = (x) => '$' + Math.round(x).toLocaleString('en-US'), at = (t, o) => new Date(t * 1000).toLocaleString('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit', ...o }), hr = (t) => at(t).replace(':00', '');
  const UP = '#0c7a3d', DN = '#c81e1e', INK = '#0b1b33', way = (x) => (x > 0 ? 'up' : 'down'), sized = (m, e) => (!m ? '' : m.d > 0 ? `<b>Big move likely</b>${e}: more than ${M(m.u)} from low to high.` : m.d < 0 ? `<b>Quiet hours likely</b>${e}: less than ${M(m.u)} from low to high.` : `<b>Size: no call.</b> Usual is ${M(m.u)} from low to high.`), ch = (x) => Math.round(x * 100) + '%', told = (T) => ['Week', 'Day', '4H'].map((n, i) => `${n} ${T[i] ? way(T[i]) : 'unclear'}`).join(', '), pc = (a, b) => (b ? Math.round(a / b * 100) + '%' : 'None yet'), and = (L) => (L.length > 1 ? L.slice(0, -1).join(', ') + ' and ' + L[L.length - 1] : L[0] || ''), cap = (s) => s && s[0].toUpperCase() + s.slice(1);
  const dayNo = (d) => Date.parse(d) / 864e5, iso = (n) => new Date(n * 864e5).toISOString().slice(0, 10), nice = (d, o) => new Date(d + 'T12:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric', ...o });
  const SEC = { h1: 3600, m15: 900, m5: 300 }, small = () => innerWidth < 760, up5 = (t) => Math.ceil(t / 300) * 300;
  const L = window.GoldChart($('left'), () => tz, true), R = window.GoldChart($('right'), () => tz, true), feed = window.GoldFeed(onFeed, 200);
  const cache = new Map(); let I = null, red = [], from = '', to = '', tf = 'm5', sel = 'day', F = [], past = [], lastBar = 0, today = null, run = 0, shown = '', saved = { upto: 0, L: [] }, big = [], G = null, live = null, drawn = 0; // drawn: how many candles the charts hold, 0 while they wait for the feed
  const get = async (f) => { const r = await fetch(`${f}?t=${Math.floor(Date.now() / 120000)}`); if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); };

  // the day that is open now, or null when gold is closed
  const openDay = () => { const t = nowS(); return E.isOpen(t) ? iso(E.goldDay(t)) : null; };
  const list = () => { const D = I.days.map((x) => x.d), o = openDay(); if (o && !D.includes(o)) D.push(o); else if (!o && today && !D.includes(today.date)) D.push(today.date); return D; };
  const blocks = (d) => { const n = dayNo(d), s = E.dayStart(n), c = E.sessions(n).close, B = []; for (let t = s; t < s + 86400; t += 14400) { const e = Math.min(t + 14400, c); if (e - t >= 7200) B.push([t, e]); } return B; };
  const candles = (f) => (f.m5 ? f.X || (f.X = f.m5.map(([i, o, h, l, c]) => ({ t: f.start + i * 300, o: f.p0 + o / 10, h: f.p0 + h / 10, l: f.p0 + l / 10, c: f.p0 + c / 10, v: 1 }))) : feed.m5.filter((b) => b.t >= f.start && b.t < f.close));

  async function load(d) {
    if (cache.has(d)) return cache.get(d); const done = I.days.some((x) => x.d === d);
    let f; try { f = await get(`predict/days/${d}.json`); } catch (e) { if (done) throw e; const n = dayNo(d); f = { date: d, start: E.dayStart(n), close: E.sessions(n).close, b: [] }; }
    if (f.done) cache.set(d, f); return f;
  }
  async function pick(a, b, o = {}) { // o.keep: stay on the same period and timeframe. o.sel: the period to open
    const D = list(); if (a > b) [a, b] = [b, a]; let P = D.filter((d) => d >= a && d <= b); if (!P.length) P = [D.filter((d) => d <= a).pop() || D[0]];
    if (P.length > 23) P = P.slice(-23); const one = P.length === 1, me = ++run, i = D.indexOf(P[0]), before = one ? D.slice(Math.max(0, i - 11), i) : [];
    let got, old; try {
      got = await Promise.all(P.map(load)); old = await Promise.all(before.map(load));
      await Promise.all([...new Set(got.flatMap((f) => f.b.map((x) => x.p && x.p.d)).filter(Boolean))].map(load)); // the similar days the candles come from
    } catch (e) { if (me === run) say('This day did not load. Check the connection and try again.'); return; } if (me !== run) return;
    F = got; past = old.filter((f) => f.m5); from = P[0]; to = P[P.length - 1]; shown = '';
    if (!o.keep) { tf = one ? 'm5' : P.length > 5 ? 'h1' : 'm15'; const B = F[0].b, T = blocks(P[0]).map((x) => x[0]); sel = !one ? 'day' : T.includes(o.sel) ? o.sel : B.length ? (F[0].done ? B[0] : B[B.length - 1]).t : 'day'; }
    $('d0').value = from; $('d1').value = to; $('d0').min = $('d1').min = D[0]; $('d0').max = $('d1').max = D[D.length - 1]; link(); render(!o.keep);
  }
  const link = () => { const D = list(), h = F.length > 1 ? `#${from}_${to}` : to === D[D.length - 1] && !F[0].done ? '' : `#${from}${sel === 'day' ? '' : '@' + (blocks(from).findIndex((x) => x[0] === sel) * 4)}`; history.replaceState(null, '', location.pathname + h); };
  const say = (t) => { $('msg').hidden = !t; $('msg').textContent = t; };

  // ---------- candles and readings ----------
  // Imagined candles: the end of the most similar earlier period, moved to our price and fitted into our box.
  function dream(b) {
    if (b.D !== undefined) return b.D; const f = b.p && cache.get(b.p.d), q = f && f.b.find((x) => x.t === b.p.t); if (!q) return (b.D = null);
    const t0 = up5(b.made), s0 = up5(q.made), g = (p) => b.c + (p - q.c) * b.p.x;
    return (b.D = candles(f).filter((x) => x.t >= s0 && x.t - s0 < b.e - t0).map((x) => ({ t: t0 + x.t - s0, o: g(x.o), h: g(x.h), l: g(x.l), c: g(x.c), v: 1, g: 1 })));
  }
  function bars(f) { // everything up to the end of this day: 5m candles, and the longer 1H history
    if (f.src === 'Hyperliquid' || !f.done) if (feed.ok && feed.m5.length && feed.m5[0].t < f.start - 5 * 86400) return { X: feed.m5.filter((b) => b.t < f.close), h1: feed.h1 };
    return { X: past.flatMap(candles).concat(candles(f)), h1: [] };
  }
  const hours = (Q, m5) => { const own = E.resample(m5, 3600); return own.length < 2 ? own : Q.h1.filter((b) => b.t < own[1].t).concat(Q.h1.length && Q.h1[0].t < own[1].t ? own.slice(1) : own); };
  const inTf = (Q, m5) => (tf === 'm5' ? m5 : tf === 'm15' ? E.resample(m5, 900) : hours(Q, m5));

  // ---------- the two charts ----------
  function paint(C, id, B, first, fut, S, lim) {
    const sec = SEC[tf], k = B.findIndex((b) => b.t >= first), V = B.slice(k), A = averages(B);
    C.data(V, fut, sec); C.lines(A.map(([, color, w, Y]) => ({ name: '', color, w, data: Y.slice(k).map((y, i) => ({ time: V[i].t, value: y })).filter((x) => x.value != null) }))); C.shapes(S, lim);
    $(id).innerHTML = A.map(([n, color, , Y]) => { const y = Y[Y.length - 1]; return `<span>${n}<b style="color:${color}">${y == null ? '' : y.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</b></span>`; }).join('');
    return V;
  }
  const opensOf = (f) => { const s = E.sessions(dayNo(f.date)); return [['Asia open', s.asia[0]], ['London open', s.london[0]], ['US open', s.usStocks]].filter((x) => x[1] < f.close); };
  // The open day: a prediction that has just been proved wrong is replaced here at once, the saved file follows within the hour
  function redo(f) { if (!f || f.done || !feed.ok) return; const X = feed.m5.filter((x) => x.t + 300 <= nowS()); for (const b of f.b) if (b.T && !b.n && !b.out) { const n = A.again(b, X, hours({ h1: feed.h1 }, X)); if (n) b.n = n; } }
  const changed = (b) => `Proved wrong at ${at(b.n.t)}`;
  function render(fit) {
    if (!F.length) return; F.forEach(redo); const D = list(), one = F.length === 1, last = to === D[D.length - 1], b = one && sel !== 'day' ? F[0].b.find((x) => x.t === sel) : null;
    for (const x of $('tf').children) x.setAttribute('aria-pressed', x.dataset.k === tf); for (const x of $('quick').children) x.setAttribute('aria-pressed', last && +x.dataset.n === F.length);
    $('prev').disabled = from === D[0]; $('next').disabled = last;
    $('chips').hidden = !one; if (one) $('chips').innerHTML = blocks(from).map(([t, e]) => { const x = F[0].b.find((q) => q.t === t), o = x && x.out; return `<button data-t="${t}" aria-pressed="${sel === t}"${x ? '' : ' disabled'}>${hr(t)} to ${hr(e)}<small>${o ? (!x.d ? 'No side' : o.hit ? 'Right side' : 'Wrong side') : x ? (nowS() < x.e ? (x.n ? `Changed at ${at(x.n.t)}` : 'Running now') : 'Being checked') : nowS() > t + 7200 ? 'Not saved in time' : 'Not made yet'}</small></button>`; }).join('') + `<button data-t="day" aria-pressed="${sel === 'day'}">Whole day<small>all periods</small></button>`;
    const pressed = $('chips').querySelector('[aria-pressed=true]'); if (fit && pressed) $('chips').scrollLeft = pressed.offsetLeft - $('chips').offsetLeft - 16;
    const v = [L, R].map((c) => c.chart.timeScale().getVisibleLogicalRange()); mute = true; const n = b ? period(F[0], b) : many();
    if (n) [L, R].forEach((c, i) => { if (fit || !drawn || !v[i]) c.zoom(n); else c.chart.timeScale().setVisibleLogicalRange(v[i]); }); drawn = n; setTimeout(() => { mute = false; }, 60);
    const key = JSON.stringify([from, to, sel, tf, F.map((f) => f.b.map((x) => [x.t, x.out, x.n && x.n.t])), live && live.n]); if (key !== shown) { shown = key; $('detail').innerHTML = b ? story(F[0], b) : one ? '' : rangeView(); $('whole').innerHTML = one ? dayView(F[0]) : ''; }
  }
  function period(f, b) { // one period of 4 hours, with the hours before it
    const Q = bars(f), m0 = up5(b.made), sec = SEC[tf], tiny = small(), back = { m5: tiny ? 14 : 26, m15: tiny ? 14 : 28, h1: tiny ? 16 : 40 }[tf], old = Q.X.filter((x) => x.t < m0), real = Q.X.filter((x) => x.t >= m0 && x.t < b.e), P = dream(b) || [];
    if (!old.length || (!f.done && !feed.ok)) { live = null; L.data([], [], 300); L.lines([]); L.shapes([], null); say(f.done ? 'This is the first saved period. There are no earlier candles to draw.' : 'Waiting for the live gold candles.'); return 0; } say('');
    const end = b.out ? b.e : Math.min(b.e, Math.floor(nowS() / 300) * 300), c1 = real.length ? real[real.length - 1].c : b.c; live = { V: real, c1, end, n: real.filter((x) => x.t + 300 <= nowS()).length, Q };
    const BL = inTf(Q, old.concat(P)).map((x) => (x.t + sec > m0 ? { ...x, g: 1 } : x)), BR = inTf(Q, old.concat(real)), i0 = Math.max(0, BR.findIndex((x) => x.t + sec > m0 || x === BR[BR.length - 1]) - back), first = BR[i0].t, stop = b.e + { m5: tiny ? 14 : 27, m15: tiny ? 6 : 10, h1: tiny ? 6 : 10 }[tf] * sec;
    const future = (B) => { const out = []; for (let t = B[B.length - 1].t + sec; t < stop; t += sec) out.push(t); return out; };
    const seen = BL.concat(BR).filter((x) => x.t >= first), lo = Math.min(b.c - b.w, ...(b.n && b.n.w ? [b.n.c - b.n.w] : []), ...seen.map((x) => x.l)), hi = Math.max(b.c + b.w, ...(b.n && b.n.w ? [b.n.c + b.n.w] : []), ...seen.map((x) => x.h)), lim = [lo - (hi - lo) * 0.06, hi + (hi - lo) * 0.06];
    const N = b.n && b.n.w ? b.n : null, now = N || b, zone = (z, t, t1) => ({ k: 'zone', back: 1, lo: z.c - z.w, hi: z.c + z.w, t, t1, color: '#f2c230' }), box = N ? [zone(b, b.made, N.t - 1), zone(N, N.t, b.e - 1)] : [zone(b, b.made, b.e - 1)], turn = b.n ? [{ k: 'vline', t: b.n.t, text: 'Proved wrong' }] : [], V = opensOf(f).filter((x) => tf !== 'h1' && x[1] > first && x[1] < b.e && Math.abs(x[1] - b.made) > 1800).map(([text, t]) => ({ k: 'vline', t, text }));
    const LV = (now.lv || []).filter((l) => Math.abs(l.p - now.c) <= now.w).map((l) => ({ k: 'line', p: l.p, t: N ? N.t : b.made, color: '#cf2a62', w: 2, dash: [5, 4], right: 1, text: `${M(l.p)} ${ch(l.x)}` }));
    const arrow = b.d ? [{ k: 'arrow', pts: [[b.made, b.c], [b.e - sec, b.to]], color: b.d > 0 ? UP : DN, w: 2 }] : [];
    paint(L, 'lgl', BL, first, future(BL), [...box, ...LV, ...arrow, ...V, ...turn, { k: 'vline', t: b.made, text: 'Imagined from here' }], lim);
    const W = paint(R, 'lgr', BR, first, future(BR), [...box, ...LV, ...(N && N.d ? [{ k: 'arrow', pts: [[N.t, N.c], [b.e - sec, N.to]], color: N.d > 0 ? UP : DN, w: 2 }] : []), ...V, ...turn, { k: 'vline', t: b.made, text: 'Prediction saved' }], lim);
    $('capL').textContent = !b.d ? 'The trends did not agree, so no side and no imagined candles.' : P.length ? 'Pale candles are imagined.' : 'No similar earlier period to draw candles from yet.'; $('capR').textContent = b.out ? 'What really happened.' : 'Live.';
    return W.length + future(BR).length + 1;
  }
  function many() { // a whole day, or many days: imagined candles joined together, against the real ones
    live = null; const raw = F.flatMap(candles), B = F.flatMap((f) => f.b), P = B.flatMap((b) => dream(b) || []); if (!raw.length) { say(feed.ok ? 'No candles for this day yet.' : 'Waiting for the live gold candles.'); return 0; } say('');
    const sec = SEC[tf], VL = tf === 'm5' ? P : E.resample(P, sec).map((x) => ({ ...x, g: 1 })), VR = tf === 'm5' ? raw : E.resample(raw, sec), T = [...new Set(VL.concat(VR).map((x) => x.t))].sort((a, b) => a - b), end = T[T.length - 1], all = VL.concat(VR), lim = [Math.min(...all.map((x) => x.l)), Math.max(...all.map((x) => x.h))];
    const S = F.length === 1 ? opensOf(F[0]).filter((x) => x[1] <= end).map(([text, t]) => ({ k: 'vline', t, text })) : [], Z = F.length > 5 ? [] : B.map((b) => ({ k: 'zone', back: 1, lo: b.c - b.w, hi: b.c + b.w, t: b.made, t1: b.e - 1, color: '#f2c230' })), pad = (V) => { const G = new Map(V.map((x) => [x.t, x])); return T.map((t) => G.get(t) || { t }); };
    L.data(pad(VL), [], sec); L.lines([]); L.shapes([...Z, ...S], lim); $('lgl').innerHTML = ''; R.data(pad(VR), [], sec); R.lines([]); R.shapes([...Z, ...S], lim); $('lgr').innerHTML = '';
    $('capL').textContent = 'Every period starts again from the price at that time.'; $('capR').textContent = F.length === 1 ? 'Open one period to see the lines.' : 'Open one day to see each period.'; return T.length + 1;
  }

  // ---------- the summary of one period ----------
  function story(f, b) {
    const head = `<h2>${nice(f.date)}, ${hr(b.t)} to ${hr(b.e)}: what I thought and what happened</h2>`; if (!live) return head + `<p class="say2">${f.done ? 'There are no earlier candles to compare with.' : 'The summary comes with the candles.'}</p>`;
    const { V, c1 } = live, o = b.out, mv = c1 - b.c, flat = Math.abs(mv) < 0.5, lo = M(b.c - b.w), hi = M(b.c + b.w);
    const said = b.d ? `I thought gold would go <b>${way(b.d)}</b> toward ${M(b.to)}.` : '<b>No clear side.</b> The three trends did not agree, so I stayed out.', did = !V.length ? 'It has just begun.' : `It ${o ? 'went' : 'has gone'} <b>${flat ? 'nowhere' : `${way(mv)} ${M(Math.abs(mv))}`}</b>${o ? `, from ${M(b.c)} to ${M(c1)}` : ' so far'}.`;
    const far = V.length ? Math.max(...V.map((x) => x.h)) - Math.min(...V.map((x) => x.l)) : 0, big = b.m ? `<p class="big">${sized(b.m, '')}${V.length ? ` It moved ${M(far)}${o ? '' : ' so far'}.` : ''}${o && b.m.d ? (o.m ? ' <b>Right.</b>' : ' <b>Wrong.</b>') : ''}</p>` : '';
    const verdict = `${big}<p class="big">${said} ${did} ${o && b.d ? (o.hit ? '<b>Right side.</b>' : `<b>Wrong side.</b>${o.hit === 0 && b.n && mv * b.d > 0 ? ' It came back later, but it stays wrong in the score.' : ''}`) : ''} ${o ? (o.box ? `It stayed between ${lo} and ${hi}, as expected.` : `It left the range I expected, ${lo} to ${hi}.`) : `I expect it to stay between ${lo} and ${hi}.`}</p>`;
    const n = b.n, N = n && n.w ? n : null, fresh = !n ? '' : `<h3>${changed(b)}: ${N ? 'a new prediction from there' : 'less than an hour was left'}</h3><p class="big">${b.d ? `Gold went ${way(-b.d)} to ${M(n.c)}, against my side.` : `Gold left the range and stood at ${M(n.c)}.`} ${!N ? `The next prediction starts at ${hr(b.e)}.` : `${N.d ? `All three trends now say <b>${way(N.d)}</b>, toward ${M(N.to)}.` : `<b>No side now:</b> ${b.d && N.T.every((x) => x === b.d) ? `the trends still say ${way(b.d)}, but that has just failed` : 'the three trends do not agree'}, so I wait.`} New range: <b>${M(N.c - N.w)}</b> to <b>${M(N.c + N.w)}</b>.${N.out ? ` ${N.out.box ? 'Price stayed in it.' : 'Price left it too.'}${N.d ? (N.out.hit ? ' <b>Right side.</b>' : ' <b>Wrong side.</b>') : ''}` : ''}`}</p>`;
    const rows = b.T ? `<div class="tb gap"><table class="blk"><thead><tr><th>What I look at, in order</th><th>It pointed</th><th>Result</th></tr></thead><tbody>${['Week trend', 'Day trend', '4H trend'].map((n, i) => `<tr><td><b>${n}</b></td><td data-h="It pointed">${b.T[i] ? cap(way(b.T[i])) : 'Unclear'}</td><td>${!o ? 'Running' : b.T[i] * mv > 0 ? 'Pointed right' : b.T[i] ? 'Pointed wrong' : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="say2">This one was saved before the result with the old method, so it stays as it was and is not counted below.</p>';
    const lv = ((N || b).lv || []).slice().sort((x, y) => y.p - x.p), lvs = lv.length ? `<h3 class="gap">Price levels: the chance to reach each one before ${hr(b.e)}</h3><div class="tb"><table class="blk"><thead><tr><th>Level</th><th>Chance</th><th>Result</th></tr></thead><tbody>${lv.map((l) => { const got = l.hit != null ? l.hit : V.some((x) => x.t >= (N ? N.t : 0) && (l.s > 0 ? x.h >= l.p : x.l <= l.p)); return `<tr><td><b>${M(l.p)}</b><small>${esc(l.n)}, ${l.s > 0 ? 'above' : 'below'}</small></td><td data-h="Chance"><b>${ch(l.x)}</b></td><td>${got ? 'Reached' : o ? 'Not reached' : 'Not yet'}</td></tr>`; }).join('')}</tbody></table></div>` : '';
    return head + verdict + fresh + lvs + rows + (V.length > 5 ? `<div class="g2">${cause(f, b)}</div>` : '');
  }
  function cause(f, b) { // the biggest one-way move of the period and what stood next to it
    const { V } = live; let lo = V[0], hi = V[0], best = { s: 0 }; for (const x of V) { if (x.h - lo.l > best.s) best = { s: x.h - lo.l, d: 1, a: lo, z: x, p: lo.l, q: x.h }; if (hi.h - x.l > best.s) best = { s: hi.h - x.l, d: -1, a: hi, z: x, p: hi.h, q: x.l }; if (x.l < lo.l) lo = x; if (x.h > hi.h) hi = x; }
    const t0 = best.a.t, t1 = best.z.t, news = red.filter((x) => x.t >= b.made - 300 && x.t < b.e && x.t <= t1 && x.t > t0 - 1800), left = (x) => { const i = V.findIndex((y) => y.t >= x.t); return (best.q - (i < 0 ? best.q : V[i].o)) * best.d; }, near = news.filter((x) => left(x) > 0.5 * best.s), late = news.filter((x) => !near.includes(x)), op = opensOf(f).find((x) => t0 >= x[1] - 600 && t0 <= x[1] + 2700), v = b.out && b.out.v;
    const names = (A) => and([...new Set(A.map((x) => esc(x.n)))].slice(0, 3)), reason = [near.length ? `${names(near)} came out at ${at(near[0].t)}. Most of the move came after it, so that is the likely reason.` : late.length ? `${names(late)} came out at ${at(late[0].t)}, but most of the move was already over.` : 'No US news on our calendar stood next to it.', op ? `It began near the ${op[0]}.` : '', v ? (v >= 1.25 ? `Trading was ${Math.round((v - 1) * 100)}% busier than usual for these hours.` : v <= 0.8 ? `Trading was ${Math.round((1 - v) * 100)}% quieter than usual.` : 'Trading was about as busy as usual.') : ''].filter(Boolean).join(' ');
    return `<div><h3>The biggest move</h3><p><b>${cap(way(best.d))} ${M(best.s)}</b>, from ${M(best.p)} at ${at(t0)} to ${M(best.q)} at ${at(t1)}. ${reason}</p></div>`;
  }

  // ---------- the whole day ----------
  function dayView(f) {
    const raw = candles(f), n = nowS(), rows = blocks(f.date).map(([t, e]) => {
      const b = f.b.find((x) => x.t === t), when = `<td class="nw"><button data-t="${t}"${b ? '' : ' disabled'}>${hr(t)} to ${hr(e)}</button></td>`;
      if (!b) return `<tr>${when}<td colspan="4" class="fl">${n < t ? `Not made yet. It is written soon after ${hr(t)}.` : n < e && n < t + 7200 ? 'Being written now. It comes within the hour.' : 'No prediction was saved in time. It is worked out after the close and marked so.'}</td></tr>`;
      const o = b.out, p = o ? o.c : raw.length ? raw[raw.length - 1].c : b.c, mv = p - b.c;
      return `<tr>${when}<td data-h="I thought">${b.d ? `${cap(way(b.d))} toward ${M(b.to)}` : 'No clear side'}<small>${b.live ? (b.T && b.made - b.t > 600 ? `saved ${Math.round((b.made - b.t) / 60)} minutes late, not counted` : 'saved before the result') : 'worked out later'}${b.T ? '' : ', old method'}</small></td><td data-h="Size">${!b.m ? '' : b.m.d ? (b.m.d > 0 ? 'Big' : 'Quiet') : 'No call'}${o && b.m && b.m.d ? `<small>${o.m ? 'right' : 'wrong'}</small>` : ''}</td><td data-h="The market">${o || n < e ? `${cap(way(mv))} ${M(Math.abs(mv))}` : 'Being checked'}<small>${o ? `closed at ${M(p)}` : `now ${M(p)}`}</small></td><td><b>${o ? (!b.d ? 'Stayed out' : o.hit ? 'Right side' : 'Wrong side') : b.n ? 'Changed' : 'Running'}</b>${b.n ? `<small>proved wrong at ${at(b.n.t)}</small>` : ''}${o ? `<small>${o.box ? 'stayed in the range' : 'left the range'}</small>` : ''}</td></tr>`;
    }).join('');
    return `<h2>The whole day</h2><div class="tb"><table class="blk"><thead><tr><th>Time</th><th>I thought</th><th>Size</th><th>The market</th><th>Result</th></tr></thead><tbody>${rows}</tbody></table></div>${why(f)}`;
  }
  function why(f) {
    const w = f.why; if (!w) return `<p class="say2 mt">Was it a normal day or was there a reason? That is worked out after the close, at ${at(f.close)}.</p>`;
    const x = w.range / w.usual, size = x > 1.5 ? '<b>A big day.</b>' : x < 0.6 ? '<b>A quiet day.</b>' : '<b>A normal day.</b>', fast = Math.abs(w.m) / w.um;
    const cause = w.news ? `Reason on the calendar: <b>${esc(w.news.join(', '))}</b> at ${at(w.nt)}.` : `No US news on our calendar stood next to it${w.open ? `. It came around the ${esc(w.open)} open, when gold often moves` : ', so I have no reason for it'}.`;
    return `<p class="say2 mt">${size} Gold covered ${M(w.range)} from low to high. The usual day is ${M(w.usual)}. The fastest 30 minutes began at ${at(w.t)}: ${way(w.m)} ${M(Math.abs(w.m))}${fast > 1.4 ? ', much faster than usual' : ''}. ${cause}${(I.notes[f.date] || []).map((s) => ` ${esc(s.x)}${s.u ? ` <a href="${esc(s.u)}" rel="noopener">${esc(s.s)}</a>.` : ''}`).join('')}</p>`;
  }
  function rangeView() {
    const J = F.flatMap((f) => f.b).filter((b) => b.out), S = J.filter((b) => b.d), h = S.filter((b) => b.out.hit).length, x = J.filter((b) => b.out.box).length;
    return `<h2>Day by day</h2><p class="big">I took a side ${S.length} of ${J.length} times and was right ${h} times (${pc(h, S.length)}). Price stayed in the expected range ${x} of ${J.length} times (${pc(x, J.length)}).</p><div class="tb"><table><thead><tr><th>Day</th><th>Right side</th><th>In the range</th><th>Gold</th><th>Fastest move</th></tr></thead><tbody>${F.slice().reverse().map((f) => {
      const K = f.b.filter((b) => b.out), S = K.filter((b) => b.d), V = candles(f), c = V.length ? V[V.length - 1].c - V[0].o : 0, w = f.why;
      return `<tr><td class="nw"><button data-day="${f.date}">${nice(f.date)}</button></td><td>${S.length ? `${S.filter((b) => b.out.hit).length} of ${S.length}` : 'No side'}</td><td>${K.filter((b) => b.out.box).length} of ${K.length}</td><td class="nw">${cap(way(c))} ${M(Math.abs(c))}${w && w.range > 1.5 * w.usual ? '<small>big day</small>' : ''}</td><td>${w ? `${cap(way(w.m))} ${M(Math.abs(w.m))} at ${at(w.t)}<small>${w.news ? esc(w.news.join(', ')) : w.open ? `${esc(w.open)} open` : 'no known reason'}</small>` : 'Not closed yet'}</td></tr>`;
    }).join('')}</tbody></table></div>`;
  }

  // ---------- the record: all days, two groups that are never mixed ----------
  function record() {
    const D = I.days, S = (k) => D.reduce((a, x) => a + (x[k] || 0), 0), row = (name, note, n, m, h, b, z, zh) => `<tr><td><b>${name}</b><small>${note}</small></td><td>${n.toLocaleString('en-US')}</td><td>${m.toLocaleString('en-US')}</td><td><b>${pc(h, m)}</b></td><td><b>${pc(b, n)}</b></td><td><b>${pc(zh, z)}</b><small>${z.toLocaleString('en-US')} calls</small></td></tr>`;
    const pair = ([a, h, n]) => (n ? `<b>${Math.round(h / n * 100)}%</b><small>${h.toLocaleString('en-US')} of ${n.toLocaleString('en-US')}, said ${Math.round(a / n * 100)}%</small>` : 'None yet'), lv = I.levels ? `<h2 class="gap">Price levels: said against happened</h2><div class="tb"><table><thead><tr><th>Chance I gave</th><th>Reached, saved before the result</th><th>Reached, worked out later</th></tr></thead><tbody>${I.levels[1].map((q, i) => `<tr><td><b>${i * 20} to ${i * 20 + 20}%</b></td><td>${pair(I.levels[0][i])}</td><td>${pair(q)}</td></tr>`).join('')}</tbody></table></div><p class="say2 mt">The chance depends on how far the level is and on big or quiet. In my test, price did not turn at a level more often than at any other price. So a level shows how likely price is to get there, not where it will turn.</p>` : '';
    // The last two rows are fixed results of research/day15_direction_test.js on spot gold
    $('record').innerHTML = `${tests()}<h2 class="gap">The trend alone, the range and the size</h2><div class="tb"><table><thead><tr><th></th><th>Periods</th><th>Took a side</th><th>Right side</th><th>Stayed in the range</th><th>Big or quiet</th></tr></thead><tbody>
      ${row('Saved before the result', 'the only fair test, counting from Dec 25, 2026', S('ln'), S('lm'), S('lh'), S('lb'), S('lz'), S('lzh'))}
      ${row('Worked out later', 'the last year. A coin gets 48% here', S('n') - S('ln'), S('m') - S('lm'), S('hit') - S('lh'), S('box') - S('lb'), S('z') - S('lz'), S('zh') - S('lzh'))}
      <tr><td><b>2023 to 2026</b><small>fixed test</small></td><td>5,915</td><td>2,517</td><td><b>52%</b></td><td></td><td></td></tr>
      <tr><td><b>2019 to 2022</b><small>fixed test on years not used to pick the rule</small></td><td>5,725</td><td>2,373</td><td><b>51%</b></td><td></td><td></td></tr></tbody></table></div>
      <p class="say2 mt"><b>A side that was proved wrong on the way counts as wrong, even when price came back.</b> The two fixed tests look only at the end of the 4 hours, where a coin gets 50%. After a miss a new range is made: ${S('nn') ? `price stayed in it ${S('nb')} of ${S('nn')} times (${pc(S('nb'), S('nn'))})` : 'none yet'}. <b>The side is close to a coin toss.</b> I tested his other checks too: the pullback, zones, stops taken, 15m close past the EMAs, the EMAs alone, the dollar and MA 200. None pointed the right way clearly more often. <b>Two parts are useful:</b> the range, built to hold 8 times out of 10, and big or quiet, where a coin also gets 50%. Neither one says up or down.</p>${lv}`;
  }

  // ---------- the 8 checks, worked out here at every 15 minute close ----------
  function eight() { // G: the checks at the last 15 minute close, and every call so far
    const n = nowS(), X = feed.ok ? feed.m5.filter((b) => b.t + 300 <= n) : []; if (!X.length) return (G = null); const t = Math.floor(Math.min(n, X[X.length - 1].t + 300) / 900) * 900, key = [t, saved.upto, saved.L.length, today && today.b.length, big.length, feed.at && X.length].join(); if (G && G.key === key) return G;
    const F = { m5: X, m15: E.resample(X, 900), h1: hours({ h1: feed.h1 }, X) }, L = saved.L.map((z) => ({ ...z })), range = (s) => { const b = today && (today.b.find((x) => s >= x.t && s < x.e) || today.b.find((x) => s === x.e)); return b ? { w: b.w, call: b.m ? b.m.d : 0 } : null; }; for (const z of L) if (z.hit == null) C.judge(z, X, F.h1);
    if (t > saved.upto && saved.upto) L.push(...C.replay(F, saved.upto, t, { news: big, range, past: L })); const lost = L.filter((z) => z.hit === 0 && E.goldDay(z.end - 1) === E.goldDay(t - 1)).length;
    const now = C.eight(Y.cut(F, t), t, { news: big.find((x) => x > t), lost, range }); return (G = { key, t, L, now });
  }
  function checks() {
    const g = eight(), r = g && g.now; if (!r) { $('eight').innerHTML = ''; return; } const R = r.R, s = r.dir, ok = r.ok, sell = s < 0, next = big.find((x) => x > g.t), z = r.trade, W8 = 'Waits for the checks before it.', side = sell ? 'selling' : 'buying', sw = R && R.sweeps && R.sweeps[R.sweeps.length - 1];
    const T = [
      ['A good day to trade', `${r.news ? `Big US news at ${at(next)}, less than an hour away.` : 'No big US news in the next hour.'} ${r.lost ? `Our calls hit ${r.lost} stop${r.lost > 1 ? 's' : ''} today.` : 'None of our calls hit a stop today.'}`],
      ['Week, Day and 4H agree', `${told(r.T)}.`],
      ['Pullback of 50% or more', !s ? W8 : !R ? 'No clear last move yet.' : R.broken ? 'Price took back the whole last move.' : `Price took back ${Math.round(R.leg.deep * 100)}% of the last move, ${M(R.leg.a.p)} to ${M(R.leg.b.p)}.${!ok[2] && R.leg.deep >= Y.HIS.over ? ' That is too deep.' : ''}`],
      [`Old ${s ? side : 'buying or selling'} zone there`, ok[3] == null ? W8 : ok[3] ? `Zone ${M(R.hit.lo)} to ${M(R.hit.hi)}.` : `The pullback did not end in a ${side} zone.`],
      ['Trap', ok[4] == null ? W8 : ok[4] ? `Price went ${sell ? 'above' : 'below'} ${M(sw.p)} and closed back at ${at(sw.t + 900)}.` : `Price has not gone past a ${sell ? 'high' : 'low'} and come back.`],
      ['15m close past EMA 9 and 15', ok[5] == null ? W8 : ok[5] ? `Closed ${sell ? 'below' : 'above'} both at ${at(R.trade.t)}.` : R.why.close ? 'That close is more than an hour old.' : `No close ${sell ? 'below' : 'above'} both yet.`],
      ['A place for the stop', ok[6] == null ? W8 : ok[6] ? `${M(z.stop)}, behind the ${R.hit ? 'zone' : 'pullback'}.` : 'Price is already past it.'],
      ['Room for twice the risk', ok[7] == null ? (z ? 'Waits for the expected range.' : W8) : `Target ${M(z.target)}. Chance to reach it within a day: ${ch(z.x)}.${ok[7] ? '' : ' Under 10% is a no.'}`],
    ];
    $('eight').innerHTML = `<h2>The 8 checks${E.isOpen(nowS()) ? '' : ' when gold closed'}</h2><ol>${T.map(([h, x], i) => `<li class="${ok[i] ? 'y' : ok[i] === false ? 'n' : ''}"><i>${ok[i] ? 'Yes' : ok[i] === false ? 'No' : 'Wait'}</i><div><b>${i + 1}. ${h}</b><span>${x}</span></div></li>`).join('')}</ol><p class="say2 mt">Checked at ${at(g.t, { weekday: 'short' })}, and again at every 15 minute close.</p>`;
  }
  function tests() { // the calls saved since the start, and the fixed result of research/day18_eight_checks.js
    const D = saved.L.filter((z) => z.hit != null && z.end > z.made), w = D.filter((z) => z.hit === 1).length, sum = D.reduce((a, z) => a + z.won, 0), row = (n, note, a, b, c) => `<tr><td><b>${n}</b><small>${note}</small></td><td>${a}</td><td>${b}</td><td>${c}</td></tr>`, R = (x) => `${x < 0 ? 'Lost' : 'Won'} ${Math.abs(x).toFixed(1)} times the risk`;
    return `<h2>When all 8 were yes</h2><div class="tb"><table><thead><tr><th></th><th>Trades</th><th>Reached the target</th><th>After costs</th></tr></thead><tbody>${row('Saved before the result', 'the only fair test, from Dec 27, 2026', D.length, D.length ? `<b>${pc(w, D.length)}</b><small>${w} of ${D.length}</small>` : 'None yet', D.length ? R(sum) : 'None yet')}${row('Test on 2023 to 2026', '15 minute candles of a gold token', 109, '<b>35%</b><small>38 of 109</small>', R(8.9))}</tbody></table></div>
      <p class="say2 mt"><b>This is not proven to make money.</b> The years were 1.3, -1.1, 9.0 and -0.3 times the risk of one trade, so one year made all of it. A call is closed at once when Week, Day and 4H stop agreeing, then the 8 checks start again. Without that early close it won 5.4 times the risk. Closing at a 15m close past the EMAs lost 15. Turning straight to the other side after a wrong call lost another 25. All 8 were yes about twice a month. Big news was checked only from July 2025, where our calendar starts.</p>`;
  }

  function head() {
    redo(today);
    const n = nowS(), o = E.isOpen(n), b = today && today.b.find((x) => n >= x.made && n < x.e), c = feed.ok ? feed.m5[feed.m5.length - 1].c : null, ok = o && feed.ok && feed.fresh();
    $('live').className = 'live' + (ok ? ' on' : ''); $('live').lastElementChild.textContent = !o ? 'Market closed' : ok ? 'Live' : 'Connecting';
    const H = feed.ok ? E.hours(feed.m5.filter((x) => x.t + 300 <= n), feed.h1, n).filter((x) => x.t + 3600 <= n) : [], q = H.length ? Y.three(H, n) : null, d = q ? q.dir : b ? b.d : 0, at4 = o ? blocks(iso(E.goldDay(n))).find((x) => n >= x[0] && n < x[1]) : null, sz = b && b.m ? b.m : at4 && c && H.length ? (({ call, usual }) => ({ d: call, u: usual }))(window.GoldSize.size(H, at4[0], c) || { call: 0, usual: 0 }) : null, moved = b && b.T && q && q.dir !== b.d;
    checks(); const cur = b && b.n && b.n.w ? b.n : b, last = G && G.L.filter((x) => x.hit != null && E.goldDay(x.end - 1) === E.goldDay(n)).pop(), r = G && G.now, z = G && G.L.find((x) => x.hit == null), yes = r ? r.ok.filter((x) => x).length : 0, miss = r ? r.ok.findIndex((x) => x !== true) : -1, WAIT = ['a calmer time', 'the trends to agree', 'the pullback', 'price at an old zone', 'the trap', 'the 15m close', 'a place for the stop', 'a nearer target'];
    $('h').textContent = !o ? 'Gold is closed' : !r ? 'Running the 8 checks' : z ? `${z.side > 0 ? 'Buy' : 'Sell'} since ${at(z.t)}` : 'No trade now';
    $('s').innerHTML = !o ? 'Pick any day to see what I thought and what gold did.' : `${z ? `All 8 checks were yes. Entry <b>${M(z.entry)}</b>, stop <b>${M(z.stop)}</b>, target <b>${M(z.target)}</b>. ` : r ? `${yes} of 8 checks are yes. Waiting for ${miss < 0 ? 'the next pullback, this one had its trade' : WAIT[miss]}. ` : ''}${sz && sz.u ? `${sized(sz, at4 ? ` until ${hr(at4[1])}` : '')} ` : ''}${!z && last ? ` Our ${last.side > 0 ? 'buy' : 'sell'} call ended at ${at(last.end)}: ${['the stop was hit', 'it reached the target', 'the trends stopped agreeing'][last.hit]}. Reading the market again.` : ''}${b && b.n ? ` <b>The 4-hour prediction was proved wrong at ${at(b.n.t)}.</b>` : ''}${b && !(b.n && !b.n.w) ? ` ${b.n ? 'New range until' : 'Until'} ${hr(b.e)}${b.n ? ':' : ', price should stay between'} <b>${M(cur.c - cur.w)}</b> ${b.n ? 'to' : 'and'} <b>${M(cur.c + cur.w)}</b>.` : ''}${c ? ` It is ${M(c)} now.` : ''}${q ? `<span class="sm" style="display:block">Trend only: ${d ? `${way(d)}. Alone, that is close to a coin toss.` : 'no clear side.'}${moved ? ' It changed after the last saved prediction.' : ''}</span>` : ''}`;
  }
  function onFeed(kind) { if (!I) return; head(); if (!feed.ok || !F.length || F[F.length - 1].done) return; const z = feed.m5[feed.m5.length - 1]; if (kind === 'history' || z.t !== lastBar) { lastBar = z.t; render(false); } else if (kind === 'tick' && tf === 'm5') R.tick(z); }
  async function fresh() { // new predictions and results, without a page reload
    try {
      const [i, notes, st, wk, tr] = await Promise.all([get('predict/index.json'), get('predict/notes.json').catch(() => ({})), get('news/stats.json').catch(() => ({})), get('news/week.json').catch(() => ({})), get('predict/trades.json').catch(() => null)]); if (tr) saved = tr; big = C.bigNews(st, wk); i.notes = notes; const first = !I, grew = I && i.days.length !== I.days.length, end = I && to === list().pop(); I = i;
      const NAMES = { PCE: 'PCE inflation', CPI: 'CPI inflation', NFP: 'The jobs report', FOMC: 'The Fed decision' }; red = (st.recent || []).map((x) => ({ t: x[0], n: NAMES[x[1]] || x[1] })).concat((wk.events || []).filter((x) => x.impact === 'High').map((x) => ({ t: Date.parse(x.date) / 1000, n: x.title })));
      const o = openDay(); today = o ? await load(o) : null; record(); head();
      if (first) { const h = location.hash.match(/^#(\d{4}-\d\d-\d\d)(?:_(\d{4}-\d\d-\d\d))?(?:@(\d+))?$/), D = list(), d = D[D.length - 1]; if (h) await pick(h[1], h[2] || h[1], { sel: h[3] ? E.dayStart(dayNo(h[1])) + h[3] * 3600 : 0 }); else if (today && !today.b.length && D.length > 1) await pick(D[D.length - 2], D[D.length - 2]); else await pick(d, d); }
      else if (grew && end && from === to) { const D = list(); await pick(D[D.length - 1], D[D.length - 1]); } else if (F.length && !F[F.length - 1].done) { const was = F[0].b[F[0].b.length - 1], follow = F.length === 1 && was && sel === was.t; await pick(from, to, { keep: 1 }); const z = F[0].b[F[0].b.length - 1]; if (follow && z && z.t !== sel) { sel = z.t; render(true); } }
    } catch (e) { if (!I) { say('The saved predictions did not load. It tries again in 2 minutes.'); $('s').textContent = 'The saved predictions did not load. It tries again in 2 minutes.'; } }
  }

  // both charts move together
  let mute = false; const tie = (a, b) => a.chart.timeScale().subscribeVisibleLogicalRangeChange((r) => { if (mute || !r) return; const q = b.chart.timeScale().getVisibleLogicalRange(); if (q && Math.abs(q.from - r.from) + Math.abs(q.to - r.to) < 0.01) return; mute = true; b.chart.timeScale().setVisibleLogicalRange(r); requestAnimationFrame(() => { mute = false; }); }); tie(L, R); tie(R, L);
  const cross = (a, b) => a.chart.subscribeCrosshairMove((p) => { if (!p.sourceEvent) return; if (!p.time || !p.point) return b.chart.clearCrosshairPosition(); const y = a.candles.coordinateToPrice(p.point.y); if (y != null) b.chart.setCrosshairPosition(y, p.time, b.candles); }); cross(L, R); cross(R, L);
  const move = (k) => { const D = list(), n = F.length, i = D.indexOf(k < 0 ? from : to), a = k < 0 ? Math.max(0, i - n) : Math.min(D.length - n, i + 1); pick(D[a], D[Math.min(D.length - 1, a + n - 1)]); };
  const open = (t) => { sel = t === 'day' ? 'day' : +t; if (sel === 'day') tf = 'm15'; else if (tf !== 'm5') tf = 'm5'; link(); render(true); };
  $('prev').onclick = () => I && move(-1); $('next').onclick = () => I && move(1);
  $('d0').onchange = (e) => { if (I && e.target.value) pick(e.target.value, F.length > 1 && to >= e.target.value ? to : e.target.value); }; $('d1').onchange = (e) => { if (I && e.target.value) pick(from > e.target.value ? e.target.value : from, e.target.value); };
  $('quick').onclick = (e) => { const b = e.target.closest('button'); if (!b || !I) return; const D = list(); pick(D[Math.max(0, D.length - b.dataset.n)], D[D.length - 1]); };
  $('tf').onclick = (e) => { const b = e.target.closest('button'); if (b) { tf = b.dataset.k; render(true); } };
  $('chips').onclick = (e) => { const b = e.target.closest('button'); if (b) open(b.dataset.t); };
  $('whole').onclick = (e) => { const b = e.target.closest('[data-t]'); if (b) { open(b.dataset.t); $('chips').scrollIntoView({ behavior: 'smooth' }); } };
  $('detail').onclick = (e) => { const b = e.target.closest('[data-day]'); if (b) { pick(b.dataset.day, b.dataset.day); scrollTo({ top: 0, behavior: 'smooth' }); } };
  fresh(); setInterval(fresh, 120000); setInterval(() => I && head(), 10000); feed.start();
})();
