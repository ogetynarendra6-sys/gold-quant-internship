// Vamshhi's market structure as the entry itself: sell the lower high, buy the higher low.
// candles: 5-minute [time, open, high, low, close], time = start of candle in UTC seconds, oldest first.
// Uses closed candles only. The same rule as the five-year test (research/day20_structure_test.js). For the page it also
// returns the level that broke with every signal, and out.state: where the rule stands after the last closed candle.
(function (root) {
  const SWING = 2, PULLBACK = 1 / 3, BODY = 0.5, STOP_GAP = 0.1, AVG = 20;

  function group(candles, seconds) {
    const out = [];
    for (const [t, o, h, l, c] of candles) {
      const k = t - t % seconds, g = out[out.length - 1];
      if (g && g[0] === k) { g[2] = Math.max(g[2], h); g[3] = Math.min(g[3], l); g[4] = c; }
      else out.push([k, o, h, l, c]);
    }
    return out;
  }

  function signals(candles, trigger = 900) {
    if (!candles.length) return [];
    const big = group(candles, 900), small = trigger === 900 ? big : candles;
    const end = candles[candles.length - 1][0] + 300, out = [];
    let side = 0, guard = 0, leg = null, pull = null, used = false, low = null, high = null, broke = null, b = 0;
    for (let i = 0; i < small.length; i++) {
      const [t, o, h, l, c] = small[i], closeTime = t + trigger;
      if (closeTime > end) break;
      // 1. follow the pullback and look for the entry, using the structure known before this candle
      if (side) {
        if (side < 0 ? l < leg : h > leg) {
          leg = side < 0 ? l : h; pull = null; used = false;
        } else {
          const tip = side < 0 ? h : l;
          pull = pull === null ? tip : side < 0 ? Math.max(pull, tip) : Math.min(pull, tip);
          const size = Math.abs(guard - leg), inside = side < 0 ? pull < guard : pull > guard;
          const po = i ? small[i - 1][1] : o, pc = i ? small[i - 1][4] : c;
          const turned = side < 0 ? c < o && c < Math.min(po, pc) : c > o && c > Math.max(po, pc);
          if (!used && i >= AVG && inside && size > 0 && Math.abs(pull - leg) >= PULLBACK * size &&
              turned && Math.abs(c - o) >= BODY * (h - l)) {
            let avg = 0;
            for (let k = i - AVG; k < i; k++) avg += small[k][2] - small[k][3];
            const stop = pull - side * STOP_GAP * (avg / AVG);
            used = true;
            out.push({ time: closeTime, side, entry: c, stop, risk: Math.abs(c - stop), guard, turn: pull, leg, broke });
          }
        }
      }
      // 2. update the 15-minute structure with every 15-minute candle closed by now
      for (; b < big.length && big[b][0] + 900 <= closeTime; b++) {
        const B = big[b], m = b - SWING;
        if (m >= SWING) {
          const near = big.slice(m - SWING, m).concat(big.slice(m + 1, b + 1));
          if (near.every(x => big[m][3] < x[3])) low = [big[m][3], m];
          if (near.every(x => big[m][2] > x[2])) high = [big[m][2], m];
        }
        if ((side < 0 && B[4] > guard) || (side > 0 && B[4] < guard)) side = 0;
        if (low && B[4] < low[0]) {
          const since = big.slice(low[1], b + 1);
          broke = { p: low[0], from: big[low[1]][0], t: B[0] };
          side = -1; guard = Math.max(...since.map(x => x[2])); leg = Math.min(...since.map(x => x[3]));
          pull = null; used = false; low = null;
        } else if (high && B[4] > high[0]) {
          const since = big.slice(high[1], b + 1);
          broke = { p: high[0], from: big[high[1]][0], t: B[0] };
          side = 1; guard = Math.min(...since.map(x => x[3])); leg = Math.max(...since.map(x => x[2]));
          pull = null; used = false; high = null;
        }
      }
    }
    const last = (x) => x && { p: x[0], t: big[x[1]][0] };
    out.state = { side, guard, leg, pull, used, broke, low: last(low), high: last(high), t: b ? big[b - 1][0] + 900 : 0 };
    return out;
  }

  const api = { signals, group, PULLBACK };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.StructureRule = api;
})(typeof window !== "undefined" ? window : globalThis);
