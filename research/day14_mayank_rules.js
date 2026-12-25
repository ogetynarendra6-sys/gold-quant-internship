// Day 14: the Mayank rules of the live map (big-moves/mayank.js) over every past 15 minute close the free feed still has (about 50 days).
// No setting was tuned on this result. News is not checked here. Cost: $0.50 a trade. If one candle touches stop and target, it counts as the stop.
// Usage: node research/day14_mayank_rules.js
const path = require('path'), E = globalThis.GoldEngine = require(path.join(__dirname, '../big-moves/engine.js')), Y = require(path.join(__dirname, '../big-moves/mayank.js'));
const get = async (interval, days) => (await (await fetch('https://api.hyperliquid.xyz/info', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'candleSnapshot', req: { coin: 'xyz:GOLD', interval, startTime: Date.now() - days * 864e5, endTime: Date.now() } }) })).json()).map((x) => ({ t: x.t / 1000, o: +x.o, h: +x.h, l: +x.l, c: +x.c, v: +x.v })).filter((b) => E.isOpen(b.t));
(async () => {
  const F = { m15: await get('15m', 52), h1: await get('1h', 205) }, from = F.m15[320].t, to = F.m15[F.m15.length - 1].t + 900, P = Y.past(F, from, to, 0.5), d = (t) => new Date(t * 1000).toISOString().slice(0, 16);
  for (const z of P) console.log(d(z.t), z.side > 0 ? 'buy ' : 'sell', z.entry.toFixed(1), 'stop', z.stop.toFixed(1), 'target', z.target.toFixed(1), z.count + ' of 4', z.hit || 'open');
  const X = P.filter((z) => z.hit), won = X.filter((z) => z.hit === 'target').length;
  console.log(JSON.stringify({ from: d(from), to: d(to), signals: P.length, target: won, stop: X.length - won, R: +X.reduce((s, z) => s + z.R, 0).toFixed(2), sells: X.filter((z) => z.side < 0).length, sellsWon: X.filter((z) => z.side < 0 && z.hit === 'target').length }));
})();
