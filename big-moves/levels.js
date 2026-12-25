// The price levels near gold and the chance that price reaches each one before the 4 hours end.
// The chance comes from the distance, measured in the range we expect (w), and from the big or quiet call. The kind of level does not matter:
// in research/day17_price_levels.js price reached made-up prices at the same distance just as often, and turned there just as often.
// Fitted on spot gold 2019 to 2022 and checked on 2023 to 2026. Do not edit the numbers by hand.
(function (root) {
  const E = root.GoldEngine || require('./engine.js'), NEAR = 0.08, FAR = 1.5;
  const chance = (x, call) => 1 / (1 + Math.exp(-(-1.1033 - 1.0388 * x - 0.1868 * x * x - 1.2771 * Math.log(x) + (call > 0 ? 0.6347 : call < 0 ? -0.2601 : 0))));
  // The same chance for the next full day of trading (23 hours). Fitted and checked on the same years: said 8, 27, 50, 68, 83%, reached 7, 27, 50, 66, 81%
  const day1 = (d, call) => { const x = Math.min(d, 10); return 1 / (1 + Math.exp(-(0.4372 - 0.5786 * x + 0.0291 * x * x - 1.0485 * Math.log(x) + (call > 0 ? 0.5399 : call < 0 ? -0.1409 : 0)))); };
  // X: closed 5m candles up to time t, at least from the start of last week. c price, w half height of the range, call from size.js
  function levels(X, t, c, w, call) {
    const day = E.goldDay(t), week = (d) => Math.floor((d + 3) / 7), S = E.sessions(day), L = [], D = new Map(); if (!X.length) return L;
    const put = (name, B) => { if (B.length) L.push([`${name} high`, Math.max(...B.map((b) => b.h))], [`${name} low`, Math.min(...B.map((b) => b.l))]); };
    for (const b of X) { if (b.t >= t) break; const d = E.goldDay(b.t); if (!D.has(d)) D.set(d, []); D.get(d).push(b); }
    const past = [...D.keys()].filter((d) => d < day), last = past.filter((d) => week(d) === week(day) - 1); if (past.length) put('Yesterday', D.get(past[past.length - 1]));
    if (E.goldDay(X[0].t) <= last[0] && last.length > 3) put('Last week', last.flatMap((d) => D.get(d)));
    if (t >= S.asia[1]) put('Asia', D.get(day) ? D.get(day).filter((b) => b.t >= S.asia[0] && b.t < S.asia[1]) : []);
    put('Last 4 hours', X.filter((b) => b.t >= t - 14400 && b.t < t)); L.push(['Round number', Math.ceil(c / 50) * 50], ['Round number', Math.floor(c / 50) * 50]);
    const out = []; for (const s of [1, -1]) {
      const side = L.filter(([, p]) => (p - c) * s > NEAR * w && (p - c) * s <= FAR * w).sort((a, b) => (a[1] - b[1]) * s), M = [];
      for (const [n, p] of side) { const z = M[M.length - 1]; if (z && Math.abs(p - z.p) < NEAR * w) { if (!z.n.includes(n)) z.n.push(n); } else M.push({ n: [n], p }); } // two names at almost one price are one level
      out.push(...M.slice(0, 3).map((z) => ({ n: z.n.join(', '), p: +z.p.toFixed(1), s, x: +chance(Math.abs(z.p - c) / w, call).toFixed(2) })));
    }
    return out;
  }
  if (typeof module === 'object' && module.exports) module.exports = { levels, chance, day: day1 }; root.GoldLevels = { levels, chance, day: day1 };
})(typeof window !== 'undefined' ? window : globalThis);
