// The Prediction page: our prediction for every 4 hours of the gold day, saved before the move, then judged.
// The side is one simple rule (Mayank.three in big-moves/mayank.js): the Week, Day and 4H trend must all point the same way, else there is no side.
// Runs when every 4 hours begin (.github/workflows/predict.yml) and with the news refresh, and writes big-moves/predict/. `node scripts/predict.js --next` prints the seconds to the next 4 hours. `node scripts/predict.js --redo` works out the past days again with the rule.
//   days/DATE.json  b: the predictions, m5: the finished day's candles
//   trades.json     every time all 8 checks were yes (big-moves/checks.js) since `from`, checked up to `upto`: entry, stop, target, x chance to reach it, how it ended
//   model.json      the size of the box, which follows how far price really goes. index.json: one line per day for the page
// One prediction: t start, e end, made when it was written, live 1 = written before the move and never edited after (only `out` is added),
//   live 0 = worked out later from the candles that were closed at that time. c price, T the Week, Day and 4H trend, d 1 up / -1 down / 0 no side,
//   m how big the move will be: p chance of more than usual, u the usual high to low in dollars, d 1 big / -1 quiet / 0 no call (big-moves/size.js),
//   lv the price levels near it: n name, p price, s 1 above / -1 below, x chance to reach it before the end, hit 1 reached (big-moves/levels.js),
//   n only when it was proved wrong (big-moves/again.js): t when, c price, then the new prediction from there: T, d, to, w, lv, and its own out,
//   to where, w box half height, f ten readings used only to find p, the past block whose chart looked most alike: d its day, t its start,
//   x how much to stretch its candles. The page draws the imagined candles from it. out: the result. Without T it was made by the old method, before Dec 25, 2026.
const fs = require('fs'), path = require('path'), E = globalThis.GoldEngine = require('../big-moves/engine.js'), Y = require('../big-moves/mayank.js'), Z = require('../big-moves/size.js'), V = require('../big-moves/levels.js'), C = require('../big-moves/checks.js'), A = require('../big-moves/again.js');
const BIG = path.join(__dirname, '../big-moves'), DIR = path.join(BIG, 'predict'), H4 = 4 * 3600;
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }, r1 = (x) => +x.toFixed(1), r3 = (x) => +x.toFixed(3), r4 = (x) => +x.toFixed(4);
const KEYS = ['h1', 'm15', 'm5'].flatMap((k) => ['pa', 'sr', 'liq'].map((x) => `${k}.${x}`)).concat('lev'), LIKE = [0.18, 0.09, 0.09, 0.14, 0.07, 0.07, 0.08, 0.04, 0.04, 0.2]; // how much each reading counts when looking for a similar chart
// How fast the box follows. Picked on 2011 to 2018 only and then checked on 2025 and 2026, so do not tune it on new days.
const REACH = 0.05, SAFETY = 0.03, MISS = 0.2; // the box should fail 2 times in 10
const LATE = 7200; // a prediction written later than this after the block began is not a prediction
const ONTIME = 600, late = (b) => b.live && b.made - b.t > ONTIME; // written more than 10 minutes late: shown on the page, but not counted

