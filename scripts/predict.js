// The Prediction page: our prediction for every 4 hours of the gold day, saved before the move, then judged, then learned from.
// Runs with the news refresh and writes big-moves/predict/. `node scripts/predict.js --seed old.json year.json` rebuilds the past days from candle files.
//   days/DATE.json  b: the predictions, m5: the finished day's candles, learn: what the day taught the model
//   model.json      what the model believes now. index.json: one line per day for the page
// One prediction: t start, e end, made when it was written, live 1 = written before the move and never edited after (only `out` is added),
//   live 0 = worked out later from the candles that were closed at that time. c price, d 1 up / -1 down, to where, w box half height,
//   p the past block whose chart looked most alike: d its day, t its start, x how much to stretch its candles. The page draws the predicted candles from it
//   s the side of the starting model that never learns, f the ten readings, z the prices each indicator was watching, out the result.
const fs = require('fs'), path = require('path'), E = require('../big-moves/engine.js');
const BIG = path.join(__dirname, '../big-moves'), DIR = path.join(BIG, 'predict'), H4 = 4 * 3600;
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }, r1 = (x) => +x.toFixed(1), r3 = (x) => +x.toFixed(3), r4 = (x) => +x.toFixed(4);
const KEYS = ['h1', 'm15', 'm5'].flatMap((k) => ['pa', 'sr', 'liq'].map((x) => `${k}.${x}`)).concat('lev'); // yesterday's and today's levels are the same on every timeframe
const START = [0.18, 0.09, 0.09, 0.14, 0.07, 0.07, 0.08, 0.04, 0.04, 0.2]; // the live map's own weights
// Learning speed. The pair was picked on 2011 to 2018 only and then checked on 2025 and 2026, so do not tune it on new days.
const STEP = 0.01, HOME = 0.01, REACH = 0.05, SAFETY = 0.03, MISS = 0.2; // the box should fail 2 times in 10
const LATE = 7200; // a prediction written later than this after the block began is not a prediction
const fresh = () => ({ w: START.slice(), k: 1.5, reach: {}, usual: null, last: 0, days: 0 });

