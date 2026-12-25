// The lines on the Prediction page's charts, the same as on the live map: EMA 9 green, EMA 15 red, MA 200 blue.
window.GoldMarks = (function () {
  const E = window.GoldEngine, sma = (B, n) => { let s = 0; return B.map((b, i) => { s += b.c - (i >= n ? B[i - n].c : 0); return i >= n - 1 ? s / n : null; }); };
  return { averages: (B) => [['EMA 9', '#12a150', 2, E.ema(B, 9)], ['EMA 15', '#e0322b', 2, E.ema(B, 15)], ['MA 200', '#1553e0', 4, sma(B, 200)]] };
})();