const from = (X, t) => { let l = 0, h = X.length; while (l < h) { const m = (l + h) >> 1; if (X[m].t < t) l = m + 1; else h = m; } return l; }; // first bar at or after t
const closeOf = (day) => E.sessions(day).close, dateOf = (day) => new Date(day * 864e5).toISOString().slice(0, 10);
function blocks(day) { const s = E.dayStart(day), c = closeOf(day), L = []; if (E.isOpen(s + 60)) for (let h = 0; h < 24; h += 4) { const t = s + h * 3600, e = Math.min(t + H4, c); if (e - t >= 7200) L.push({ h, t, e }); } return L; }
// everything the model sees at time t: only candles that were closed by then
function look(X, H, t) {
  const i = from(X, t - 299), h = from(H, t - 3599); if (i < 1101 || h < 210 || (t - X[i - 1].t > 1200 && E.isOpen(t - 900))) return null; // a gap is fine only when gold was closed
  const R = E.analyze(X.slice(i - 1101, i), H.slice(Math.max(0, h - 299), h)), f = KEYS.map((k) => { const [a, b] = k.split('.'); return r3(b ? R.tf[a][b].dir : R.tf.h1.lev.dir); });
  return { f, c: X[i - 1].c, a: R.tf.h1.atr };
}
const sizeOf = (H, t, c) => { const q = Z.size(H, t, c); return q ? { p: +q.p.toFixed(2), u: r1(q.usual), d: q.call } : null; };
function predict(S, X, H, b, made, live) {
  const L = look(X, H, made), q = Y.three(H.slice(0, from(H, made - 3599)), made); if (!L || !q) return null; const w = S.k * (S.reach[b.h] || 2) * L.a, m = sizeOf(H, b.t, L.c);
  return { h: b.h, t: b.t, e: b.e, made, live, c: r1(L.c), T: q.T, d: q.dir, to: r1(L.c + q.dir * 0.5 * w), w: r1(w), f: L.f, m, lv: V.levels(X.slice(0, from(X, made - 299)), made, L.c, w, m ? m.d : 0) };
}
// The predicted candles: the block of an earlier day, same hour, that ended on our side and had the most similar readings. L: the finished day files before it.
function alike(b, L) {
  if (!b.d) return null; let best = null; const need = b.e - Math.ceil(b.made / 300) * 300;
  for (const F of L) for (const q of F.b) {
    if (q.h !== b.h || !q.f || !q.out) continue; const i0 = Math.ceil((q.made - F.start) / 300), n = need / 300, end = F.m5.filter((m) => m[0] >= i0 && m[0] < i0 + n); if (end.length < n - 2) continue;
    if ((F.p0 + end[end.length - 1][4] / 10 - q.c) * b.d <= 0.1 * q.w) continue; const far = q.f.reduce((a, v, i) => a + LIKE[i] * (v - b.f[i]) ** 2, 0);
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
function judge(b, X, H) {
  if (!b.n && b.T) { const n = A.again(b, X, H); if (n) b.n = n; } if (b.n) A.judge(b.n, X, b.e);
  const V = X.slice(from(X, Math.ceil(b.made / 300) * 300), from(X, b.e)); if (!V.length || b.e - V[V.length - 1].t > 900) return;
  const c = V[V.length - 1].c, hi = Math.max(...V.map((x) => x.h)), lo = Math.min(...V.map((x) => x.l));
  for (const l of b.lv || []) l.hit = (l.s > 0 ? hi >= l.p : lo <= l.p) ? 1 : 0;
  const all = X.slice(from(X, b.t), from(X, b.e)), far = Math.max(...all.map((x) => x.h)) - Math.min(...all.map((x) => x.l)); // the size is judged on all 4 hours, also when the prediction was written a bit later
  b.out = { c: r1(c), hi: r1(hi), lo: r1(lo), hit: right(b, c), m: b.m && b.m.d ? ((far > b.m.u ? 1 : -1) === b.m.d ? 1 : 0) : null, box: hi <= b.c + b.w && lo >= b.c - b.w ? 1 : 0, v: busy(b, X) };
}
// Right side: price ended on our side and the prediction was not proved wrong on the way
const right = (b, c) => (!b.d ? null : !b.n && (c - b.c) * b.d > 0 ? 1 : 0);
// After the close the box gets wider if price left it and tighter if it did not.
function learn(S, day, X, H) {
  const k0 = S.k, u0 = { ...S.reach }; let n = 0;
  for (const x of blocks(day)) {
    const L = look(X, H, x.t), V = X.slice(from(X, x.t), from(X, x.e)); if (!L || !V.length || V[0].t - x.t > 900 || x.e - V[V.length - 1].t > 900) continue;
    const z = Math.max(...V.map((b) => Math.max(b.h - L.c, L.c - b.l))) / L.a, u = u0[x.h] || 2; S.reach[x.h] = u + REACH * (z - u); S.k *= Math.exp(SAFETY * ((z > k0 * u) - MISS)); n++;
  }
  S.last = day; if (n) S.days++;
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
  for (const x of blocks(day)) { const b = got.get(x.t) || predict(S, X, H, x, x.t, 0); if (b) { if (!b.out) judge(b, X, H); L.push(b); } }
  const why = reason(S, day, X, news), s = E.dayStart(day), V = X.slice(from(X, s), from(X, closeOf(day))), p0 = Math.round(V[0].o); learn(S, day, X, H);
  // candles: [5-minute step from the day start, open, high, low, close], prices in tenths from p0
  return { date: dateOf(day), start: s, close: closeOf(day), src, done: 1, b: L, why, p0, m5: V.map((b) => [(b.t - s) / 300, ...[b.o, b.h, b.l, b.c].map((p) => Math.round((p - p0) * 10))]) };
}
function line(F) { // one row of index.json. n: all periods, m: those with a side, hit: right side, box: stayed inside. l..: the same for those saved before the result
  const J = F.b.filter((b) => b.out && b.T && !late(b)), n = (L, k) => L.reduce((a, b) => a + (b.out[k] || 0), 0), live = J.filter((b) => b.live), V = F.m5, m = (L) => L.filter((b) => b.d).length, z = (L) => L.filter((b) => b.m && b.m.d).length;
  return { d: F.date, n: J.length, m: m(J), hit: n(J, 'hit'), box: n(J, 'box'), z: z(J), zh: n(J, 'm'), ...again(J), ...(live.length ? { ln: live.length, lm: m(live), lh: n(live, 'hit'), lb: n(live, 'box'), lz: z(live), lzh: n(live, 'm') } : {}), ch: V ? r1((V[V.length - 1][4] - V[0][1]) / 10) : 0, big: F.why.range > 1.5 * F.why.usual ? 1 : 0 };
}
// nn: predictions made again after a wrong one, nb: stayed in the new range, nm: with a side, nh: right side
const again = (J) => { const L = J.map((b) => b.n).filter((n) => n && n.out), k = (f) => L.filter(f).length; return L.length ? { nn: L.length, nb: k((n) => n.out.box), nm: k((n) => n.d), nh: k((n) => n.out.hit) } : {}; };
const save = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o) + '\n'); }, dayFile = (d) => path.join(DIR, 'days', dateOf(d) + '.json');
// said against happened for the price levels, in five steps of 20%: [sum of the chances, reached, all], for saved before and worked out later
const steps = () => { const T = [0, 1].map(() => [0, 1, 2, 3, 4].map(() => [0, 0, 0])); for (const F of files()) for (const b of F.b) if (b.out && !late(b)) for (const l of b.lv || []) { const q = T[b.live ? 0 : 1][Math.min(4, Math.floor(l.x * 5))]; q[0] += l.x; q[1] += l.hit; q[2]++; } return T.map((A) => A.map(([a, h, n]) => [+a.toFixed(1), h, n])); };
const files = () => { const D = path.join(DIR, 'days'); return fs.existsSync(D) ? fs.readdirSync(D).sort().map((f) => read(path.join(D, f))).filter((F) => F && F.done) : []; };
const saveIndex = (S, L) => { save(path.join(DIR, 'model.json'), { k: r4(S.k), reach: Object.fromEntries(Object.entries(S.reach).map(([k, v]) => [k, r4(v)])), usual: S.usual && { range: r1(S.usual.range), top: r1(S.usual.top) }, last: S.last, days: S.days }); fs.writeFileSync(path.join(DIR, 'index.json'), `{"k":${r3(S.k)},"levels":${JSON.stringify(steps())},"days":[\n${L.map((x) => JSON.stringify(x)).join(',\n')}\n]}\n`); };
const chicago = (x) => { const t = Date.parse(x.replace(' ', 'T') + 'Z') / 1000; return t - E.nyOffset(t + 21600) + 3600; }; // the spot file's clock to UTC
const NO_GOLD = ['2025-12-25', '2026-01-01', '2026-04-03']; // the past days come from an exchange that never closes, gold itself was closed
const NAMES = { PCE: 'PCE inflation', CPI: 'CPI inflation', NFP: 'Jobs report', FOMC: 'Fed decision', GDP: 'GDP' };