const from = (X, t) => { let l = 0, h = X.length; while (l < h) { const m = (l + h) >> 1; if (X[m].t < t) l = m + 1; else h = m; } return l; }; // first bar at or after t
const closeOf = (day) => E.sessions(day).close, dateOf = (day) => new Date(day * 864e5).toISOString().slice(0, 10);
function blocks(day) { const s = E.dayStart(day), c = closeOf(day), L = []; if (E.isOpen(s + 60)) for (let h = 0; h < 24; h += 4) { const t = s + h * 3600, e = Math.min(t + H4, c); if (e - t >= 7200) L.push({ h, t, e }); } return L; }
// everything the model sees at time t: only candles that were closed by then
function look(X, H, t) {
  const i = from(X, t - 299), h = from(H, t - 3599); if (i < 1101 || h < 210 || (t - X[i - 1].t > 1200 && E.isOpen(t - 900))) return null; // a gap is fine only when gold was closed
  const R = E.analyze(X.slice(i - 1101, i), H.slice(Math.max(0, h - 299), h)), f = KEYS.map((k) => { const [a, b] = k.split('.'); return r3(b ? R.tf[a][b].dir : R.tf.h1.lev.dir); });
  return { R, f, c: X[i - 1].c, a: R.tf.h1.atr };
}
const dot = (f, w) => f.reduce((s, x, i) => s + x * w[i], 0), side = (x) => (x < 0 ? -1 : 1);
function predict(S, X, H, b, made, live) {
  const L = look(X, H, made); if (!L) return null;
  const { R, f, c, a } = L, d = side(dot(f, S.w)), w = S.k * (S.reach[b.h] || 2) * a, g = d > 0 ? R.up : R.down, q = R.tf.m15, lv = Object.fromEntries(R.K.list.filter((x) => x.k !== 'R').map((x) => [x.k, r1(x.p)]));
  const far = [g.p, g.next].map((p) => (p - c) * d).find((x) => x > 0.3 * w && x < 0.85 * w) || 0.5 * w; // the next level on that side, inside the box
  const zone = (z) => z && [r1(z.lo), r1(z.hi)];
  return { h: b.h, t: b.t, e: b.e, made, live, c: r1(c), d, to: r1(c + d * far), w: r1(w), s: side(dot(f, START)), f, z: { sup: zone(q.sr.sup), res: zone(q.sr.res), up: q.liq.up && r1(q.liq.up.p), dn: q.liq.dn && r1(q.liq.dn.p), ...lv } };
}
// The predicted candles: the block of an earlier day, same hour, that ended on our side and had the most similar readings. L: the finished day files before it.
function alike(b, L) {
  let best = null; const need = b.e - Math.ceil(b.made / 300) * 300;
  for (const F of L) for (const q of F.b) {
    if (q.h !== b.h || !q.f || !q.out) continue; const i0 = Math.ceil((q.made - F.start) / 300), n = need / 300, end = F.m5.filter((m) => m[0] >= i0 && m[0] < i0 + n); if (end.length < n - 2) continue;
    if ((F.p0 + end[end.length - 1][4] / 10 - q.c) * b.d <= 0.1 * q.w) continue; const far = q.f.reduce((a, v, i) => a + START[i] * (v - b.f[i]) ** 2, 0);
    if (!best || far < best.far) best = { far, d: F.date, t: q.t, x: r3(Math.min(b.w / q.w, 0.95 * b.w / Math.max(...end.map((m) => Math.max(F.p0 + m[2] / 10 - q.c, q.c - F.p0 - m[3] / 10))))) }; // stretched to our box, and never out of it
  }
  return best && { d: best.d, t: best.t, x: best.x };
}
// How busy the block was against the middle one of the same hours in the last two weeks, from traded volume.
function busy(b, X) {
  const vol = (t, e) => { let v = 0, n = 0; for (let i = from(X, t); i < X.length && X[i].t < e; i++) { v += X[i].v; n++; } return n > 6 ? v / n : null; }, me = vol(b.t, b.e), D = []; for (let k = 1; k <= 14; k++) { const v = vol(b.t - k * 86400, b.e - k * 86400); if (v) D.push(v); }
  D.sort((a, v) => a - v);
  return me && D.length > 4 ? +(me / D[D.length >> 1]).toFixed(2) : undefined;
}
function judge(b, X) {
  const V = X.slice(from(X, Math.ceil(b.made / 300) * 300), from(X, b.e)); if (!V.length || b.e - V[V.length - 1].t > 900) return;
  const c = V[V.length - 1].c, hi = Math.max(...V.map((x) => x.h)), lo = Math.min(...V.map((x) => x.l));
  b.out = { c: r1(c), hi: r1(hi), lo: r1(lo), hit: (c - b.c) * b.d > 0 ? 1 : 0, s: (c - b.c) * b.s > 0 ? 1 : 0, box: hi <= b.c + b.w && lo >= b.c - b.w ? 1 : 0, v: busy(b, X) };
}
// After the close: check every hour of the day, reward the readings that pointed the right way, count the wrong ones less.
function learn(S, day, X, H) {
  const s = E.dayStart(day), c = closeOf(day), P = [], old = { w: S.w.map(r4), k: r3(S.k) };
  for (let h = 0; h < 22; h++) {
    const t = s + h * 3600, e = Math.min(t + H4, c); if (e - t < 7200) continue; const i = from(X, t), j = from(X, e); if (j <= i || X[i].t - t > 900 || e - X[j - 1].t > 900) continue;
    const L = look(X, H, t); if (!L) continue; let far = 0; for (let n = i; n < j; n++) far = Math.max(far, X[n].h - L.c, L.c - X[n].l);
    P.push({ h, f: L.f, y: Math.max(-3, Math.min(3, (X[j - 1].c - L.c) / L.a)), z: far / L.a });
  }
  if (!P.length) return null;
  const right = KEYS.map((_, i) => P.reduce((a, p) => { const v = p.f[i] * p.y; return v ? [a[0] + (v > 0), a[1] + 1] : a; }, [0, 0]));
  let w = S.w.map((v, i) => { const n = v + STEP * P.reduce((a, p) => a + p.f[i] * p.y, 0) / P.length; return n + HOME * (START[i] - n); }); const all = w.reduce((a, v) => a + Math.abs(v), 0); S.w = w.map((v) => v / all);
  const B = P.filter((p) => p.h % 4 === 0), k0 = S.k, broke = B.map((p) => p.z > k0 * (S.reach[p.h] || 2)); let out = 0;
  B.forEach((p, n) => { const u = S.reach[p.h] || 2; S.reach[p.h] = u + REACH * (p.z - u); S.k *= Math.exp(SAFETY * (broke[n] - MISS)); out += broke[n]; });
  S.last = day; S.days++; return { hours: P.length, right, w0: old.w, w1: S.w.map(r4), k0: old.k, k1: r3(S.k), boxes: B.length, out };
}
// Was the day normal? Size against the usual day, and what stood next to its fastest 30 minutes.
function reason(S, day, X, news) {
  const V = X.slice(from(X, E.dayStart(day)), from(X, closeOf(day))), hi = Math.max(...V.map((b) => b.h)), lo = Math.min(...V.map((b) => b.l)); let top = { m: 0 };
  for (let i = 0; i + 5 < V.length; i++) { const m = V[i + 5].c - V[i].o; if (V[i + 5].t - V[i].t === 1500 && Math.abs(m) > Math.abs(top.m)) top = { t: V[i].t, m }; }
  const range = hi - lo, u = S.usual || { range, top: Math.abs(top.m) }, s = E.sessions(day), near = news.filter((x) => top.t + 1800 > x.t && top.t <= x.t + 1800 && x.t >= top.t - 1800);
  const open = [['Asia', s.asia[0]], ['Shanghai', s.shanghai], ['London', s.london[0]], ['US stock market', s.usStocks]].find(([, t]) => top.t + 900 >= t && top.t <= t + 1800);
  S.usual = { range: u.range + 0.05 * (range - u.range), top: u.top + 0.05 * (Math.abs(top.m) - u.top) };
  return { range: r1(range), usual: r1(u.range), t: top.t, m: r1(top.m), um: r1(u.top), ...(near.length ? { news: [...new Set(near.map((x) => x.name))].slice(0, 4), nt: near[0].t } : open ? { open: open[0] } : {}) };
}
function finish(S, day, X, H, file, news, src) {
  const got = new Map((file.b || []).map((b) => [b.t, b])), L = [];
  for (const x of blocks(day)) { const b = got.get(x.t) || predict(S, X, H, x, x.t, 0); if (b) { if (!b.out) judge(b, X); L.push(b); } }
  const why = reason(S, day, X, news), taught = learn(S, day, X, H), s = E.dayStart(day), V = X.slice(from(X, s), from(X, closeOf(day))), p0 = Math.round(V[0].o);
  // candles: [5-minute step from the day start, open, high, low, close], prices in tenths from p0
  return { date: dateOf(day), start: s, close: closeOf(day), src, done: 1, b: L, why, learn: taught, p0, m5: V.map((b) => [(b.t - s) / 300, ...[b.o, b.h, b.l, b.c].map((p) => Math.round((p - p0) * 10))]) };
}
function line(F) { // one row of index.json
  const J = F.b.filter((b) => b.out), n = (L, k) => L.reduce((a, b) => a + b.out[k], 0), live = J.filter((b) => b.live), V = F.m5;
  return { d: F.date, n: J.length, hit: n(J, 'hit'), s: n(J, 's'), box: n(J, 'box'), ...(live.length ? { ln: live.length, lh: n(live, 'hit'), ls: n(live, 's'), lb: n(live, 'box') } : {}), ch: V ? r1((V[V.length - 1][4] - V[0][1]) / 10) : 0, big: F.why.range > 1.5 * F.why.usual ? 1 : 0 };
}
const save = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o) + '\n'); }, dayFile = (d) => path.join(DIR, 'days', dateOf(d) + '.json');
// which of the four pointed the right way, by part of the day, over all finished days and the last 20
const PART = { 0: 'asia', 4: 'asia', 8: 'london', 12: 'us', 16: 'us', 20: 'us' }, FOUR = { pa: [0, 3, 6], sr: [1, 4, 7], liq: [2, 5, 8], lev: [9] };
const files = () => { const D = path.join(DIR, 'days'); return fs.existsSync(D) ? fs.readdirSync(D).sort().map((f) => read(path.join(D, f))).filter((F) => F && F.done) : []; };
function works() {
  const T = {}, A = files(), late = A.length - 20;
  A.forEach((F, n) => F.b.forEach((b) => { if (!b.out) return; for (const k in FOUR) { const v = FOUR[k].reduce((a, i) => a + START[i] * b.f[i], 0), m = b.out.c - b.c; if (!v || !m) continue; for (const g of [PART[b.h], 'all', ...(n >= late ? ['last'] : [])]) { const q = ((T[k] = T[k] || {})[g] = T[k][g] || [0, 0]); q[0] += v * m > 0; q[1]++; } } }));
  return T;
}
const saveIndex = (S, L) => { save(path.join(DIR, 'model.json'), { ...S, w: S.w.map(r4), k: r4(S.k), usual: S.usual && { range: r1(S.usual.range), top: r1(S.usual.top) }, reach: Object.fromEntries(Object.entries(S.reach).map(([k, v]) => [k, r4(v)])) }); fs.writeFileSync(path.join(DIR, 'index.json'), `{"keys":${JSON.stringify(KEYS)},"start":${JSON.stringify(START)},"w":${JSON.stringify(S.w.map(r4))},"k":${r3(S.k)},"learned":${S.days},"four":${JSON.stringify(works())},"days":[\n${L.map((x) => JSON.stringify(x)).join(',\n')}\n]}\n`); };
const NO_GOLD = ['2025-12-25', '2026-01-01', '2026-04-03']; // the past days come from an exchange that never closes, gold itself was closed
const NAMES = { PCE: 'PCE inflation', CPI: 'CPI inflation', NFP: 'Jobs report', FOMC: 'Fed decision', GDP: 'GDP' };

