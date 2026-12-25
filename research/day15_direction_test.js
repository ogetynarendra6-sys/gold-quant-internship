// Day 15: how often do the trends point to the side gold goes in the next 4 hours? Spot gold, 1H candles, 2019 to 2026.
// The rule of the Prediction page (Week, Day and 4H all the same, Mayank.three) was picked on 2023 to 2026. 2019 to 2022 was the check.
// Each block starts 0, 4, 8 ... hours after the 6 PM New York open and uses only candles closed before it. No costs. The file's clock is Chicago.
// Usage: node research/day15_direction_test.js
const fs = require('fs'), path = require('path'), E = globalThis.GoldEngine = require('../big-moves/engine.js'), Y = require('../big-moves/mayank.js');
const utc = (x) => { const t = Date.parse(x.replace(' ', 'T') + 'Z') / 1000; return t - E.nyOffset(t + 21600) + 3600; };
const L = fs.readFileSync(path.join(__dirname, '../data/XAUUSD_H1_2019-2026.csv'), 'utf8').trim().split('\n').slice(1).map((l) => l.split(',')).map((a) => ({ t: utc(a[0]), o: +a[1], h: +a[2], l: +a[3], c: +a[4], v: 1 })).filter((b) => E.isOpen(b.t));
const at = new Map(L.map((b, i) => [b.t, i])), T = {}, sum = [0]; for (const b of L) sum.push(sum[sum.length - 1] + b.c);
for (let i = 1500; i < L.length; i++) {
  const t = L[i].t, day = E.goldDay(t); if ((t - E.dayStart(day)) % 14400) continue; const e = Math.min(t + 14400, E.sessions(day).close), j = at.get(e - 3600); if (j == null || e - t < 7200) continue;
  const q = Y.three(L.slice(i - 1500, i), t), c = L[i - 1].c, [w, d, h] = q.T, ma = Math.sign(c - (sum[i] - sum[i - 200]) / 200), move = L[j].c - c, part = new Date(t * 1000).getUTCFullYear() < 2023 ? 0 : 1;
  const side = { 'Always up': 1, 'Week': w, 'Day': d, '4H': h, 'Day and 4H': d === h ? d : 0, 'Week and Day': w === d ? w : 0, 'Week, Day and 4H (used)': q.dir, 'All three and MA 200': q.dir === ma ? ma : 0 };
  for (const k in side) { const r = (T[k] = T[k] || [[0, 0], [0, 0]])[part]; if (side[k] * move) { r[0] += side[k] * move > 0; r[1]++; } else if (side[k]) r[1]++; }
}
const pc = ([a, n]) => `${(100 * a / n).toFixed(1)}% of ${n}`; console.log('blocks', T['Always up'].map((x) => x[1]).join(' and '));
for (const k in T) console.log(k.padEnd(26), '2019-22', pc(T[k][0]).padEnd(15), '2023-26', pc(T[k][1]));