// Seconds from now to the next block that begins within `max`, 0 if one began just now, else null
function wait(now, max) { const d = E.goldDay(now), b = [d, d + 1].flatMap(blocks).find((x) => x.t > now - ONTIME); return b && b.t - now <= max ? Math.max(0, b.t - now) : null; }

// One run: close every finished day, then write the prediction for the block that has just begun.
function update(S, X, H, now, news, src, load, store, lib) {
  const past = (d) => (lib ? lib(d) : []);
  const days = [...new Set(X.map((b) => E.goldDay(b.t)).concat(E.goldDay(now)))].filter((d) => d > S.last && !NO_GOLD.includes(dateOf(d)));
  for (const d of days) {
    const B = blocks(d); if (!B.length) continue; const F = load(d) || { b: [] };
    if (now >= closeOf(d) + 300) { if (!look(X, H, B[0].t)) continue; const Z = finish(S, d, X, H, F, news, src), L = past(d); for (const b of Z.b) if (!b.p && b.d) b.p = alike(b, L); store(d, Z, true); continue; }
    let touched = false; for (const b of F.b) if (!b.out && now >= b.e + 300) { judge(b, X, H); touched = touched || !!b.out; }
    for (const b of F.b) if (!b.out && !b.n && b.T) { const n = A.again(b, X, H); if (n) { b.n = { ...n, made: now }; touched = true; } }
    const b = B.find((x) => now >= x.t && now < x.t + LATE && x.e - now >= 6000);
    if (b && !F.b.some((x) => x.t === b.t)) { const p = predict(S, X, H, b, now, 1); if (p) { p.p = alike(p, past(d)); F.b.push(p); touched = true; } }
    for (const q of F.b) if (!q.p && q.d) { q.p = alike(q, past(d)); if (q.p) { q.pl = 1; touched = true; } } // saved before the page had candles: same readings, picked later
    if (touched) store(d, { date: dateOf(d), start: E.dayStart(d), close: closeOf(d), src, b: F.b }, false);
  }
}
// The 8 checks at every 15 minute close since the last run. A call is only added, later runs only write how it ended.
function calls(K, X, H, now, news, dayOf) {
  const F = { m5: X, m15: E.resample(X, 900), h1: H }, to = X.length ? Math.min(now, X[X.length - 1].t + 300) : 0, was = JSON.stringify(K); for (const z of K.L) if (z.hit == null) C.judge(z, X, H);
  const range = (t) => { const f = dayOf(E.goldDay(t)), b = f && f.b.find((x) => t >= x.t && t < x.e); return b ? { w: b.w, call: b.m ? b.m.d : 0 } : null; };
  if (to > K.upto) { for (const z of C.replay(F, K.upto, to, { news, range, past: K.L })) K.L.push({ ...z, made: now, entry: r1(z.entry), stop: r1(z.stop), target: r1(z.target), risk: r1(z.risk), x: r3(z.x) }); K.upto = Math.floor(to / 900) * 900; }
  return JSON.stringify(K) !== was;
}
module.exports = { update, calls, alike, busy, predict, judge, learn, look, blocks, line, wait };