// One run: close and learn every finished day, then write the prediction for the block that has just begun.
function update(S, X, H, now, news, src, load, store, lib) {
  const past = (d) => (lib ? lib(d) : []);
  const days = [...new Set(X.map((b) => E.goldDay(b.t)))].filter((d) => d > S.last && !NO_GOLD.includes(dateOf(d)));
  for (const d of days) {
    const B = blocks(d); if (!B.length) continue; const F = load(d) || { b: [] };
    if (now >= closeOf(d) + 300) { if (!look(X, H, B[0].t)) continue; const Z = finish(S, d, X, H, F, news, src), L = past(d); for (const b of Z.b) if (!b.p) b.p = alike(b, L); store(d, Z, true); continue; }
    let touched = false; for (const b of F.b) if (!b.out && now >= b.e + 300) { judge(b, X); touched = touched || !!b.out; }
    const b = B.find((x) => now >= x.t && now < x.t + LATE && x.e - now >= 6000);
    if (b && !F.b.some((x) => x.t === b.t)) { const p = predict(S, X, H, b, now, 1); if (p) { p.p = alike(p, past(d)); F.b.push(p); touched = true; } }
    for (const q of F.b) if (!q.p) { q.p = alike(q, past(d)); if (q.p) { q.pl = 1; touched = true; } } // saved before the page had candles: same readings, picked later
    if (touched) store(d, { date: dateOf(d), start: E.dayStart(d), close: closeOf(d), src, b: F.b }, false);
  }
}
module.exports = { update, alike, busy, works, predict, judge, learn, look, blocks, fresh, line, KEYS, START };

