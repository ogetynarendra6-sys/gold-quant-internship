// The rule for each part of the day. No page code here, so the test and the page run the same steps.
//   Asia   3 hours from the Shanghai open (01:00 UTC). Box = high and low of the first 30 minutes. The first 5m close outside it is
//          the entry, but only when it goes against the move from gold's daily open (6 PM New York) to the Shanghai open.
//          Stop 1.5 times the usual 15m candle, target 3 times the stop, out after 6 hours. Skipped on Sunday evening.
//   US     3 hours from 8:00 New York. To watch only: is price near the edge of its last 12 hours, with the 1H 200 on the same side?
//   Other  no rule held up in the tests, so the answer is to wait.
(function (root) {
  const HOUR = 3600, BOX = 1800, WINDOW = 3 * HOUR, HOLD = 6 * HOUR, STOP = 1.5, REWARD = 3;
  // m5: closed 5m candles in market hours. E: GoldEngine, for the gold day and daylight saving
  function times(day, E) { const open = E.dayStart(day), us = day * 86400 + 8 * HOUR; return { open, asia: day * 86400 + HOUR, us: us - E.nyOffset(us + 5 * HOUR) }; }
  function mode(t, E) {
    const day = E.goldDay(t), T = times(day, E);
    return { day, ...T, k: t >= T.asia && t < T.asia + WINDOW ? 'asia' : t >= T.us && t < T.us + WINDOW ? 'us' : 'other' };
  }
  function atr(m5) { let e = 0, w = 0; const a = 1 / 42; return m5.map((b, i) => { const p = i ? m5[i - 1].c : b.o, tr = Math.max(b.h, p) - Math.min(b.l, p); e = e * (1 - a) + tr; w = w * (1 - a) + 1; return e / w * Math.sqrt(3); }); }
  // Everything known about one evening. bars: the closed candles of that gold day. A: their usual 15m candle
  function evening(bars, A, day, E) {
    const T = times(day, E), pre = bars.filter((b) => b.t < T.asia), box = bars.filter((b) => b.t >= T.asia && b.t < T.asia + BOX), x = { day, ...T, skip: E.goldWeekday(T.asia) === 1, drift: 0, box: null, broke: 0, trade: null };
    if (pre.length) { x.from = pre[0].o; x.to = pre[pre.length - 1].c; x.drift = Math.sign(x.to - x.from); }
    if (!box.length) return x;
    x.box = { hi: Math.max(...box.map((b) => b.h)), lo: Math.min(...box.map((b) => b.l)), done: box[box.length - 1].t + 300 >= T.asia + BOX };
    const i = bars.findIndex((b) => b.t >= T.asia + BOX && b.t + 300 <= T.asia + WINDOW && (b.c > x.box.hi || b.c < x.box.lo)); if (i < 0) return x;
    const d = bars[i].c > x.box.hi ? 1 : -1, next = bars[i + 1]; x.broke = d; x.brokeAt = bars[i].t + 300;
    if (x.skip || !x.drift || d !== -x.drift || box.length < 4 || (next && next.t - bars[i].t > 900)) return x;
    const entry = next ? next.o : bars[i].c, risk = STOP * A[i], z = x.trade = { side: d, t: bars[i].t + 300, entry, risk, stop: entry - d * risk, target: entry + d * REWARD * risk, open: true };
    for (const b of bars.slice(i + 1)) { // if a candle touches both, the stop counts
      const lost = d > 0 ? b.l <= z.stop : b.h >= z.stop, won = d > 0 ? b.h >= z.target : b.l <= z.target, late = b.t + 300 - z.t >= HOLD;
      if (lost || won || late) { z.open = false; z.end = b.t + 300; z.exit = lost ? z.stop : won ? z.target : b.c; z.hit = lost ? 'stop' : won ? 'target' : 'time'; z.R = d * (z.exit - z.entry) / risk; break; }
    }
    return x;
  }
  function evenings(m5, E) {
    const A = atr(m5), G = new Map(); m5.forEach((b, i) => { const d = E.goldDay(b.t); let g = G.get(d); if (!g) G.set(d, g = [[], []]); g[0].push(b); g[1].push(A[i]); });
    const days = [...G.keys()]; return days.map((d) => evening(...G.get(d), d, E)).filter((x, i) => i || (G.get(x.day)[0][0].t - x.open < 1800)); // the oldest day may start in the middle
  }
  // Before the US hours: where is price inside its last 12 hours? side is set only when the 1H trend agrees
  function usLook(m5, h1Side, t, E) {
    const T = mode(t, E), end = Math.min(t, T.us), W = m5.filter((b) => b.t + 300 <= end && b.t >= end - 12 * HOUR); if (W.length < 72) return null;
    const hi = Math.max(...W.map((b) => b.h)), lo = Math.min(...W.map((b) => b.l)), p = W[W.length - 1].c, pos = (p - lo) / (hi - lo), edge = pos > 0.75 ? 1 : pos < 0.25 ? -1 : 0;
    return { hi, lo, pos, edge, side: edge && edge === h1Side ? edge : 0 };
  }
  const api = { times, mode, atr, evening, evenings, usLook, HOUR, BOX, WINDOW, HOLD, REWARD };
  if (typeof module !== 'undefined') module.exports = api; else root.DayRule = api;
})(typeof window !== 'undefined' ? window : globalThis);
