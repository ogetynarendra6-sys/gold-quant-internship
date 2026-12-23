// Saves every call before its result is known, then marks it right or wrong (run by GitHub Actions with the news refresh).
// Writes big-moves/news/calls.json. Uses the page's own engine and the same public candles, so the page shows the same call.
//   calls: s session, t open time, dir 1 buy / -1 sell / 0 no side, c price at the open, wrong/target levels,
//          saved when it was written, end price 4 hours later, cut when the wrong level was touched
//   days:  expected high-to-low move of each gold day in percent (mid, lo, hi), saved near the open, and the actual move
const fs = require('fs'), path = require('path'), E = require('../big-moves/engine.js');
const DIR = path.join(__dirname, '../big-moves'), FILE = path.join(DIR, 'news/calls.json');
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const candles = async (interval, days) => {
  const r = await fetch('https://api.hyperliquid.xyz/info', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(30000), body: JSON.stringify({ type: 'candleSnapshot', req: { coin: 'xyz:GOLD', interval, startTime: Date.now() - days * 864e5, endTime: Date.now() } }) });
  if (!r.ok) throw new Error('candles HTTP ' + r.status);
  return (await r.json()).map((x) => ({ t: x.t / 1000, o: +x.o, h: +x.h, l: +x.l, c: +x.c, v: +x.v })).filter((b) => E.isOpen(b.t));
};
function update(S, m5, h1, now, model, week) {
  m5 = m5.filter((b) => b.t + 300 <= now);
  const today = E.goldDay(now), bigDay = (d) => week.some((e) => E.isBig(e.title) && E.goldDay(Date.parse(e.date) / 1000) === d), r2 = (x) => +x.toFixed(2);
  for (let d = today - 14; d <= today; d++) for (const [s, t] of E.callTimes(d)) {
    if (t > now || S.calls.some((k) => k.t === t)) continue;
    const k = E.callAt(m5, h1, t); if (k) S.calls.push({ s, ...k, saved: now });
  }
  for (const k of S.calls) if (k.end == null && k.t + E.HOLD <= now) { k.end = E.scoreCall(k, m5); k.cut = E.cutAt(k, m5, k.t + E.HOLD); }
  const D = E.days(h1);
  for (let d = today - 14; d <= today; d++) {
    if (!E.isOpen(E.dayStart(d) + 60) || E.dayStart(d) > now || S.days.some((x) => x.day === d)) continue;
    const f = E.dayForecast(model, h1, d, bigDay(d)); if (f) S.days.push({ day: d, mid: r2(f.mid), lo: r2(f.lo), hi: r2(f.hi), saved: now });
  }
  for (const x of S.days) if (x.act == null && x.day < today) { const a = D.find((y) => y.day === x.day); if (a && a.n >= 18) x.act = r2((a.h - a.l) / a.o * 100); }
  S.calls.sort((a, b) => a.t - b.t); S.days.sort((a, b) => a.day - b.day);
  return S;
}
module.exports = { update };
if (require.main === module) (async () => {
  const [m5, h1] = await Promise.all([candles('5m', 17), candles('1h', 45)]), S = read(FILE, { calls: [], days: [] }), old = JSON.stringify(S);
  update(S, m5, h1, Math.floor(Date.now() / 1000), read(path.join(DIR, 'live-stats.json')).range, read(path.join(DIR, 'news/week.json'), { events: [] }).events);
  if (JSON.stringify(S) !== old) fs.writeFileSync(FILE, '{"calls":[\n' + S.calls.map((k) => JSON.stringify(k)).join(',\n') + '\n],"days":[\n' + S.days.map((k) => JSON.stringify(k)).join(',\n') + '\n]}\n');
  console.log(m5.length, h1.length, 'calls', S.calls.length, 'days', S.days.length, S.calls.slice(-3));
})().catch((e) => { console.error(e); process.exit(1); });
