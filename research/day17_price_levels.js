// Day 17: price levels. 1) How often does price reach a level before the 4 hours end, and does big-moves/levels.js give the right chance?
// 2) After reaching it, does price turn there? Both against made-up prices near the level. The chance was fitted on 2019 to 2022.
// Reaching: spot gold 1H, 2019 to 2026 (the file's clock is Chicago). Turning: the 5m candles saved in big-moves/predict/days, the last year.
// Turned: price came back a quarter of the usual reach before it went a quarter past the level. Usage: node research/day17_price_levels.js
const fs = require('fs'), path = require('path'), E = globalThis.GoldEngine = require('../big-moves/engine.js'), Z = require('../big-moves/size.js'), { chance } = require('../big-moves/levels.js');
const utc = (x) => { const t = Date.parse(x.replace(' ', 'T') + 'Z') / 1000; return t - E.nyOffset(t + 21600) + 3600; }, DAYS = path.join(__dirname, '../big-moves/predict/days');
const spot = () => fs.readFileSync(path.join(__dirname, '../data/XAUUSD_H1_2019-2026.csv'), 'utf8').trim().split('\n').slice(1).map((l) => l.split(',')).map((a) => ({ t: utc(a[0]), o: +a[1], h: +a[2], l: +a[3], c: +a[4] })).filter((b) => E.isOpen(b.t));
const saved = () => fs.readdirSync(DAYS).sort().flatMap((f) => { const F = JSON.parse(fs.readFileSync(path.join(DAYS, f))); return (F.m5 || []).map(([i, o, h, l, c]) => ({ t: F.start + i * 300, o: F.p0 + o / 10, h: F.p0 + h / 10, l: F.p0 + l / 10, c: F.p0 + c / 10, v: 1 })); });
const at = (B, t) => { let l = 0, h = B.length; while (l < h) { const m = (l + h) >> 1; if (B[m].t < t) l = m + 1; else h = m; } return l; }, hi = (B) => Math.max(...B.map((b) => b.h)), lo = (B) => Math.min(...B.map((b) => b.l));
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function run(X, sec) {
  const H = sec === 3600 ? X : E.resample(X, 3600), cut = (a, b) => X.slice(at(X, a), at(X, b)), D = [], far = [[], [], [], [], [], []], out = [];
  for (let d = E.goldDay(X[0].t) + 1; d <= E.goldDay(X[X.length - 1].t); d++) {
    const s = E.dayStart(d); if (!E.isOpen(s + 60)) continue; const S = E.sessions(d), day = cut(s, S.close), wk = Math.floor((d + 3) / 7), y = D[D.length - 1], W = D.filter((q) => q.wk === wk - 1); if (!day.length) continue;
    for (let k = 0; k < 6; k++) {
      const t = s + k * 14400, e = Math.min(t + 14400, S.close), i = at(X, t), V = cut(t, e); if (e - t < 7200 || i < 1 || V.length < 7200 / sec) continue; const c = X[i - 1].c, top = hi(V), low = lo(V), P = far[k].slice(-60).sort((a, b) => a - b);
      far[k].push(Math.max(top - c, c - low) / c); if (P.length < 40 || !y) continue; const w = P[Math.floor(0.8 * P.length)] * c, h = at(H, t), q = Z.size(H.slice(Math.max(0, h - 2600), h), t, c); if (!q) continue; // w: the reach that held 8 times out of 10
      const four = cut(t - 14400, t), asia = t >= S.asia[1] ? cut(...S.asia) : [], L = [['Yesterday high', y.h], ['Yesterday low', y.l], ['Round $50', Math.ceil(c / 50) * 50], ['Round $50', Math.floor(c / 50) * 50]];
      if (W.length) L.push(['Last week high', hi(W)], ['Last week low', lo(W)]); if (asia.length) L.push(['Asia high', hi(asia)], ['Asia low', lo(asia)]); if (four.length) L.push(['Last 4 hours high', hi(four)], ['Last 4 hours low', lo(four)]);
      const test = (n, p, fake) => {
        const g = Math.sign(p - c), x = Math.abs(p - c) / w; if (x < 0.08 || x > 1.5) return; const hit = g > 0 ? top >= p : low <= p; let turn = null;
        if (hit && sec === 300) { const r = w / 4; let m = i; while (g > 0 ? X[m].h < p : X[m].l > p) m++; for (let z = m; z < X.length && X[z].t < S.close; z++) { const past = g > 0 ? X[z].h >= p + r : X[z].l <= p - r, back = z > m && (g > 0 ? X[z].l <= p - r : X[z].h >= p + r); if (past && back) break; if (past || back) { turn = back; break; } } }
        out.push({ n, fake, x, hit, turn, said: chance(x, q.call), year: new Date(t * 1000).getUTCFullYear() });
      };
      for (const [n, p] of L) { test(n, p, false); for (let z = 0; z < 2; z++) { const f = p + (rnd() < 0.5 ? -1 : 1) * (0.15 + 0.2 * rnd()) * w; if ((f - c) * (p - c) > 0) test(n, f, true); } }
    }
    D.push({ wk, h: hi(day), l: lo(day) });
  }
  return out;
}
const pc = (A, k) => (A.length ? `${Math.round(100 * A.filter((x) => x[k]).length / A.length)}% of ${A.length}` : 'none').padEnd(14), A = run(spot(), 3600).filter((x) => x.year >= 2023), B = run(saved(), 300).filter((x) => x.turn !== null);
console.log('Reached before the end, 2023 to 2026'); for (let i = 0; i < 5; i++) { const Q = A.filter((x) => x.said >= i / 5 && x.said < (i + 1) / 5), R = Q.filter((x) => !x.fake); console.log(`said ${Math.round(100 * R.reduce((s, x) => s + x.said, 0) / R.length)}%`.padEnd(12), 'level', pc(R, 'hit'), 'made-up price', pc(Q.filter((x) => x.fake), 'hit')); }
console.log('Turned after reaching it, last year'); for (const n of [...new Set(B.map((x) => x.n)), 'All']) { const Q = B.filter((x) => n === 'All' || x.n === n); console.log(n.padEnd(20), 'level', pc(Q.filter((x) => !x.fake), 'turn'), 'made-up price', pc(Q.filter((x) => x.fake), 'turn')); }
