// Day 10: the page shows one side at a time (engine.js track). How often does it change, and is it right 4 hours later?
// Usage: node research/day10_one_side_test.js <5m csv: time_utc,open,high,low,close,tick_volume>
const fs = require('fs'), path = require('path'), E = require(path.join(__dirname, '../big-moves/engine.js'));
const m5 = fs.readFileSync(process.argv[2], 'utf8').trim().split('\n').slice(1).map((l) => { const x = l.split(','); return { t: Date.parse(x[0].replace(' ', 'T') + 'Z') / 1000, o: +x[1], h: +x[2], l: +x[3], c: +x[4], v: +x[5] }; }).filter((b) => E.isOpen(b.t));
const h1 = E.resample(m5, 3600); let days = 0, n = 0, ok = 0, up = 0, chg = 0, held = 0, tot = 0, evs = 0; const per = [];
for (let d = E.goldDay(m5[0].t) + 20; d <= E.goldDay(m5[m5.length - 1].t); d++) {
  const s = E.dayStart(d); if (!E.isOpen(s + 60)) continue; const end = s + 23 * 3600, win = m5.filter((b) => b.t >= s - 6 * 86400 && b.t < end); if (win.filter((b) => b.t >= s).length < 200) continue;
  const r = E.track(win, h1.filter((b) => b.t < end && b.t > s - 45 * 86400), end), S = r.events.filter((e) => e.kind === 'side'), X = r.events.filter((e) => e.kind !== 'level' && e.kind !== 'sweep' && e.kind !== 'move');
  days++; evs += r.events.length; let last = 0, c = 0; for (const e of S) { if (e.dir !== last) c++; last = e.dir; } per.push(c); chg += c;
  for (let i = 0; i < X.length; i++) if (X[i].dir) held += ((X[i + 1] || { t: end }).t - X[i].t) / 3600; tot += 23;
  for (const e of S) { const i = m5.findIndex((b) => b.t >= e.t), a = m5[i - 1], z = m5[i + 47]; if (!z || z.t - a.t > 6 * 3600) continue; n++; if (Math.sign(z.c - a.c) === e.dir) ok++; if (z.c > a.c) up++; }
}
per.sort((a, b) => a - b); const p = ok / n;
console.log(JSON.stringify({ days, sides: n, ok, hit: +(100 * p).toFixed(1), err: +(196 * Math.sqrt(p * (1 - p) / n)).toFixed(1), alwaysUp: up, alwaysDown: n - up, changesPerDay: per[per.length >> 1], timeWithSide: Math.round(100 * held / tot), eventsPerDay: +(evs / days).toFixed(1) }));
