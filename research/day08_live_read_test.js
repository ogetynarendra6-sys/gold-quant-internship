// Day 8: does the live read (big-moves/engine.js) predict anything?
// Runs the page's own engine over past 5-minute bars, one read every 15 minutes, using closed bars only.
// Usage: node research/day08_live_read_test.js <5m csv: time_utc,open,high,low,close,tick_volume> <out.json> [part parts]
const fs = require('fs'), path = require('path'), E = require(path.join(__dirname, '../big-moves/engine.js'));
const [, , file, out, part = 0, parts = 1] = process.argv;
const m5 = fs.readFileSync(file, 'utf8').trim().split('\n').slice(1).map((l) => { const x = l.split(','); return { t: Date.parse(x[0].replace(' ', 'T') + 'Z') / 1000, o: +x[1], h: +x[2], l: +x[3], c: +x[4], v: +x[5] }; }).filter((b) => E.isOpen(b.t));
const h1 = E.resample(m5, 3600), HOLD = 48, COST = 0.3;
const lo = Math.max(3600, Math.floor(m5.length * part / parts)), hi = Math.floor(m5.length * (+part + 1) / parts), rows = [];
let hp = 0; while (h1[hp].t + 3600 <= m5[lo].t + 300) hp++;
for (let i = lo; i < Math.min(hi, m5.length - HOLD - 1); i++) {
  const end = m5[i].t + 300; while (hp < h1.length && h1[hp].t + 3600 <= end) hp++;
  const r = E.analyze(m5.slice(i - 1100, i + 1), h1.slice(Math.max(0, hp - 260), hp)), s = r.setup, on15 = end % 900 === 0;
  if (!on15 && !s.ready) continue;
  const f = m5[i + HOLD], gap = f.t - m5[i].t;                                       // 4 trading hours later
  let j = i; const day = E.goldDay(m5[i].t); while (j + 1 < m5.length && E.goldDay(m5[j + 1].t) === day) j++;
  const row = { t: end, c: r.c, s: +r.score.toFixed(4), on15, a: r.tf.m15.atr, f4: gap < 6 * 3600 ? f.c - r.c : null, fd: j - i >= 12 ? m5[j].c - r.c : null, L: {} };
  for (const k of ['h1', 'm15', 'm5']) { row.L[k] = {}; for (const w in E.WEIGHT) row.L[k][w] = +r.tf[k][w].dir.toFixed(3); row.L[k].score = +r.tf[k].score.toFixed(3); }
  // which breakout level is touched first in the next 4 hours
  row.du = r.up.p - r.c; row.dd = r.c - r.down.p; row.first = 0;
  for (let k = i + 1; k <= i + HOLD; k++) { const u = m5[k].h >= r.up.p, d = m5[k].l <= r.down.p; if (u && d) break; if (u) { row.first = 1; break; } if (d) { row.first = -1; break; } }
  if (s.ready) { // stop is checked before target inside a bar, max hold 24 hours
    const risk = Math.abs(s.entry - s.stop); let R = null, k = i + 1;
    for (; k < Math.min(m5.length, i + 289); k++) { const b = m5[k]; if (s.dir > 0 ? b.l <= s.stop : b.h >= s.stop) { R = -1; break; } if (s.dir > 0 ? b.h >= s.target : b.l <= s.target) { R = E.RULE.rr; break; } }
    if (R == null) { k = Math.min(k, m5.length) - 1; R = s.dir * (m5[k].c - s.entry) / risk; }
    row.setup = { dir: s.dir, risk, R: R - COST / risk, exit: m5[k].t };
  }
  rows.push(row);
}
fs.writeFileSync(out, JSON.stringify(rows));
