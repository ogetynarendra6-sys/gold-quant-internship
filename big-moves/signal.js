// The signals on the Prediction page. The rule itself is in structure_rule.js: sell the lower high, buy the higher low.
// This file only picks its settings and says in one word where the rule stands now.
//   big: the chart that gives the side, in seconds (3600 is 1 hour, 900 is 15 minutes). entry: the candle that gives the entry.
//   There is no fixed target. The stop follows every new lower high (sell) or higher low (buy). $0.30 cost, one trade at a time.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./structure_rule.js'));
  else root.GoldSignal = factory(root.StructureRule);
})(typeof self !== 'undefined' ? self : this, function (Rule) {
  'use strict';
  const SET = { big: 3600, entry: 300 };
  const row = (b) => [b.t, b.o, b.h, b.l, b.c];

  // step: none (no structure), wait (price has not come back far enough), ready (the lower high or higher low can form now),
  // touch (price reached the old high or low, so it is not lower or higher any more), done (this pullback already gave its signal)
  function now(S, live) {
    const s = { ...S }, d = s.side; if (!d) return { ...s, step: 'none' };
    if (live) { // the candle still open, so the page moves with the price
      const far = d < 0 ? live.l : live.h, tip = d < 0 ? live.h : live.l; if ((far - s.leg) * d > 0) { s.leg = far; s.pull = null; s.used = false; } else s.pull = s.pull == null ? tip : d < 0 ? Math.max(s.pull, tip) : Math.min(s.pull, tip);
    }
    s.need = s.leg - d * Math.abs(s.guard - s.leg) * Rule.PULLBACK; const p = s.pull;
    s.flip = d < 0 ? Math.min(s.guard, s.high ? s.high.p : Infinity) : Math.max(s.guard, s.low ? s.low.p : -Infinity); // a close past this ends the side
    s.step = p != null && (p - s.guard) * d <= 0 ? 'touch' : s.used ? 'done' : p != null && (p - s.need) * d <= 0 ? 'ready' : 'wait'; return s;
  }

  // B: closed 5m candles, two weeks or so. run: the candle still open.
  // A call: t entry time, bar the entry candle, stop the first stop, stops every move of it, last the stop now, end, exit, r the result in times the risk
  function read(B, run) {
    const T = B.length ? Rule.trades(B.map(row), SET.entry, SET.big, 0, 'trail', run ? row(run) : null) : [], S = T.state;
    const calls = T.map((z) => ({ ...z, t: z.time, bar: z.time - SET.entry, last: z.stops[z.stops.length - 1][1], end: z.exit_time, r: z.result }));
    return { calls, open: calls.find((z) => z.r == null) || null, now: S ? now(S, run) : { side: 0, step: 'none' } };
  }
  return { SET, now, read };
});
