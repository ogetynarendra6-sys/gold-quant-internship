// The failed-break model of the Prediction page (big-moves/fakeout.js) on one year of 5 minute gold candles.
// node research/day19_fakeout_test.js spot.csv token.csv [older.csv]   (time,open,high,low,close; time is UTC seconds at the open)
// older.csv: Dec 2023 to Dec 2025, PAXGUSDT from Binance without the weekends. The rules were made before we looked at it.
// The candle files are not in this repository. Token candles are used only before the first spot candle.
const fs = require('fs'), path = require('path'), F = require(path.join(__dirname, '../big-moves/fakeout.js'));
const load = (f) => fs.readFileSync(f, 'utf8').trim().split('\n').slice(1).map((l) => l.split(',').map(Number)).map(([t, o, h, l, c]) => ({ t, o, h, l, c }));
const [spot, token, older] = process.argv.slice(2).map(load), done = (B) => F.read(B).calls.filter((z) => z.r != null);
const Z = done(token).filter((z) => z.t < spot[0].t).concat(done(spot));
const row = (name, L) => { let c = 0, top = 0, fall = 0; for (const z of L) { c += z.net; top = Math.max(top, c); fall = Math.max(fall, top - c); } const w = L.filter((z) => z.net > 0).length; console.log(`${name}: ${L.length} trades, ${w} won (${Math.round(w / L.length * 100)}%), ${c.toFixed(1)}R after $0.30 cost, worst fall ${fall.toFixed(1)}R`); };
row('All', Z); row('Buys', Z.filter((z) => z.side > 0)); row('Sells', Z.filter((z) => z.side < 0));
if (older) { const O = done(older); row('Two older years', O); row('  Buys', O.filter((z) => z.side > 0)); row('  Sells', O.filter((z) => z.side < 0)); row('Three years', O.concat(Z)); }
