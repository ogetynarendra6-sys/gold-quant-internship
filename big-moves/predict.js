// The Prediction page: the candles we imagined (big-moves/predict/, written by scripts/predict.js) on the left, the real ones on the right,
// both with the four indicators, and under them what we thought, what happened and what was learned.
(function () {
  const E = window.GoldEngine, { FOUR, TFN, averages, look } = window.GoldMarks, $ = (id) => document.getElementById(id), esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let tz; try { tz = localStorage.getItem('gm_tz'); new Intl.DateTimeFormat('en', { timeZone: tz || undefined }); } catch (e) { tz = null; } tz = tz || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const nowS = () => Date.now() / 1000, M = (x) => '$' + Math.round(x).toLocaleString('en-US'), at = (t, o) => new Date(t * 1000).toLocaleString('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit', ...o }), hr = (t) => at(t).replace(':00', '');
  const UP = '#0c7a3d', DN = '#c81e1e', INK = '#0b1b33', way = (x) => (x > 0 ? 'up' : 'down'), pc = (a, b) => (b ? Math.round(a / b * 100) + '%' : 'None yet'), and = (L) => (L.length > 1 ? L.slice(0, -1).join(', ') + ' and ' + L[L.length - 1] : L[0] || ''), cap = (s) => s && s[0].toUpperCase() + s.slice(1), low = (s) => (/^(Asia|London|US)/.test(s) ? s : s[0].toLowerCase() + s.slice(1));
  const dayNo = (d) => Date.parse(d) / 864e5, iso = (n) => new Date(n * 864e5).toISOString().slice(0, 10), nice = (d, o) => new Date(d + 'T12:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric', ...o });
  const SEC = { h1: 3600, m15: 900, m5: 300 }, small = () => innerWidth < 760, up5 = (t) => Math.ceil(t / 300) * 300;
  const L = window.GoldChart($('left'), () => tz, true), R = window.GoldChart($('right'), () => tz, true), feed = window.GoldFeed(onFeed), on = new Set(Object.keys(FOUR));
  const cache = new Map(), reads = new Map(); let I = null, red = [], from = '', to = '', tf = 'm5', sel = 'day', F = [], past = [], lastBar = 0, today = null, run = 0, shown = '', live = null, drawn = 0; // drawn: how many candles the charts hold, 0 while they wait for the feed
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
    F = got; past = old.filter((f) => f.m5); from = P[0]; to = P[P.length - 1]; reads.clear(); shown = '';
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
  function read(Q, t) { // the four indicators as they stood at time t, from closed candles only
    if (reads.has(t)) return reads.get(t); const X = Q.X.filter((b) => b.t + 300 <= t), H = hours(Q, X).filter((b) => b.t + 3600 <= t); let r = null;
    if (X.length > 600 && H.length > 60) try { r = E.analyze(X.slice(-1101), H.slice(-299)); } catch (e) { r = null; } reads.set(t, r); return r;
  }
  const inTf = (Q, m5) => (tf === 'm5' ? m5 : tf === 'm15' ? E.resample(m5, 900) : hours(Q, m5));

  // ---------- the two charts ----------
  function paint(C, id, B, first, fut, S, lim) {
    const sec = SEC[tf], k = B.findIndex((b) => b.t >= first), V = B.slice(k), A = averages(B);
    C.data(V, fut, sec); C.lines(A.map(([, color, w, Y]) => ({ name: '', color, w, data: Y.slice(k).map((y, i) => ({ time: V[i].t, value: y })).filter((x) => x.value != null) }))); C.shapes(S, lim);
    $(id).innerHTML = A.map(([n, color, , Y]) => { const y = Y[Y.length - 1]; return `<span>${n}<b style="color:${color}">${y == null ? '' : y.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</b></span>`; }).join('');
    return V;
  }
  function marks(r, c, t0) { // the same marks as on the live map, without its arrows
    if (!r) return []; const X = look(r, c, tf), S = [], tiny = small(), C = (k) => FOUR[k][1], nm = (l) => (tiny ? '' : l.name.replace(/^./, (x) => x.toUpperCase()) + ' ');
    if (on.has('sr')) X.sr.forEach((z, i) => z && S.push({ k: 'zone', back: 1, right: 1, line: 1, lo: z.lo, hi: z.hi, t: z.t, color: i ? UP : DN, text: `${tiny ? (i ? 'S' : 'R') : i ? 'Support' : 'Resistance'} ${M(z.mid)}` }));
    if (on.has('liq')) for (const x of X.liq) if (x) S.push({ k: 'line', p: x.p, t: x.t, color: C('liq'), w: 3, dash: [3, 5], right: 1, text: `${tiny ? '' : x.side > 0 ? 'Stops above ' : 'Stops below '}${M(x.p)}` });
    if (on.has('lev')) for (const l of X.lev) if (l) S.push({ k: 'line', p: l.p, color: C('lev'), w: 2, right: 1, text: `${nm(l)}${M(l.p)}` });
    if (on.has('pa')) for (const p of X.swings) if (p.t >= t0) S.push({ k: 'mark', t: p.t, p: p.p, up: p.up, plain: 1, color: C('pa'), text: tiny ? '' : p.text });
    return S;
  }
  const opensOf = (f) => { const s = E.sessions(dayNo(f.date)); return [['Asia open', s.asia[0]], ['London open', s.london[0]], ['US open', s.usStocks]].filter((x) => x[1] < f.close); };
  function render(fit) {
    if (!F.length) return; const D = list(), one = F.length === 1, last = to === D[D.length - 1], b = one && sel !== 'day' ? F[0].b.find((x) => x.t === sel) : null;
    for (const x of $('tf').children) x.setAttribute('aria-pressed', x.dataset.k === tf); for (const x of $('quick').children) x.setAttribute('aria-pressed', last && +x.dataset.n === F.length);
    $('prev').disabled = from === D[0]; $('next').disabled = last;
    if (!$('pick').children.length) $('pick').innerHTML = Object.entries(FOUR).map(([k, [n, c]]) => `<button data-k="${k}" style="--c:${c}"><i></i>${esc(n)}</button>`).join('');
    for (const x of $('pick').children) x.setAttribute('aria-pressed', on.has(x.dataset.k)); $('pick').hidden = !b;
    $('chips').hidden = !one; if (one) $('chips').innerHTML = blocks(from).map(([t, e]) => { const x = F[0].b.find((q) => q.t === t), o = x && x.out; return `<button data-t="${t}" aria-pressed="${sel === t}"${x ? '' : ' disabled'}>${hr(t)} to ${hr(e)}<small>${o ? (o.hit ? 'Right side' : 'Wrong side') : x ? (nowS() < x.e ? 'Running now' : 'Being checked') : nowS() > t + 7200 ? 'Not saved in time' : 'Not made yet'}</small></button>`; }).join('') + `<button data-t="day" aria-pressed="${sel === 'day'}">Whole day<small>all periods</small></button>`;
    const pressed = $('chips').querySelector('[aria-pressed=true]'); if (fit && pressed) $('chips').scrollLeft = pressed.offsetLeft - $('chips').offsetLeft - 16;
    const v = [L, R].map((c) => c.chart.timeScale().getVisibleLogicalRange()); mute = true; const n = b ? period(F[0], b) : many();
    if (n) [L, R].forEach((c, i) => { if (fit || !drawn || !v[i]) c.zoom(n); else c.chart.timeScale().setVisibleLogicalRange(v[i]); }); drawn = n; setTimeout(() => { mute = false; }, 60);
    const key = JSON.stringify([from, to, sel, tf, F.map((f) => f.b.map((x) => [x.t, x.out])), live && live.n]); if (key !== shown) { shown = key; $('detail').innerHTML = b ? story(F[0], b) : one ? '' : rangeView(); $('whole').innerHTML = one ? dayView(F[0]) : ''; }
  }
  function period(f, b) { // one period of 4 hours, with the hours before it
    const Q = bars(f), m0 = up5(b.made), sec = SEC[tf], tiny = small(), back = { m5: tiny ? 14 : 26, m15: tiny ? 14 : 28, h1: tiny ? 16 : 40 }[tf], old = Q.X.filter((x) => x.t < m0), real = Q.X.filter((x) => x.t >= m0 && x.t < b.e), P = dream(b) || [];
    if (!old.length || (!f.done && !feed.ok)) { live = null; L.data([], [], 300); L.lines([]); L.shapes([], null); say(f.done ? 'This is the first saved period. There are no earlier candles to draw.' : 'Waiting for the live gold candles.'); return 0; } say('');
    const end = b.out ? b.e : Math.min(b.e, Math.floor(nowS() / 300) * 300), r0 = read(Q, b.made), r1 = real.length ? read(Q, end) : null, c1 = real.length ? real[real.length - 1].c : b.c; live = { r0, r1, V: real, c1, end, n: real.filter((x) => x.t + 300 <= nowS()).length, Q };
    const BL = inTf(Q, old.concat(P)).map((x) => (x.t + sec > m0 ? { ...x, g: 1 } : x)), BR = inTf(Q, old.concat(real)), i0 = Math.max(0, BR.findIndex((x) => x.t + sec > m0 || x === BR[BR.length - 1]) - back), first = BR[i0].t, stop = b.e + { m5: tiny ? 14 : 27, m15: tiny ? 6 : 10, h1: tiny ? 6 : 10 }[tf] * sec;
    const future = (B) => { const out = []; for (let t = B[B.length - 1].t + sec; t < stop; t += sec) out.push(t); return out; };
    const seen = BL.concat(BR).filter((x) => x.t >= first), lo = Math.min(b.c - b.w, ...seen.map((x) => x.l)), hi = Math.max(b.c + b.w, ...seen.map((x) => x.h)), lim = [lo - (hi - lo) * 0.06, hi + (hi - lo) * 0.06];
    const box = { k: 'zone', back: 1, lo: b.c - b.w, hi: b.c + b.w, t: b.made, t1: b.e - 1, color: '#f2c230' }, V = opensOf(f).filter((x) => tf !== 'h1' && x[1] > first && x[1] < b.e && Math.abs(x[1] - b.made) > 1800).map(([text, t]) => ({ k: 'vline', t, text }));
    paint(L, 'lgl', BL, first, future(BL), [box, ...marks(r0, b.c, first), ...V, { k: 'vline', t: b.made, text: 'Imagined from here' }], lim);
    const W = paint(R, 'lgr', BR, first, future(BR), [box, ...marks(r1 || r0, c1, first), ...V, { k: 'vline', t: b.made, text: 'Prediction saved' }], lim);
    $('capL').textContent = P.length ? 'Pale candles are imagined. Marks as they stood then.' : 'No similar earlier period to draw candles from yet.'; $('capR').textContent = b.out ? 'What really happened. Marks as they stood at the end.' : 'Live. Marks as they stand now.';
    return W.length + future(BR).length + 1;
  }
  function many() { // a whole day, or many days: imagined candles joined together, against the real ones
    live = null; const raw = F.flatMap(candles), B = F.flatMap((f) => f.b), P = B.flatMap((b) => dream(b) || []); if (!raw.length) { say(feed.ok ? 'No candles for this day yet.' : 'Waiting for the live gold candles.'); return 0; } say('');
    const sec = SEC[tf], VL = tf === 'm5' ? P : E.resample(P, sec).map((x) => ({ ...x, g: 1 })), VR = tf === 'm5' ? raw : E.resample(raw, sec), T = [...new Set(VL.concat(VR).map((x) => x.t))].sort((a, b) => a - b), end = T[T.length - 1], all = VL.concat(VR), lim = [Math.min(...all.map((x) => x.l)), Math.max(...all.map((x) => x.h))];
    const S = F.length === 1 ? opensOf(F[0]).filter((x) => x[1] <= end).map(([text, t]) => ({ k: 'vline', t, text })) : [], Z = F.length > 5 ? [] : B.map((b) => ({ k: 'zone', back: 1, lo: b.c - b.w, hi: b.c + b.w, t: b.made, t1: b.e - 1, color: '#f2c230' })), pad = (V) => { const G = new Map(V.map((x) => [x.t, x])); return T.map((t) => G.get(t) || { t }); };
    L.data(pad(VL), [], sec); L.lines([]); L.shapes([...Z, ...S], lim); $('lgl').innerHTML = ''; R.data(pad(VR), [], sec); R.lines([]); R.shapes([...Z, ...S], lim); $('lgr').innerHTML = '';
    $('capL').textContent = 'Every period starts again from the price at that time.'; $('capR').textContent = F.length === 1 ? 'Open one period to see the four indicators.' : 'Open one day to see the four indicators.'; return T.length + 1;
  }

  // ---------- the summary of one period ----------
  const GROUP = { pa: [0, 3, 6], sr: [1, 4, 7], liq: [2, 5, 8], lev: [9] }, WORD = { pa: 'price action', sr: 'support and resistance', liq: 'liquidity', lev: 'levels' };
  const vote = (b) => Object.fromEntries(Object.keys(GROUP).map((k) => { const s = GROUP[k].reduce((a, i) => a + I.start[i] * b.f[i], 0), full = GROUP[k].reduce((a, i) => a + I.start[i], 0); return [k, { s, d: Math.abs(s) < 0.1 * full ? 0 : Math.sign(s) }]; }));
  function hit(V, lo, hi, d) { // price meets a mark from below (d 1) or from above (d -1): did it turn there or go through?
    const i = V.findIndex((x) => (d > 0 ? x.h >= lo : x.l <= hi)); if (i < 0) return null; const j = V.findIndex((x, n) => n >= i && (d > 0 ? x.c > hi : x.c < lo)), A = V.slice(j < 0 ? i : j), end = V[V.length - 1].c;
    return { t: V[i].t, through: j < 0 ? null : V[j].t, far: j < 0 ? (d > 0 ? lo - Math.min(...A.map((x) => x.l)) : Math.max(...A.map((x) => x.h)) - hi) : d > 0 ? Math.max(...A.map((x) => x.h)) - hi : lo - Math.min(...A.map((x) => x.l)), back: j >= 0 && (d > 0 ? end < lo : end > hi) };
  }
  const swing = (d) => (d > 0 ? 'rising' : d < 0 ? 'falling' : 'mixed');
  function story(f, b) {
    const head = `<h2>${nice(f.date)}, ${hr(b.t)} to ${hr(b.e)}: what I thought and what happened</h2>`; if (!live) return head + `<p class="say2">${f.done ? 'There are no earlier candles to compare with.' : 'The summary comes with the candles.'}</p>`;
    const { r0, r1, V, c1 } = live, o = b.out, mv = c1 - b.c, G = vote(b), D = dream(b), turned = Math.abs(mv) < 0.5, run = !o;
    const verdict = `<p class="big">I thought gold would go <b>${way(b.d)}</b> toward ${M(b.to)}. ${!V.length ? 'It has just begun.' : `It ${run ? 'has gone' : 'went'} <b>${turned ? 'nowhere' : `${way(mv)} ${M(Math.abs(mv))}`}</b>${run ? ' so far' : `, from ${M(b.c)} to ${M(c1)}`}.`} ${o ? (o.hit ? '<b>Right side.</b>' : '<b>Wrong side.</b>') + (o.box ? ` It stayed between ${M(b.c - b.w)} and ${M(b.c + b.w)}, as expected.` : ` It also left the range I expected, ${M(b.c - b.w)} to ${M(b.c + b.w)}.`) : `I expect it to stay between ${M(b.c - b.w)} and ${M(b.c + b.w)}.`}</p>`;
    if (!r0) return head + verdict + '<p class="say2">There are not enough earlier candles saved to redraw the four indicators for this day.</p>' + learned(f, b, G);
    const X0 = look(r0, b.c, tf), X1 = r1 && look(r1, c1, tf), T = [], lv = (l) => `${low(l.name)} ${M(l.p)}`, ev = [];
    // price action
    const ks = ['h1', 'm15', 'm5'], s0 = ks.map((k) => r0.tf[k].pa.structure), s1 = r1 && ks.map((k) => r1.tf[k].pa.structure), diff = s1 ? ks.map((k, i) => (Math.sign(s0[i]) !== Math.sign(s1[i]) ? `${TFN[k]} went from ${swing(s0[i])} to ${swing(s1[i])}` : '')).filter(Boolean) : [], side = (d) => (d ? `It pointed <b>${way(d)}</b>.` : 'It pointed nowhere.');
    const res = (d) => (!o ? ['Running', ''] : !d ? ['No side', ''] : d * mv > 0 ? ['Pointed right', 'ok'] : ['Pointed wrong', 'no']);
    T.push(['pa', `Swings: 1H ${swing(s0[0])}, 15m ${swing(s0[1])}, 5m ${swing(s0[2])}. ${side(G.pa.d)}`, V.length ? (diff.length ? `${cap(and(diff))}.` : 'The swings did not change.') : 'Nothing yet.', res(G.pa.d), '']);
    // boxes and lines: what was drawn, and what price did there
    const tell = (name, lo, hi, d, held, broke) => { const h = V.length ? hit(V, lo, hi, d) : null; if (h) ev.push({ name, lo, hi, d, h }); return !h ? `${cap(name)} ${/^the stops/.test(name) ? 'were' : 'was'} not reached.` : h.through ? `${broke(h)}` : `${held(h)}`; };
    const row = (k, items, none) => { const L0 = items.filter(Boolean), n = ev.length; const said = L0.length ? L0.map((x) => x.say).join(' ') : none, got = L0.length ? (V.length ? L0.map((x) => tell(x.name, x.lo, x.hi, x.d, x.held, x.broke)).join(' ') : 'Nothing yet.') : V.length ? 'Nothing to test.' : ''; return [said, got, ev.slice(n)]; };
    const turn = (n) => (h) => `Price reached ${n} at ${at(h.t)}${h.far > 0.5 ? ` and turned back ${M(h.far)}` : ' and stayed near it'}.`, pass = (n) => (h) => `Price closed through ${n} at ${at(h.through)}${h.back ? ', then came back' : h.far > 0.5 ? ` and went ${M(h.far)} further` : ''}.`;
    const [zr, zs] = X0.sr, srRow = row('sr', [zs && { say: `Support ${M(zs.mid)}${zs.from} should hold.`, name: `support ${M(zs.mid)}`, lo: zs.lo, hi: zs.hi, d: -1 }, zr && { say: `Resistance ${M(zr.mid)}${zr.from} should stop it.`, name: `resistance ${M(zr.mid)}`, lo: zr.lo, hi: zr.hi, d: 1 }].map((x) => x && { ...x, held: turn(x.name), broke: pass(x.name) }), 'No box near the price.');
    const [la, lb] = X0.liq, took = (n) => (h) => `Stops ${n} were likely taken at ${at(h.t)}. ${h.back ? 'Then price came back.' : h.through && h.far > 0.5 ? `Price went ${M(h.far)} further.` : 'Price turned there.'}`;
    const lqRow = row('liq', [la && { say: `Stops likely above ${M(la.p)}.`, name: `the stops above ${M(la.p)}`, lo: la.p, hi: la.p, d: 1, held: took(`above ${M(la.p)}`), broke: took(`above ${M(la.p)}`) }, lb && { say: `Stops likely below ${M(lb.p)}.`, name: `the stops below ${M(lb.p)}`, lo: lb.p, hi: lb.p, d: -1, held: took(`below ${M(lb.p)}`), broke: took(`below ${M(lb.p)}`) }], 'No untouched high or low near the price.');
    const lvRow = row('lev', X0.lev.map((l, i) => l && { say: `${i ? 'Below' : 'Above'}: ${lv(l)}.`, name: lv(l), lo: l.p, hi: l.p, d: i ? -1 : 1, held: turn(lv(l)), broke: pass(lv(l)) }), 'No key level near the price.');
    const now = (k) => { if (!X1) return ''; const [a, c] = X1[k], w = run ? 'Now' : 'At the end', P = k === 'sr' ? [c && `support ${M(c.mid)}`, a && `resistance ${M(a.mid)}`] : k === 'liq' ? [a && `stops above ${M(a.p)}`, c && `stops below ${M(c.p)}`] : [a && lv(a), c && lv(c)]; const N = P.filter(Boolean); return N.length ? `<small>${w}: ${N.join(', ')}.</small>` : ''; };
    const did = (E0) => (!V.length ? ['Waiting', ''] : !E0.length ? ['Not reached', ''] : E0.every((x) => x.h.through) ? ['Broken', ''] : E0.some((x) => x.h.through) ? ['One held, one broken', ''] : ['Price turned there', '']);
    for (const [k, r] of [['sr', srRow], ['liq', lqRow], ['lev', lvRow]]) { const d = did(r[2]); if (k === 'liq' && r[2].length) d[0] = 'Taken'; T.push([k, `${r[0]} ${side(G[k].d)}`, r[1] + now(k), d, o && G[k].d ? (G[k].d * mv > 0 ? 'Pointed right' : 'Pointed wrong') : '']); }
    const table = `<div class="tb"><table class="four"><thead><tr><th></th><th>What I thought</th><th>${run ? 'What is happening' : 'What changed'}</th><th>Result</th></tr></thead><tbody>${T.map(([k, a, c, d, e]) => `<tr><td><b class="nm" style="--c:${FOUR[k][1]}">${esc(FOUR[k][0])}</b></td><td data-h="What I thought">${a}</td><td data-h="${run ? 'What is happening' : 'What changed'}">${c}</td><td><b>${d[0]}</b>${e ? `<small>${e}</small>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
    // why I thought it
    const pro = Object.keys(G).filter((k) => G[k].d === b.d).sort((x, y) => Math.abs(G[y].s) - Math.abs(G[x].s)), con = Object.keys(G).filter((k) => G[k].d === -b.d), why = `${pro.length ? `${cap(and(pro.map((k) => WORD[k])))} pointed ${way(b.d)}` : `The small readings together leaned ${way(b.d)}`}${con.length ? `, ${and(con.map((k) => WORD[k]))} pointed ${way(-b.d)}` : ''}. ${con.length ? `Together they leaned ${way(b.d)}.` : ''} ${D ? `For the shape of the candles I took the earlier period whose chart looked most like this one: ${nice(b.p.d)}, same hours.` : ''}`;
    return head + verdict + table + `<div class="g2"><div><h3>Why I thought that</h3><p>${why}</p></div>${V.length > 5 ? cause(f, b, ev) : ''}${learned(f, b, G)}</div>`;
  }
  function cause(f, b, ev) { // the biggest one-way move of the period: where it began, what stood next to it
    const { r0, V } = live, a = r0.tf.m15.atr; let lo = V[0], hi = V[0], best = { s: 0 }; for (const x of V) { if (x.h - lo.l > best.s) best = { s: x.h - lo.l, d: 1, a: lo, z: x, p: lo.l, q: x.h }; if (hi.h - x.l > best.s) best = { s: hi.h - x.l, d: -1, a: hi, z: x, p: hi.h, q: x.l }; if (x.l < lo.l) lo = x; if (x.h > hi.h) hi = x; }
    const t0 = best.a.t, t1 = best.z.t, news = red.filter((x) => x.t >= b.made - 300 && x.t < b.e && x.t <= t1 && x.t > t0 - 1800), left = (x) => { const i = V.findIndex((y) => y.t >= x.t); return (best.q - (i < 0 ? best.q : V[i].o)) * best.d; }, near = news.filter((x) => left(x) > 0.5 * best.s), late = news.filter((x) => !near.includes(x)), op = opensOf(f).find((x) => t0 >= x[1] - 600 && t0 <= x[1] + 2700), v = b.out && b.out.v;
    const from = ev.filter((x) => best.p >= x.lo - 0.3 * a && best.p <= x.hi + 0.3 * a && x.d === -best.d), over = ev.filter((x) => x.h.through && x.d === best.d && x.lo > Math.min(best.p, best.q) && x.hi < Math.max(best.p, best.q)), stop = ev.filter((x) => x.d === best.d && best.q >= x.lo - 0.3 * a && best.q <= x.hi + 0.3 * a);
    const reason = [near.length ? `${and([...new Set(near.map((x) => esc(x.n)))].slice(0, 3))} came out at ${at(near[0].t)}. Most of the move came after it, so that is the likely reason.` : late.length ? `${and([...new Set(late.map((x) => esc(x.n)))].slice(0, 3))} came out at ${at(late[0].t)}, but most of the move was already over.` : 'No US news on our calendar stood next to it.', op ? `It began near the ${op[0]}, when the big banks and funds of that region start.` : '', v ? (v >= 1.25 ? `Trading was ${Math.round((v - 1) * 100)}% busier than usual for these hours, so bigger players were probably in.` : v <= 0.8 ? `Trading was ${Math.round((1 - v) * 100)}% quieter than usual, so big players were probably not behind it.` : 'Trading was about as busy as usual.') : '', !near.length && !op && !(v >= 1.25) ? 'So I have no proven reason for this move.' : ''].filter(Boolean).join(' ');
    const nm = (E0) => and([...new Set(E0.map((x) => x.name))]), follow = from.length || over.length || stop.length ? [from.length ? `The move began at ${nm(from)}.` : 'The move did not begin at any price I was watching.', over.length ? `It went through ${nm(over)}.` : '', stop.length ? `It stopped at ${nm(stop)}.` : ''].filter(Boolean).join(' ') : 'None of the prices I was watching started or stopped the move.';
    return `<div><h3>Why the market moved</h3><p>The biggest move was <b>${way(best.d)} ${M(best.s)}</b>, from ${M(best.p)} at ${at(t0)} to ${M(best.q)} at ${at(t1)}. ${reason}</p></div><div><h3>What it paid attention to</h3><p>${follow} One period can be luck, so the count over many days is <a href="#works">below</a>.</p></div>`;
  }
  function learned(f, b, G) {
    const o = b.out, g = f.learn; if (!o) return `<div><h3>What I learn</h3><p>The answer comes when this period closes at ${at(b.e)}. The lesson is added after gold closes for the day.</p></div>`;
    const d = o.c - b.c, ok = Object.keys(G).filter((k) => G[k].d * d > 0), no = Object.keys(G).filter((k) => G[k].d * d < 0), sum = (w, k) => GROUP[k].reduce((a, i) => a + Math.abs(w[i]), 0) / w.reduce((a, x) => a + Math.abs(x), 0) * 100;
    let next = `The lesson is added after gold closes at ${at(f.close, { weekday: 'long' })}.`; if (g) { const C = Object.keys(GROUP).map((k) => [k, sum(g.w1, k) - sum(g.w0, k)]).sort((x, y) => y[1] - x[1]), wide = (g.k1 / g.k0 - 1) * 100, [u, z] = [C[0], C[3]]; next = `After the whole day, ${WORD[u[0]]} counts a little more (${sum(g.w0, u[0]).toFixed(1)}% to ${sum(g.w1, u[0]).toFixed(1)}%) and ${WORD[z[0]]} a little less (${sum(g.w0, z[0]).toFixed(1)}% to ${sum(g.w1, z[0]).toFixed(1)}%). The expected range gets ${Math.abs(wide) < 0.5 ? 'no change' : `${Math.abs(wide).toFixed(0)}% ${wide > 0 ? 'wider' : 'tighter'}`}. The steps are small on purpose, because one day is mostly luck.`; }
    return `<div><h3>What I learned</h3><p>${ok.length ? `${cap(and(ok.map((k) => WORD[k])))} had the right side.` : 'None of the four had the right side.'} ${no.length ? `${cap(and(no.map((k) => WORD[k])))} had the wrong side.` : ''} ${next}</p></div>`;
  }

  // ---------- the whole day ----------
  function dayView(f) {
    const raw = candles(f), n = nowS(), rows = blocks(f.date).map(([t, e]) => {
      const b = f.b.find((x) => x.t === t), when = `<td class="nw"><button data-t="${t}"${b ? '' : ' disabled'}>${hr(t)} to ${hr(e)}</button></td>`;
      if (!b) return `<tr>${when}<td colspan="3" class="fl">${n < t ? `Not made yet. It is written soon after ${hr(t)}.` : n < e && n < t + 7200 ? 'Being written now. It comes within the hour.' : 'No prediction was saved in time. It is worked out after the close and marked so.'}</td></tr>`;
      const o = b.out, p = o ? o.c : raw.length ? raw[raw.length - 1].c : b.c, mv = p - b.c;
      return `<tr>${when}<td data-h="I thought">${cap(way(b.d))} toward ${M(b.to)}<small>${b.live ? 'saved before the result' : 'worked out later'}</small></td><td data-h="The market">${o || n < e ? `${cap(way(mv))} ${M(Math.abs(mv))}` : 'Being checked'}<small>${o ? `closed at ${M(p)}` : `now ${M(p)}`}</small></td><td><b>${o ? (o.hit ? 'Right side' : 'Wrong side') : 'Running'}</b>${o ? `<small>${o.box ? 'stayed in the range' : 'left the range'}</small>` : ''}</td></tr>`;
    }).join('');
    return `<h2>The whole day</h2><div class="tb"><table class="blk"><thead><tr><th>Time</th><th>I thought</th><th>The market</th><th>Result</th></tr></thead><tbody>${rows}</tbody></table></div>${why(f)}`;
  }
  function why(f) {
    const w = f.why; if (!w) return `<p class="say2 mt">Was it a normal day or was there a reason? That is worked out after the close, at ${at(f.close)}.</p>`;
    const x = w.range / w.usual, size = x > 1.5 ? '<b>A big day.</b>' : x < 0.6 ? '<b>A quiet day.</b>' : '<b>A normal day.</b>', fast = Math.abs(w.m) / w.um;
    const cause = w.news ? `Reason on the calendar: <b>${esc(w.news.join(', '))}</b> at ${at(w.nt)}.` : `No US news on our calendar stood next to it${w.open ? `. It came around the ${esc(w.open)} open, when gold often moves` : ', so I have no reason for it'}.`;
    return `<p class="say2 mt">${size} Gold covered ${M(w.range)} from low to high. The usual day is ${M(w.usual)}. The fastest 30 minutes began at ${at(w.t)}: ${way(w.m)} ${M(Math.abs(w.m))}${fast > 1.4 ? ', much faster than usual' : ''}. ${cause}${(I.notes[f.date] || []).map((s) => ` ${esc(s.x)}${s.u ? ` <a href="${esc(s.u)}" rel="noopener">${esc(s.s)}</a>.` : ''}`).join('')}</p>`;
  }
  function rangeView() {
    const J = F.flatMap((f) => f.b).filter((b) => b.out), h = J.filter((b) => b.out.hit).length, x = J.filter((b) => b.out.box).length;
    return `<h2>Day by day</h2><p class="big">Right side ${h} of ${J.length} times (${pc(h, J.length)}). Price stayed in the expected range ${x} of ${J.length} times (${pc(x, J.length)}).</p><div class="tb"><table><thead><tr><th>Day</th><th>Right side</th><th>In the range</th><th>Gold</th><th>Fastest move</th></tr></thead><tbody>${F.slice().reverse().map((f) => {
      const K = f.b.filter((b) => b.out), V = candles(f), c = V.length ? V[V.length - 1].c - V[0].o : 0, w = f.why;
      return `<tr><td class="nw"><button data-day="${f.date}">${nice(f.date)}</button></td><td>${K.filter((b) => b.out.hit).length} of ${K.length}</td><td>${K.filter((b) => b.out.box).length} of ${K.length}</td><td class="nw">${cap(way(c))} ${M(Math.abs(c))}${w && w.range > 1.5 * w.usual ? '<small>big day</small>' : ''}</td><td>${w ? `${cap(way(w.m))} ${M(Math.abs(w.m))} at ${at(w.t)}<small>${w.news ? esc(w.news.join(', ')) : w.open ? `${esc(w.open)} open` : 'no known reason'}</small>` : 'Not closed yet'}</td></tr>`;
    }).join('')}</tbody></table></div>`;
  }

  // ---------- which of the four works ----------
  function works() {
    const Q = I.four; if (!Q) return; const cell = (k, g) => { const x = (Q[k] || {})[g]; return `<td>${x ? `<b>${pc(x[0], x[1])}</b><small>${x[0].toLocaleString('en-US')} of ${x[1].toLocaleString('en-US')}</small>` : ''}</td>`; };
    // The two right columns are fixed test results: 8,000 to 11,000 periods of 2011 to 2018, and entries at the marks in 2026 with a $6 stop and a $12 target, scaled to gold's speed.
    const OLD = { pa: 48, sr: 49, liq: 51, lev: 49 };
    $('works').innerHTML = `<h2>Which of the four works?</h2><p class="say2">How often each one pointed to the side gold went in the next 4 hours. A coin gets 50%. The first five columns are counted again after every close.</p>
      <div class="tb"><table class="wk"><thead><tr><th></th><th>Asia</th><th>London</th><th>US</th><th>All</th><th>Last 20 days</th><th>2011 to 2018</th></tr></thead><tbody>${Object.keys(GROUP).map((k) => `<tr><td><b class="nm" style="--c:${FOUR[k][1]}">${esc(FOUR[k][0])}</b></td>${['asia', 'london', 'us', 'all', 'last'].map((g) => cell(k, g)).join('')}<td><b>${OLD[k]}%</b><small>fixed test</small></td></tr>`).join('')}</tbody></table></div>
      <p class="say2 mt"><b>None of the four is good enough alone yet.</b> Levels in US hours lead this year, but in 2011 to 2018 they were right 48% of the time in the same hours, so it may be luck. I keep counting.</p>
      <p class="say2"><b>As a 5m entry:</b> with a $6 stop and a $12 target you must win more than 33 of 100, before costs. Entries at support, resistance, liquidity and level prices won 32 to 35 of 100 in 2026. Entries at random prices won 32 to 34. So there is no buy or sell signal from them here.</p>`;
  }

  // ---------- the record: all days, two groups that are never mixed ----------
  function record() {
    const D = I.days, S = (A, k) => A.reduce((a, x) => a + (x[k] || 0), 0), ln = S(D, 'ln'), num = S(D, 'n') - ln, oh = S(D, 'hit') - S(D, 'lh'), ob = S(D, 'box') - S(D, 'lb'), os = S(D, 's') - S(D, 'ls'), G = new Map();
    for (const x of D) { const k = x.d.slice(0, 7), g = G.get(k) || { k, n: 0, hit: 0, box: 0 }; g.n += x.n; g.hit += x.hit; g.box += x.box; G.set(k, g); } const Q = [...G.values()].filter((g) => g.n > 30), W = 900, H = 250, X = (i) => 46 + i * (W - 150) / Math.max(1, Q.length - 1), Y = (p) => 14 + (100 - p) * 2, P = (k) => Q.map((g, i) => [X(i), Y(g[k] / g.n * 100), Math.round(g[k] / g.n * 100), g]);
    const lineOf = (k, c, name) => { const p = P(k), e = p[p.length - 1]; return `<polyline fill="none" stroke="${c}" stroke-width="2.5" stroke-linejoin="round" points="${p.map((a) => a[0].toFixed(1) + ',' + a[1].toFixed(1)).join(' ')}"/>${p.map((a) => `<circle cx="${a[0].toFixed(1)}" cy="${a[1].toFixed(1)}" r="4" fill="${c}" stroke="#fff" stroke-width="2"><title>${a[3].k}: ${name} ${a[2]}% (${a[3][k]} of ${a[3].n})</title></circle>`).join('')}<text x="${e[0] + 12}" y="${e[1] + 4}" style="fill:${INK}">${name} ${e[2]}%</text>`; };
    $('record').innerHTML = `<h2>How often it is right</h2><div class="tb"><table><thead><tr><th></th><th>Predictions</th><th>Right side</th><th>Same model, no learning</th><th>Price stayed in the range</th></tr></thead><tbody>
      <tr><td><b>Saved before the result</b><small>the only fair test, counting from Dec 24, 2026</small></td><td>${ln}</td><td><b>${pc(S(D, 'lh'), ln)}</b></td><td>${pc(S(D, 'ls'), ln)}</td><td><b>${pc(S(D, 'lb'), ln)}</b></td></tr>
      <tr><td><b>Worked out later</b><small>past days, each using only the candles before it</small></td><td>${num.toLocaleString('en-US')}</td><td><b>${pc(oh, num)}</b></td><td>${pc(os, num)}</td><td><b>${pc(ob, num)}</b></td></tr></tbody></table></div>
      <p class="say2 mt"><b>The side is close to a coin toss.</b> Learning every day has not made it better so far. <b>The range is the useful part:</b> it is built to hold 8 times out of 10. So trust how far gold can go, not which way.</p>
      ${Q.length > 2 ? `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Side and range accuracy by month">${[0, 50, 100].map((p) => `<line x1="46" x2="${W - 104}" y1="${Y(p)}" y2="${Y(p)}" stroke="${p === 50 ? '#53617a' : '#dfe5ec'}"${p === 50 ? ' stroke-dasharray="4 4"' : ''}/><text x="36" y="${Y(p) + 4}" text-anchor="end">${p}%</text>`).join('')}<text x="50" y="${Y(50) + 18}">Coin toss</text>${lineOf('box', '#c98f00', 'Range')}${lineOf('hit', '#1553e0', 'Side')}${Q.map((g, i) => `<text x="${X(i)}" y="${H - 8}" text-anchor="middle">${new Date(g.k + '-15').toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })}</text>`).join('')}</svg>` : ''}`;
  }

  function head() {
    const n = nowS(), o = E.isOpen(n), b = today && today.b.find((x) => n >= x.made && n < x.e), c = feed.ok ? feed.m5[feed.m5.length - 1].c : null, ok = o && feed.ok && feed.fresh();
    $('live').className = 'live' + (ok ? ' on' : ''); $('live').lastElementChild.textContent = !o ? 'Market closed' : ok ? 'Live' : 'Connecting';
    $('h').textContent = !o ? 'Gold is closed' : b ? `I think gold goes ${way(b.d)} toward ${M(b.to)}` : 'Next prediction is on its way';
    $('s').innerHTML = !o ? 'Pick any day to see what I thought and what gold did.' : b ? `Until ${hr(b.e)}, price should stay between <b>${M(b.c - b.w)}</b> and <b>${M(b.c + b.w)}</b>.${c ? ` It is ${M(c)} now.` : ''} The side is a guess, close to a coin toss. The range holds about 8 times in 10.` : 'A new one is saved soon after every 4 hours begin. Pick any day to see how the last ones did.';
  }
  function onFeed(kind) { if (!I) return; head(); if (!feed.ok || !F.length || F[F.length - 1].done) return; const z = feed.m5[feed.m5.length - 1]; if (kind === 'history' || z.t !== lastBar) { lastBar = z.t; reads.clear(); render(false); } else if (kind === 'tick' && tf === 'm5') R.tick(z); }
  async function fresh() { // new predictions and results, without a page reload
    try {
      const [i, notes, st, wk] = await Promise.all([get('predict/index.json'), get('predict/notes.json').catch(() => ({})), get('news/stats.json').catch(() => ({})), get('news/week.json').catch(() => ({}))]); i.notes = notes; const first = !I, grew = I && i.days.length !== I.days.length, end = I && to === list().pop(); I = i;
      const NAMES = { PCE: 'PCE inflation', CPI: 'CPI inflation', NFP: 'The jobs report', FOMC: 'The Fed decision' }; red = (st.recent || []).map((x) => ({ t: x[0], n: NAMES[x[1]] || x[1] })).concat((wk.events || []).filter((x) => x.impact === 'High').map((x) => ({ t: Date.parse(x.date) / 1000, n: x.title })));
      const o = openDay(); today = o ? await load(o) : null; works(); record(); head();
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
  $('pick').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; const k = b.dataset.k; if (!on.delete(k)) on.add(k); render(false); };
  $('chips').onclick = (e) => { const b = e.target.closest('button'); if (b) open(b.dataset.t); };
  $('whole').onclick = (e) => { const b = e.target.closest('[data-t]'); if (b) { open(b.dataset.t); $('chips').scrollIntoView({ behavior: 'smooth' }); } };
  $('detail').onclick = (e) => { const b = e.target.closest('[data-day]'); if (b) { pick(b.dataset.day, b.dataset.day); scrollTo({ top: 0, behavior: 'smooth' }); } };
  fresh(); setInterval(fresh, 120000); setInterval(() => I && head(), 10000); feed.start();
})();