if (require.main === module) (async () => {
  if (process.argv[2] === '--next') { const s = wait(Math.floor(Date.now() / 1000), 85 * 60); if (s !== null) console.log(s); return; } // for .github/workflows/predict.yml
  const recent = (read(path.join(BIG, 'news/stats.json'), {}).recent || []).map((x) => ({ t: x[0], name: NAMES[x[1]] || x[1] }));
  const S = read(path.join(DIR, 'model.json')); if (!S) throw new Error('model.json is missing');
  const get = async (interval, days) => { const r = await fetch('https://api.hyperliquid.xyz/info', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(30000), body: JSON.stringify({ type: 'candleSnapshot', req: { coin: 'xyz:GOLD', interval, startTime: Date.now() - days * 864e5, endTime: Date.now() } }) }); if (!r.ok) throw new Error('candles HTTP ' + r.status); return (await r.json()).map((x) => ({ t: x.t / 1000, o: +x.o, h: +x.h, l: +x.l, c: +x.c, v: +x.v })).filter((b) => E.isOpen(b.t)); };
  const [m5, h1] = await Promise.all([get('5m', 17), get('1h', 200)]), now = Math.floor(Date.now() / 1000), X = m5.filter((b) => b.t + 300 <= now), own = E.resample(X, 3600), H = h1.filter((b) => b.t < own[1].t).concat(own.slice(1));
  if (process.argv[2] === '--redo') { // spot 1H candles up to where the file ends (its clock is Chicago), the live feed after it. What was saved before the move stays as it was
    const old = fs.readFileSync(path.join(__dirname, '../data/XAUUSD_H1_2019-2026.csv'), 'utf8').trim().split('\n').slice(1).map((l) => l.split(',')).map((a) => ({ t: chicago(a[0]), o: +a[1], h: +a[2], l: +a[3], c: +a[4], v: 1 })).filter((b) => E.isOpen(b.t)), L = old.concat(H.filter((b) => b.t > old[old.length - 1].t)), done = []; let M5 = [];
    for (const F of files()) {
      M5 = M5.filter((x) => x.t > F.start - 16 * 86400).concat(F.m5.map((m) => ({ t: F.start + m[0] * 300, h: F.p0 + m[2] / 10, l: F.p0 + m[3] / 10, c: F.p0 + m[4] / 10 })));
      for (const b of F.b) {
        delete b.s; delete b.z; delete b.out.s; if (b.live) continue; const h = L.slice(Math.max(0, from(L, b.t - 3599) - 3000), from(L, b.t - 3599)), q = Y.three(h, b.t); b.m = sizeOf(h, b.t, b.c); b.lv = V.levels(M5.slice(0, from(M5, b.t)), b.t, b.c, b.w, b.m ? b.m.d : 0).map((l) => ({ ...l, hit: (l.s > 0 ? b.out.hi >= l.p : b.out.lo <= l.p) ? 1 : 0 }));
        b.T = q.T; b.d = q.dir; b.to = r1(b.c + b.d * 0.5 * b.w); delete b.n; const n = A.again(b, M5, L); if (n) { b.n = n; A.judge(n, M5, b.e); } b.out.hit = right(b, b.out.c); b.out.m = b.m && b.m.d ? ((b.out.hi - b.out.lo > b.m.u ? 1 : -1) === b.m.d ? 1 : 0) : null; delete b.p; const p = alike(b, done); if (p) b.p = p;
      }
      delete F.learn; save(dayFile(Date.parse(F.date) / 864e5), F); done.push(F);
    }
    saveIndex(S, done.map(line)); const I = done.map(line), n = (k) => I.reduce((a, x) => a + (x[k] || 0), 0); console.log('days', I.length, 'periods', n('n'), 'with a side', n('m'), 'right', n('hit'), 'in the box', n('box'), 'size calls', n('z'), 'right', n('zh'), 'levels', JSON.stringify(steps()[1].map(([a, h, n]) => [n, Math.round(100 * a / n), Math.round(100 * h / n)]))); return;
  }
  const news = recent.concat(read(path.join(BIG, 'news/week.json'), { events: [] }).events.filter((e) => e.impact !== 'Low').map((e) => ({ t: Date.parse(e.date) / 1000, name: e.title }))), I = read(path.join(DIR, 'index.json')).days; let changed = false;
  update(S, X, H, now, news, 'Hyperliquid', (d) => read(dayFile(d), null), (d, F, done) => { save(dayFile(d), F); changed = true; if (done) I.push(line(F)); console.log(F.date, done ? 'closed and learned' : 'saved', F.b.slice(-1)); }, (d) => files().filter((F) => F.date < dateOf(d)));
  const K = read(path.join(DIR, 'trades.json')); if (K && calls(K, X, H, now, C.bigNews(read(path.join(BIG, 'news/stats.json'), {}), read(path.join(BIG, 'news/week.json'), {})), (d) => read(dayFile(d)))) save(path.join(DIR, 'trades.json'), K);
  if (changed) saveIndex(S, I); console.log('days learned', S.days, 'index', I.length);
})().catch((e) => { console.error(e); process.exit(1); });
