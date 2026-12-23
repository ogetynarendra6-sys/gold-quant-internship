// Day 9: three calls a day (Asia, London, US open) instead of a lean that changes all day.
// Same rule as the page and the recorder: engine.js callAt, scored 4 hours after the open.
// Usage: node research/day09_session_calls.js <5m csv: time_utc,open,high,low,close,tick_volume> <out.json>
const fs = require('fs'), path = require('path'), E = require(path.join(__dirname, '../big-moves/engine.js'));
const [, , file, out] = process.argv;
const m5 = fs.readFileSync(file, 'utf8').trim().split('\n').slice(1).map((l) => { const x = l.split(','); return { t: Date.parse(x[0].replace(' ', 'T') + 'Z') / 1000, o: +x[1], h: +x[2], l: +x[3], c: +x[4], v: +x[5] }; }).filter((b) => E.isOpen(b.t));
const h1 = E.resample(m5, 3600), at = (t) => { let l = 0, h = m5.length; while (l < h) { const m = (l + h) >> 1; if (m5[m].t < t) l = m + 1; else h = m; } return l; }, rows = [];
for (let d = E.goldDay(m5[0].t); d <= E.goldDay(m5[m5.length - 1].t); d++) for (const [name, t] of E.callTimes(d)) {
  const i = at(t); if (i < 1500) continue;
  const k = E.callAt(m5.slice(i - 1400, i), h1.filter((b) => b.t < t && b.t > t - 45 * 86400), t); if (!k) continue;
  const next = m5.slice(i, i + 60); rows.push({ s: name, ...k, end: E.scoreCall(k, next), cut: E.cutAt(k, next, t + E.HOLD) });
}
fs.writeFileSync(out, JSON.stringify(rows));
