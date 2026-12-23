// Day 13: can a call BEFORE US news tell gold's direction? Walks through 17 months of releases in order. Every call uses only what was known then,
// and the signs learn after each result, exactly as on the page. Writes the starting memory to big-moves/news/news-calls.json (only with --seed).
// Usage: node research/day13_news_call_test.js <gold hourly json> <dollar index hourly json> [--seed]   (Yahoo chart files for GC=F and DX-Y.NYB)
const fs = require('fs'), path = require('path'), N = require('../big-moves/newscall.js'), E = require('../big-moves/engine.js');
const B = path.join(__dirname, '../big-moves'), J = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const yahoo = (f) => { const r = J(f).chart.result[0], c = r.indicators.quote[0].close; return r.timestamp.map((t, i) => ({ t: t - (t % 3600), c: c[i] })).filter((x) => x.c); };
const gold = yahoo(process.argv[2]), usd = yahoo(process.argv[3]), S = J(path.join(B, 'news/stats.json')), imp = J(path.join(B, 'live-stats.json')).impact;
const G = new Map(), last = {};
for (const [t, fam, score, g30, , text] of S.recent) {
  const m = text.match(/^(.*?) (-?[\d.,]+[%KMB]*) vs (-?[\d.,]+[%KMB]*)$/), title = m && m[1]; if (!G.has(t)) G.set(t, []);
  G.get(t).push({ fam, score, g30, items: m ? [{ title, forecast: m[3], previous: last[title] }] : [] }); if (m) last[title] = m[2];
}
const BLS = ['NFP', 'CPI', 'PPI', 'JOLTS'], learn = {}, mem = {}, R = [], size = (f) => (imp[f] ? imp[f].x : 0);
for (const [t, L] of [...G].sort((a, b) => a[0] - b[0])) {
  const x = L.reduce((a, b) => (size(b.fam) > size(a.fam) ? b : a)), at = (H) => H.filter((b) => b.t > t - 12 * 86400 && b.t < t), g = at(gold), u = at(usd);
  const s = N.signs({ t, fam: x.fam, items: x.items }, g, u, mem), c = N.decide(s, learn);
  R.push({ t, fam: x.fam, d: c.d, p: c.p, s, out: Math.sign(x.g30), g30: x.g30 }); N.learnFrom(s, x.g30, learn);
  for (const y of L) N.remember(mem, y.fam, t, y.g30, BLS.includes(y.fam) ? y.score : null);
}
const rate = (L) => { const q = L.filter((r) => r.d && r.out), k = q.filter((r) => r.d === r.out).length; return `${k} of ${q.length} (${(k / q.length * 100).toFixed(1)}%)`; };
const test = R.slice(60);
console.log('releases', R.length, 'tested after the first 60:', rate(test), 'no call', test.filter((r) => !r.d).length);
console.log('first half', rate(test.slice(0, test.length >> 1)), 'second half', rate(test.slice(test.length >> 1)), 'p>=55', rate(test.filter((r) => r.p >= 55)), 'big kinds', rate(test.filter((r) => size(r.fam) >= 1.4)));
console.log('always up', test.filter((r) => r.out > 0).length, 'of', test.filter((r) => r.out).length); console.log('each sign', JSON.stringify(learn));
const red = test.filter((r) => S.stats[r.fam] && S.stats[r.fam].imp === 'h'); console.log('high impact kinds only', rate(red));
const fams = {}; for (const r of test) if (r.d && r.out) { const f = fams[r.fam] || (fams[r.fam] = [0, 0]); f[1]++; if (r.d === r.out) f[0]++; } console.log(JSON.stringify(fams));
if (process.argv.includes('--seed')) {
  const q = test.filter((r) => r.d && r.out), day = (t) => new Date(t * 1000).toISOString().slice(0, 10);
  fs.writeFileSync(path.join(B, 'news/news-calls.json'), JSON.stringify({ test: { ok: q.filter((r) => r.d === r.out).length, n: q.length, red: [red.filter((r) => r.d && r.out && r.d === r.out).length, red.filter((r) => r.d && r.out).length], from: day(test[0].t), to: day(test[test.length - 1].t) }, learn, mem, done: R.slice(-80).map((r) => r.t), calls: [] }) + '\n');
}