if (require.main === module) (async () => {
  const recent = (read(path.join(BIG, 'news/stats.json'), {}).recent || []).map((x) => ({ t: x[0], name: NAMES[x[1]] || x[1] }));
  if (process.argv[2] === '--seed') {
    let S = fresh(); const I = [], all = [];
    process.argv.slice(3).forEach((f, n, A) => {
      const X = read(f).map((a) => ({ t: a[0], o: a[1], h: a[2], l: a[3], c: a[4], v: a[5] })).filter((b) => E.isOpen(b.t)), H = E.resample(X, 3600);
      if (n < A.length - 1) { for (const d of new Set(X.map((b) => E.goldDay(b.t)))) if (blocks(d).length) learn(S, d, X, H); S.usual = null; return; }
      update(S, X, H, X[X.length - 1].t + 300, recent, 'Binance', () => null, (d, F, done) => { if (done && F.b.length > 3) { save(dayFile(d), F); I.push(line(F)); all.push(F); } }, () => all);
    });
    saveIndex(S, I); console.log('days', I.length, 'arrow', I.reduce((a, x) => a + x.hit, 0), 'start', I.reduce((a, x) => a + x.s, 0), 'box', I.reduce((a, x) => a + x.box, 0), 'of', I.reduce((a, x) => a + x.n, 0)); return;
  }
  const S = read(path.join(DIR, 'model.json')); if (!S) throw new Error('no model yet: run with --seed first');
  const get = async (interval, days) => { const r = await fetch('https://api.hyperliquid.xyz/info', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(30000), body: JSON.stringify({ type: 'candleSnapshot', req: { coin: 'xyz:GOLD', interval, startTime: Date.now() - days * 864e5, endTime: Date.now() } }) }); if (!r.ok) throw new Error('candles HTTP ' + r.status); return (await r.json()).map((x) => ({ t: x.t / 1000, o: +x.o, h: +x.h, l: +x.l, c: +x.c, v: +x.v })).filter((b) => E.isOpen(b.t)); };
  const [m5, h1] = await Promise.all([get('5m', 17), get('1h', 45)]), now = Math.floor(Date.now() / 1000), X = m5.filter((b) => b.t + 300 <= now), own = E.resample(X, 3600), H = h1.filter((b) => b.t < own[1].t).concat(own.slice(1));
  const news = recent.concat(read(path.join(BIG, 'news/week.json'), { events: [] }).events.filter((e) => e.impact !== 'Low').map((e) => ({ t: Date.parse(e.date) / 1000, name: e.title }))), I = read(path.join(DIR, 'index.json')).days; let changed = false;
  update(S, X, H, now, news, 'Hyperliquid', (d) => read(dayFile(d), null), (d, F, done) => { save(dayFile(d), F); changed = true; if (done) I.push(line(F)); console.log(F.date, done ? 'closed and learned' : 'saved', F.b.slice(-1)); }, (d) => files().filter((F) => F.date < dateOf(d)));
  if (changed) saveIndex(S, I); console.log('days learned', S.days, 'index', I.length);
})().catch((e) => { console.error(e); process.exit(1); });
