// Market structure as taught in Part 3 of the Wall Street Telugu course: which way the swings go, and what a break means.
// It is only drawn on the main chart. The buy and sell signals have their own code (structure_rule.js), with the same swings on 15m. Closed candles only.
//   Swing: a high or low that is the most extreme of itself and the k candles on each side. Two highs in a row: the higher one stays.
//   Break: a candle closes past the last high or low against the trend. That is a warning, not a new trend.
//   Confirmed: after the break, the next swing holds. Down needs a lower high, up needs a higher low. A close past that old swing ends the break.
// Not his, ours: the numbers in SET. He marks sideways markets and equal highs and lows by eye.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./fakeout.js'));
  else root.GoldStructure = factory(root.GoldFakeout);
})(typeof self !== 'undefined' ? self : this, function (F) {
  'use strict';
  // k: candles on each side of a swing. flat: how far apart, in parts of the range, the last two highs (and lows) of a sideways market may be.
  // same: how far apart, in average candles, two equal highs may be. gap: candles between them, at least
  const SET = { k: (sec) => (sec < 900 ? 4 : 2), flat: 0.3, same: 0.2, gap: 5 };

  function read(B, sec) {
    const k = SET.k(sec), W = F.swings(B, sec, k), Z = []; let hi = null, lo = null, dir = 0, wait = null, since = null, j = 0;
    const size = B.slice(-50).reduce((s, b) => s + b.h - b.l, 0) / Math.min(50, B.length || 1), near = SET.same * size;
    for (const x of B) {
      for (; j < W.length && W[j].at <= x.t; j++) {
        const w = W[j], q = Z[Z.length - 1]; if (q && q.s === w.s) { if ((w.p - q.p) * w.s <= 0) continue; Z.pop(); } Z.push(w); if (w.s > 0) hi = w; else lo = w;
        if (wait && w.s === -wait.s && w.t > wait.t && wait.ref && (w.p - wait.ref.p) * wait.s > 0) { dir = wait.s; since = { broke: wait, swing: w }; wait = null; }
      }
      for (const [s, past, other] of [[1, hi, lo], [-1, lo, hi]]) if (past && (x.c - past.p) * s > 0) { if (dir === s) wait = null; else if (!wait || wait.s !== s) wait = { s, t: x.t, level: past, ref: other }; }
      if (wait && wait.ref && (x.c - wait.ref.p) * wait.s < 0) wait = null;
    }
    const name = (w, i) => { const q = Z[i - 2]; return !q ? '' : Math.abs(w.p - q.p) <= near ? (w.s > 0 ? 'EH' : 'EL') : w.s > 0 ? (w.p > q.p ? 'HH' : 'LH') : w.p > q.p ? 'HL' : 'LL'; };
    const swings = Z.map((w, i) => ({ ...w, name: name(w, i) })), H = Z.filter((w) => w.s > 0).slice(-2), L = Z.filter((w) => w.s < 0).slice(-2), c = B.length ? B[B.length - 1].c : 0;
    let side = null; if (H.length === 2 && L.length === 2) { // the last two highs level, the last two lows level, and price still between them
      const top = Math.max(H[0].p, H[1].p), low = Math.min(L[0].p, L[1].p), room = SET.flat * (top - low), h0 = Math.min(H[0].p, H[1].p), l1 = Math.max(L[0].p, L[1].p);
      const a = H[1].p - H[0].p, b = L[1].p - L[0].p, steps = Math.min(Math.abs(a), Math.abs(b)) > near && a * b > 0; // both going the same way is a trend
      if (!steps && top - h0 <= room && l1 - low <= room && c <= top && c >= low) side = { t: Math.min(H[0].t, L[0].t), top: [h0, top], low: [low, l1] };
    }
    // two highs or lows at the same price that no candle has passed since: many stops sit just past them
    const from = B.length > 300 ? B[B.length - 300].t : -Infinity;
    const equal = [1, -1].map((s) => {
      const V = W.filter((w) => w.s === s && w.t >= from), end = (b) => (s > 0 ? b.h : b.l); let best = null;
      for (let b = V.length - 1; b > 0; b--) for (let a = b - 1; a >= 0 && a > b - 12; a--) {
        const p = s > 0 ? Math.max(V[a].p, V[b].p) : Math.min(V[a].p, V[b].p); if (Math.abs(V[a].p - V[b].p) > near || V[b].t - V[a].t < SET.gap * sec || (best && (p - best.p) * s >= 0)) continue;
        if (!B.some((x) => x.t > V[a].t && (end(x) - p) * s > 0)) best = { s, p, t: V[a].t, t2: V[b].t };
      }
      return best;
    }).filter(Boolean);
    return { state: side ? 'side' : wait ? 'wait' : dir > 0 ? 'up' : dir < 0 ? 'down' : 'none', dir, wait, since, side, swings, equal, hi, lo };
  }
  return { SET, read };
});
