// The signals on the Prediction page. The rule itself is in structure_rule.js: sell the lower high, buy the higher low.
// This file plays them the way the test did, and says in one word where the rule stands now.
//   Entry at the close of the 15 minute signal candle, stop first if one candle hits both, target twice the risk,
//   out after 288 five minute candles, $0.30 cost, one trade at a time. B: closed 5m candles. run: the candle still open.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./structure_rule.js'));
  else root.GoldSignal = factory(root.StructureRule);
})(typeof self !== 'undefined' ? self : this, function (Rule) {
  'use strict';
  const SET = { cost: 0.3, rr: 2, max: 288 };

  function play(B, S, run) {
    const P = run ? B.concat(run) : B, at = new Map(B.map((b, i) => [b.t, i])), calls = []; let busy = -1;
    for (const s of S) {
      const i = at.get(s.time - 300); if (i == null || i <= busy || !(s.risk > 0)) continue;
      const { side, entry, stop, risk } = s, target = entry + side * SET.rr * risk, z = { ...s, t: s.time, bar: s.time - 300, target, r: null, end: null }; let j = i + 1;
      for (; j < P.length && j <= i + SET.max; j++) {
        const x = P[j]; if (side > 0 ? x.l <= stop : x.h >= stop) z.r = -1; else if (side > 0 ? x.h >= target : x.l <= target) z.r = SET.rr; else if (j === i + SET.max && j < B.length) z.r = side * (x.c - entry) / risk;
        if (z.r != null) break;
      }
      if (z.r == null) busy = Infinity; else { z.end = P[j].t; z.net = z.r - SET.cost / risk; busy = j; } calls.push(z);
    }
    return calls;
  }

  // step: none (no structure), wait (price has not come back far enough), ready (the lower high or higher low can form now),
  // touch (price reached the old high or low, so it is not lower or higher any more), done (this pullback already gave its signal)
  function now(S, live) {
    const s = { ...S }, d = s.side; if (!d) return { ...s, step: 'none' };
    for (const x of live) { // candles after the last closed 15m one, so the page moves with the price
      const far = d < 0 ? x.l : x.h, tip = d < 0 ? x.h : x.l; if ((far - s.leg) * d > 0) { s.leg = far; s.pull = null; s.used = false; } else s.pull = s.pull == null ? tip : d < 0 ? Math.max(s.pull, tip) : Math.min(s.pull, tip);
    }
    s.need = s.leg - d * Math.abs(s.guard - s.leg) * Rule.PULLBACK; const p = s.pull;
    s.flip = d < 0 ? Math.min(s.guard, s.high ? s.high.p : Infinity) : Math.max(s.guard, s.low ? s.low.p : -Infinity); // a 15m close past this ends the side
    s.step = p != null && (p - s.guard) * d <= 0 ? 'touch' : s.used ? 'done' : p != null && (p - s.need) * d <= 0 ? 'ready' : 'wait'; return s;
  }

  function read(B, run) {
    const S = Rule.signals(B.map((b) => [b.t, b.o, b.h, b.l, b.c])), calls = play(B, S, run), t = S.state ? S.state.t : 0;
    return { calls, open: calls.find((z) => z.r == null) || null, now: S.state ? now(S.state, B.filter((b) => b.t >= t).concat(run || [])) : { side: 0, step: 'none' } };
  }
  return { SET, play, now, read };
});
