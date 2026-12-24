// Keeps what the Main map said, so it can be reviewed later (run by GitHub Actions with the news refresh).
// Writes big-moves/news/signals.json. Uses the page's own rule and the same public candles.
//   asia: one row an evening: drift, box, which way it broke, trade {side, t entry time, entry, risk, stop, target, end, exit, hit, R}
//   us:   one row a morning: side 1 / -1 / 0 no lean, pos where price sat in its last 12 hours, c price at 8:00 New York, end price 3 hours later
//   saved: when the row was first written. A trade row first written after its trade ended was worked out afterwards, not seen live.
const fs = require('fs'), path = require('path'), E = require('../big-moves/engine.js'), R = require('../big-moves/sessionrule.js');
const FILE = path.join(__dirname, '../big-moves/news/signals.json');
const read = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { return { asia: [], us: [] }; } };
const candles = async (interval, days) => {
  const r = await fetch('https://api.hyperliquid.xyz/info', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(30000), body: JSON.stringify({ type: 'candleSnapshot', req: { coin: 'xyz:GOLD', interval, startTime: Date.now() - days * 864e5, endTime: Date.now() } }) });
  if (!r.ok) throw new Error('candles HTTP ' + r.status);
  return (await r.json()).map((x) => ({ t: x.t / 1000, o: +x.o, h: +x.h, l: +x.l, c: +x.c, v: +x.v })).filter((b) => E.isOpen(b.t));
};
const r2 = (x) => (typeof x === 'number' ? +x.toFixed(2) : x);
const HELD = ['side', 't', 'entry', 'risk', 'stop', 'target', 'end', 'exit', 'hit', 'R'];
function update(S, m5, h1, now) {
  m5 = m5.filter((b) => b.t + 300 <= now); h1 = h1.filter((b) => b.t + 3600 <= now);
  const put = (list, row) => { const i = list.findIndex((x) => x.day === row.day); if (i < 0) list.push({ ...row, saved: now }); else list[i] = { ...row, saved: list[i].saved }; };
  for (const x of R.evenings(m5, E)) {
    const old = S.asia.find((y) => y.day === x.day);
    if (now < x.asia + R.BOX || !x.box || (old && old.trade ? old.trade.hit : old && old.done)) continue; // nothing to say yet, or already final
    put(S.asia, { day: x.day, asia: x.asia, skip: x.skip, drift: x.drift, box: { hi: r2(x.box.hi), lo: r2(x.box.lo) }, broke: x.broke, trade: x.trade ? Object.fromEntries(HELD.filter((k) => x.trade[k] !== undefined).map((k) => [k, r2(x.trade[k])])) : null, done: now >= x.asia + R.WINDOW || !!(x.trade && x.trade.hit) });
  }
  for (let d = E.goldDay(now) - 10; d <= E.goldDay(now); d++) {
    const T = R.times(d, E), old = S.us.find((x) => x.day === d); if (T.us > now || !E.isOpen(T.us) || (old && old.end != null)) continue;
    const at = (t) => { const b = m5.find((x) => x.t + 300 === t); return b ? r2(b.c) : null; }, end = now >= T.us + R.WINDOW ? at(T.us + R.WINDOW) : null;
    if (old) { old.end = end; continue; }
    const H = h1.filter((b) => b.t + 3600 <= T.us), c = at(T.us); if (H.length < 210 || c == null) continue;
    const u = R.usLook(m5, Math.sign(c - E.ema(H, 200).pop()), T.us, E); if (u) put(S.us, { day: d, t: T.us, side: u.side, pos: r2(u.pos), c, end });
  }
  S.asia.sort((a, b) => a.day - b.day); S.us.sort((a, b) => a.day - b.day);
  return S;
}
module.exports = { update };
if (require.main === module) (async () => {
  const [m5, h1] = await Promise.all([candles('5m', 17), candles('1h', 45)]), S = read(), old = JSON.stringify(S);
  update(S, m5, h1, Math.floor(Date.now() / 1000));
  if (JSON.stringify(S) !== old) fs.writeFileSync(FILE, '{"asia":[\n' + S.asia.map((k) => JSON.stringify(k)).join(',\n') + '\n],"us":[\n' + S.us.map((k) => JSON.stringify(k)).join(',\n') + '\n]}\n');
  console.log('evenings', S.asia.length, 'mornings', S.us.length, S.asia.slice(-1));
})().catch((e) => { console.error(e); process.exit(1); });
