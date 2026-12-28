// Vamshhi's market structure as the entry itself: sell the lower high, buy the higher low.
// candles: 5-minute [time, open, high, low, close], time = start of candle in UTC seconds, oldest first.
// signals() gives the entries, trades() also follows each trade to its exit, one trade at a time.
// There is no fixed target: the stop follows each new lower high (sell) or higher low (buy).
// Closed candles only. The same rule as the five-year test (research/day20_structure_test.js). Added for the page, without
// changing any trade: the level that broke (broke), where the rule stands now (signals().state), and live, the candle still open,
// which can end a trade but never start one.
(function (root) {
  const SWING = 2, PULLBACK = 1 / 3, BODY = 0.5, STOP_GAP = 0.1, AVG = 20, COST = 0.30;

  function group(candles, seconds) {
    const out = [];
    for (const [t, o, h, l, c] of candles) {
      const k = t - t % seconds, g = out[out.length - 1];
      if (g && g[0] === k) { g[2] = Math.max(g[2], h); g[3] = Math.min(g[3], l); g[4] = c; }
      else out.push([k, o, h, l, c]);
    }
    return out;
  }

  // trigger: seconds of the entry candle; structure: seconds of the chart that gives the side;
  // trap: if above 0, the pullback needs a candle against us at least this many average ranges long.
  function signals(candles, trigger = 300, structure = 900, trap = 0) {
    if (!candles.length) return [];
    const big = group(candles, structure), small = group(candles, trigger);
    const end = candles[candles.length - 1][0] + 300, out = [];
    let side = 0, guard = 0, leg = null, pull = null, used = false, heavy = false, low = null, high = null, broke = null, b = 0;
    for (let i = 0; i < small.length; i++) {
      const [t, o, h, l, c] = small[i], closeTime = t + trigger;
      if (closeTime > end) break;
      // 1. follow the pullback and look for the entry, using the structure known before this candle
      if (side) {
        if (side < 0 ? l < leg : h > leg) {
          leg = side < 0 ? l : h; pull = null; used = false; heavy = false;
        } else {
          const tip = side < 0 ? h : l;
          pull = pull === null ? tip : side < 0 ? Math.max(pull, tip) : Math.min(pull, tip);
          if (trap && i >= AVG && (c - o) * side < 0) {
            let sum = 0;
            for (let k = i - AVG; k < i; k++) sum += small[k][2] - small[k][3];
            if (h - l >= trap * sum / AVG) heavy = true;
          }
          const size = Math.abs(guard - leg), inside = side < 0 ? pull < guard : pull > guard;
          const po = i ? small[i - 1][1] : o, pc = i ? small[i - 1][4] : c;
          const turned = side < 0 ? c < o && c < Math.min(po, pc) : c > o && c > Math.max(po, pc);
          if (!used && (heavy || !trap) && i >= AVG && inside && size > 0 && Math.abs(pull - leg) >= PULLBACK * size &&
              turned && Math.abs(c - o) >= BODY * (h - l)) {
            let avg = 0;
            for (let k = i - AVG; k < i; k++) avg += small[k][2] - small[k][3];
            const stop = pull - side * STOP_GAP * (avg / AVG);
            used = true;
            out.push({ time: closeTime, side, entry: c, stop, risk: Math.abs(c - stop), guard, turn: pull, leg, broke });
          }
        }
      }
      // 2. update the structure with every structure candle closed by now
      for (; b < big.length && big[b][0] + structure <= closeTime; b++) {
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
          pull = null; used = false; heavy = false; low = null;
        } else if (high && B[4] > high[0]) {
          const since = big.slice(high[1], b + 1);
          broke = { p: high[0], from: big[high[1]][0], t: B[0] };
          side = 1; guard = Math.min(...since.map(x => x[3])); leg = Math.max(...since.map(x => x[2]));
          pull = null; used = false; heavy = false; high = null;
        }
      }
    }
    const last = x => x && { p: x[0], t: big[x[1]][0] };
    out.state = { side, guard, leg, pull, used, broke, low: last(low), high: last(high) };
    return out;
  }

  // Confirmed swings: { known, at, kind, price }
  function swings(candles, structure = 900) {
    const big = group(candles, structure), end = candles[candles.length - 1][0] + 300, out = [];
    for (let m = SWING; m < big.length - SWING; m++) {
      const known = big[m + SWING][0] + structure;
      if (known > end) break;
      const near = big.slice(m - SWING, m).concat(big.slice(m + 1, m + SWING + 1));
      if (near.every(x => big[m][2] > x[2])) out.push({ known, at: big[m][0], kind: "high", price: big[m][2] });
      if (near.every(x => big[m][3] < x[3])) out.push({ known, at: big[m][0], kind: "low", price: big[m][3] });
    }
    return out;
  }

  // target: "trail" (main) or "leg" (leave at the last low / high of the move).
  // An open trade comes last, with exit_time, exit and result null. stops = [time, stop] each time it moved.
  function trades(candles, trigger = 300, structure = 900, trap = 0, target = "trail", live = null) {
    if (!candles.length) return [];
    const turn = swings(candles, structure), out = [], found = signals(candles, trigger, structure, trap);
    const play = live ? candles.concat([live]) : candles;
    let free = 0, i = 0, w = 0;
    for (const s of found) {
      if (s.time < free || s.risk <= 0) continue;
      const d = s.side, gap = Math.abs(s.turn - s.stop);
      if (target === "leg" && (s.leg - s.entry) * d <= 0) continue;
      while (i < play.length && play[i][0] < s.time) i++;
      while (w < turn.length && turn[w].known <= s.time) w++;
      let stop = s.stop, done = null, price = null, v = w;
      const stops = [[s.time, stop]];
      for (let k = i; k < play.length && done === null; k++) {
        const [t, o, h, l] = play[k];
        for (; target === "trail" && v < turn.length && turn[v].known <= t; v++) {
          const q = turn[v], next = q.price - d * gap;
          if (q.at >= s.time && q.kind === (d > 0 ? "low" : "high") && (next - stop) * d > 0) {
            stop = next;
            stops.push([q.known, stop]);
          }
        }
        if ((o - stop) * d <= 0) { done = t; price = o; }
        else if (d > 0 ? l <= stop : h >= stop) { done = t + 300; price = stop; }
        else if (target === "leg" && (d > 0 ? h >= s.leg : l <= s.leg)) { done = t + 300; price = s.leg; }
      }
      out.push({ ...s, stops, exit_time: done, exit: price,
                 result: done === null ? null : ((price - s.entry) * d - COST) / s.risk });
      if (done === null) break;
      free = done;
    }
    out.state = found.state;
    return out;
  }

  const api = { signals, swings, trades, group, PULLBACK };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.StructureRule = api;
})(typeof window !== "undefined" ? window : globalThis);
