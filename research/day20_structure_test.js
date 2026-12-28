// Day 20: Vamshhi's market structure as the entry itself. Sell the lower high, buy the higher low, no fixed target (big-moves/structure_rule.js).
// Plays the page's own code on a file of 5 minute gold candles and prints every year, so the page and the test are the same thing.
// Run: node research/day20_structure_test.js candles.json [trades.csv]
//   candles.json: [[time, open, high, low, close], ...], oldest first, weekends removed. trades.csv: an earlier trade list to compare with.
// The candles are not in this repository, because the licence of the source was not checked.
const fs = require('fs'), G = require('../big-moves/signal.js');
const B = JSON.parse(fs.readFileSync(process.argv[2])).map(([t, o, h, l, c]) => ({ t, o, h, l, c })), T = G.read(B).calls.filter((z) => z.r != null);
const show = (name, L) => {
  let sum = 0, top = 0, fall = 0, run = 0, worst = 0; for (const z of L) { sum += z.r; top = Math.max(top, sum); fall = Math.max(fall, top - sum); run = z.r > 0 ? 0 : run + 1; worst = Math.max(worst, run); }
  console.log(`${name.padEnd(12)} ${String(L.length).padStart(5)} trades  ${Math.round(100 * L.filter((z) => z.r > 0).length / L.length)}% won  ${sum.toFixed(1)}R  ${(sum / L.length).toFixed(3)}R each  worst fall ${fall.toFixed(1)}R  most losses in a row ${worst}`);
};
const end = Date.UTC(2026, 11, 28) / 1000, year = 365.25 * 86400; show('All', T);
for (let k = 5; k > 0; k--) show(`To Dec ${2027 - k}`, T.filter((z) => z.t >= end - k * year && (k === 1 || z.t < end - (k - 1) * year)));
if (process.argv[3]) {
  const old = fs.readFileSync(process.argv[3], 'utf8').trim().split('\n').slice(1).map((x) => x.split(',').map(Number));
  const bad = old.filter((x, i) => { const z = T[i]; return !z || z.t !== x[0] || z.side !== x[1] || Math.abs(z.stop - x[3]) > 0.011 || z.end !== x[6] || Math.abs(z.r - x[8]) > 0.0011; });
  console.log(`Compared with ${old.length} saved trades: ${T.length} here, ${bad.length} different`); if (bad.length) console.log(bad.slice(0, 3));
}
