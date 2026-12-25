// When a 4-hour prediction is proved wrong, predict again from the price at that moment. The old one stays in the score as wrong.
// Wrong: a 5m candle closes half of the expected range against our side, or, when there was no side, a whole range away.
// We do not simply turn round: on 2023 to 2026 that was right 45% of 646 times. So the new side is what the three trends say then,
// and if they still say the side that has just failed, there is no side until the next 4 hours.
(function (root) {
  const E = root.GoldEngine || require('./engine.js'), Y = root.Mayank || require('./mayank.js'), V = root.GoldLevels || require('./levels.js');
  const HALF = 0.5, WIDE = 1.4, LEFT = 3600; // WIDE: price is faster after a miss, so the new range is wider. With less than an hour left there is no new one
  const from = (B, t) => { let l = 0, h = B.length; while (l < h) { const m = (l + h) >> 1; if (B[m].t < t) l = m + 1; else h = m; } return l; };
  // b: the saved prediction, X: closed 5m candles, H: 1H candles (later ones are cut away). Null while it is not proved wrong
  function again(b, X, H) {
    let i = from(X, Math.ceil(b.made / 300) * 300); for (; i < X.length && X[i].t < b.e; i++) { const m = X[i].c - b.c; if (b.d ? m * b.d <= -HALF * b.w : Math.abs(m) >= b.w) break; }
    if (i >= X.length || X[i].t >= b.e) return null; const t = X[i].t + 300, c = X[i].c, out = { t, c: +c.toFixed(1) }; if (b.e - t < LEFT) return out;
    const q = Y.three(H.slice(0, from(H, t - 3599)), t); if (!q) return out; const w = WIDE * b.w * Math.sqrt((b.e - t) / 14400), d = q.dir === b.d ? 0 : q.dir;
    return { ...out, T: q.T, d, to: +(c + d * HALF * w).toFixed(1), w: +w.toFixed(1), lv: V.levels(X.slice(0, i + 1), t, c, w, b.m ? b.m.d : 0) };
  }
  // The result of the new one, once its 4 hours are over
  function judge(n, X, e) {
    const L = X.slice(from(X, n.t), from(X, e)); if (!n.w || !L.length) return; const c = L[L.length - 1].c, hi = Math.max(...L.map((x) => x.h)), lo = Math.min(...L.map((x) => x.l)); for (const l of n.lv) l.hit = (l.s > 0 ? hi >= l.p : lo <= l.p) ? 1 : 0;
    n.out = { c: +c.toFixed(1), hit: n.d ? ((c - n.c) * n.d > 0 ? 1 : 0) : null, box: hi <= n.c + n.w && lo >= n.c - n.w ? 1 : 0 };
  }
  const api = { again, judge }; if (typeof module === 'object' && module.exports) module.exports = api; root.GoldAgain = api;
})(typeof window !== 'undefined' ? window : globalThis);
