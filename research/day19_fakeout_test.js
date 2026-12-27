// The failed-break model of the Prediction page (big-moves/fakeout.js) on one year of 5 minute gold candles.
// node research/day19_fakeout_test.js spot.csv token.csv   (time,open,high,low,close; time is UTC seconds at the open)
// The candle files are not in this repository. Token candles are used only before the first spot candle.
const fs = require('fs'), path = require('path'), F = require(path.join(__dirname, '../big-moves/fakeout.js'));
const load = (f) => fs.readFileSync(f, 'utf8').trim().split('\n').slice(1).map((l) => l.split(',').map(Number)).map(([t, o, h, l, c]) => ({ t, o, h, l, c }));
const [spot, token] = process.argv.slice(2).map(load), done = (B, all) => F.read(B, null, null, all).calls.filter((z) => z.r != null);
const year = (all) => done(token, all).filter((z) => z.t < spot[0].t).concat(done(spot, all)), Z = year(true), Y = year(false);
const row = (name, L) => { let c = 0, top = 0, fall = 0; for (const z of L) { c += z.net; top = Math.max(top, c); fall = Math.max(fall, top - c); } const w = L.filter((z) => z.net > 0).length; console.log(`${name}: ${L.length} trades, ${w} won (${Math.round(w / L.length * 100)}%), ${c.toFixed(1)}R after $0.30 cost, worst fall ${fall.toFixed(1)}R`); };
row('All', Z); row('Buys', Z.filter((z) => z.side > 0)); row('Sells', Z.filter((z) => z.side < 0));
// The two filters were picked after seeing the results above, so this row is too kind to them
row('With the hours and stop filters', Y); row('  first half', Y.filter((z) => z.t < (Z[0].t + Z[Z.length - 1].t) / 2)); row('  second half', Y.filter((z) => z.t >= (Z[0].t + Z[Z.length - 1].t) / 2));
