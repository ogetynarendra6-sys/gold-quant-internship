// Day 18: the 8 checks of the Prediction page (big-moves/checks.js) at every 15 minute close, 2023 to 2026. A trade only when all 8 are yes.
// Prices: PAX Gold on Binance, the longest free 5 minute history (a gold token, so some candles differ a little from spot). Cost: $0.50 a trade.
// Entry at that close, stop and target 1:2 as shown on the page. A trade is closed early when Week, Day and 4H no longer agree on its side. One trade at a time, one for each pullback, no new one after 2 stops in a day.
// If one candle touches stop and target, it counts as the stop. News is checked from the day our calendar starts. Only check 8 was changed after a first run: 20% within 4 hours
// left 12 trades (4 reached the target), because these trades last about 15 hours. Without check 8 the result is about the same, see the last line.
// Usage: node research/day18_eight_checks.js [first year] [last year] [saved candles.json]
const fs = require('fs'), path = require('path'), B = path.join(__dirname, '../big-moves'), E = globalThis.GoldEngine = require(B + '/engine.js'), Y = globalThis.Mayank = require(B + '/mayank.js'), Z = require(B + '/size.js'), C = require(B + '/checks.js');
const [y0, y1, file] = [+process.argv[2] || 2023, +process.argv[3] || 2026, process.argv[4]], at = (X, t) => { let l = 0, h = X.length; while (l < h) { const m = (l + h) >> 1; if (X[m].t < t) l = m + 1; else h = m; } return l; };
async function candles(a, b) {
  if (file) return JSON.parse(fs.readFileSync(file)).filter((x) => x[0] >= a && x[0] < b); const T = [], out = []; for (let t = a; t < Math.min(b, Date.now() / 1000); t += 300000) T.push(t);
  const one = async (t) => (await (await fetch(`https://data-api.binance.vision/api/v3/klines?symbol=PAXGUSDT&interval=5m&limit=1000&startTime=${t * 1000}&endTime=${(t + 300000) * 1000 - 1}`)).json()).map((x) => [x[0] / 1000, +x[1], +x[2], +x[3], +x[4]]);
  for (let i = 0; i < T.length; i += 8) out.push(...(await Promise.all(T.slice(i, i + 8).map(one))).flat()); return out;
}
(async () => {
  const from = Date.UTC(y0, 0, 1) / 1000, X = (await candles(from - 130 * 86400, Date.UTC(y1 + 1, 0, 1) / 1000)).map((x) => ({ t: x[0], o: x[1], h: x[2], l: x[3], c: x[4], v: 1 })).filter((b) => E.isOpen(b.t)), F = { m15: E.resample(X, 900), h1: E.resample(X, 3600) };
  const news = C.bigNews(JSON.parse(fs.readFileSync(B + '/news/stats.json'))), far = {}, reach = {}, size = {}; F.m5 = X; // the expected range: the reach that held 8 times out of 10 at the same hours
  for (let d = E.goldDay(X[0].t) + 1; d <= E.goldDay(X[X.length - 1].t); d++) for (let k = 0; k < 6; k++) { const t = E.dayStart(d) + k * 14400, i = at(X, t), V = X.slice(i, at(X, Math.min(t + 14400, E.sessions(d).close))); if (V.length < 24 || !i) continue; const c = X[i - 1].c, P = (far[k] = far[k] || []), S = P.slice(-60).sort((a, b) => a - b); if (S.length >= 40) reach[t] = S[Math.floor(0.8 * S.length)] * c; P.push(Math.max(...V.map((b) => Math.max(b.h - c, c - b.l))) / c); }
  const range = (t) => { const d = E.dayStart(E.goldDay(t)), t0 = d + Math.floor((t - d) / 14400) * 14400; if (!(t0 in size)) { const i = at(F.h1, t0 - 3599), z = i ? Z.size(F.h1.slice(Math.max(0, i - 3000), i), t0, F.h1[i - 1].c) : null; size[t0] = z ? z.call : 0; } return { w: reach[t0], call: size[t0] }; };
  const RUN = { 'All 8': null, 'Without the trap (5)': (k) => k.every((x, i) => x || i === 4), 'Without the target check (8)': (k) => k.every((x, i) => x || i === 7) }, pass = Array(8).fill(0), trades = {}; let all = 0;
  const each = (r) => { if (!r) return; all++; for (let i = 0; i < 8 && r.ok[i] === true; i++) pass[i]++; };
  for (const n in RUN) trades[n] = C.replay(F, from, Date.UTC(y1 + 1, 0, 1) / 1000, { news, range, need: RUN[n] || undefined, each: RUN[n] ? undefined : each }).filter((z) => z.hit != null).map((z) => ({ t: z.t, side: z.side, hit: z.hit, won: z.won, x: +z.x.toFixed(3), hours: +((z.end - z.t) / 3600).toFixed(1) }));
  if (process.env.JSON_OUT) return console.log(JSON.stringify({ all, pass, trades })); console.log('15m closes', all, '| still yes after check 1 to 8:', pass.join(', '), '| news known from', new Date(news[0] * 1000).toISOString().slice(0, 10));
  for (const n in trades) { const L = trades[n], k = (h) => L.filter((z) => z.hit === h).length; console.log(n.padEnd(30), `${L.length} trades, ${k(1)} reached the target, ${k(0)} the stop, ${k(2)} closed when the trends changed, after costs ${L.reduce((a, z) => a + z.won, 0).toFixed(1)} times the risk`); }
})();
