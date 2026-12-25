// The 8 checks before a trade, in Naren's order. Every one must be yes, else no trade. The Prediction page, scripts/predict.js and
// research/day18_eight_checks.js run this same file. Checks 1 to 7 are Mayank's rules, read by mayank.js (its SET holds the sizes he never gave).
// Three things are ours, not his: the Week must agree too, the trap is a must (for him it is one more reason), and all of check 8.
(function (root) {
  const E = root.GoldEngine || require('./engine.js'), Y = root.Mayank || require('./mayank.js'), V = root.GoldLevels || require('./levels.js');
  const LOW = 0.1, LOST = 2, COST = 0.5; // ours: a target with less than a 10% chance within a day is too far. The first try, 20% within 4 hours, left 12 trades in 4 years
  // D: { m15, h1 } closed candles known at time t. o.news: time of the next big US news, o.lost: our own calls that hit the stop today,
  // o.range(t): { w, call }, half the height of the expected range and big or quiet. ok: true yes, false no, null not known yet
  function eight(D, t, o = {}) {
    const q = Y.three(D.h1, t); if (!q || D.m15.length < 300) return null;
    const news = o.news != null && o.news > t && o.news - t <= Y.HIS.news, lost = o.lost || 0, out = { t, T: q.T, dir: q.dir, news, lost, ok: [!news && lost < LOST, q.dir !== 0, null, null, null, null, null, null], trade: null, all: false };
    const R = q.dir ? Y.read(D, t) : null; if (!R || !R.leg || R.dir !== q.dir) return out; // without a trend there is nothing more to check
    const s = q.dir, L = R.leg, W = R.why, fresh = !!R.trade && t - R.trade.t < Y.SET.fresh * 900; out.R = R;
    out.ok[2] = W.fib && !R.broken && (L.deep < Y.HIS.over || L.now < Y.HIS.fib[1]); if (!out.ok[2]) return out;
    out.ok[3] = !!R.hit; out.ok[4] = !!W.sweep; out.ok[5] = !!W.close && fresh;
    // the stop goes behind the zone or the end of the pullback, the target is twice as far
    const c = R.c, far = R.hit ? (s < 0 ? Math.max(R.hit.hi, R.top.p) : Math.min(R.hit.lo, R.top.p)) : R.top.p, stop = far - s * Y.SET.buffer * R.a1, risk = (c - stop) * s; out.ok[6] = risk > 0; if (risk <= 0) return out;
    const g = o.range && o.range(t), x = g && g.w ? V.day(Y.HIS.rr * risk / g.w, g.call) : null; out.trade = { side: s, entry: c, stop, target: c + s * Y.HIS.rr * risk, risk, x }; out.ok[7] = x == null ? null : x >= LOW;
    out.all = out.ok.every((k) => k === true); return out;
  }
  // Every call between two times and how it ended. F: { m15, h1, m5 }. One call at a time, one for each pullback, none after 2 stops in a gold day.
  // If one candle touches the stop and the target, it counts as the stop. o.news: sorted times. o.past: the calls saved before `from`. o.need(ok): another rule, for tests
  function replay(F, from, to, o = {}) {
    const need = o.need || ((k) => k.every((x) => x === true)), L = [], old = o.past || [], w = old[old.length - 1]; let busy = w ? w.end || Infinity : 0, seen = w ? w.leg : 0, k = 0; const stops = (d) => old.concat(L).filter((z) => z.hit === 0 && E.goldDay(z.end - 1) === d).length;
    for (const b of F.m15) {
      const t = b.t + 900; if (t <= from || t > to || t < busy || !E.isOpen(t)) continue; const D = Y.cut(F, t); D.h1 = D.h1.slice(-3000); while (o.news && k < o.news.length && o.news[k] <= t) k++;
      const r = eight(D, t, { news: o.news && o.news[k], lost: stops(E.goldDay(t)), range: o.range }); if (o.each) o.each(r); if (!r || !r.trade || !need(r.ok) || r.R.leg.b.t === seen) continue;
      seen = r.R.leg.b.t; const z = { t, leg: seen, ...r.trade, hit: null, end: null }; L.push(z); judge(z, F.m5); busy = z.end || Infinity;
    }
    return L;
  }
  function judge(z, X) { // hit: 1 target, 0 stop. won: in times the risk, after the cost
    let l = 0, h = X.length; while (l < h) { const m = (l + h) >> 1; if (X[m].t < z.t) l = m + 1; else h = m; }
    for (; l < X.length; l++) { const q = X[l], s = z.side; if (s > 0 ? q.l <= z.stop : q.h >= z.stop) z.hit = 0; else if (s > 0 ? q.h >= z.target : q.l <= z.target) z.hit = 1; if (z.hit != null) { z.end = q.t + 300; z.won = +((z.hit ? Y.HIS.rr : -1) - COST / z.risk).toFixed(2); return; } }
  }
  // Big US news from our own files: news/stats.json and news/week.json
  const bigNews = (stats, week) => [...new Set((stats.recent || []).filter((x) => ((stats.stats || {})[x[1]] || {}).imp === 'h').map((x) => x[0]).concat(((week || {}).events || []).filter((e) => e.impact === 'High').map((e) => Date.parse(e.date) / 1000)))].sort((a, b) => a - b);
  const api = { eight, replay, judge, bigNews, LOW, LOST, COST }; if (typeof module === 'object' && module.exports) module.exports = api; root.GoldChecks = api;
})(typeof window !== 'undefined' ? window : globalThis);
