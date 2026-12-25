// Will the next 4 hours move more or less than usual? Our own idea, not Mayank's. It says nothing about up or down.
// Usual: the middle high-to-low distance of the same hours on the last 20 days. Gold's speed comes in waves, so four numbers are enough:
// how big the last block was against its usual, the same hours yesterday, the last 6 blocks and the last 30 blocks.
// Fitted once on spot gold 2019 to 2025 and checked on 2026 (research/day16_move_size.py). Do not edit the numbers by hand.
(function (root) {
  const E = root.GoldEngine || require('./engine.js'), W = [0.575, 0.0835, 0.9591, 1.3007], C0 = -0.0966, SURE = 0.6;
  // Finished blocks from 1H candles, oldest first: k which block of the day, r high to low in parts of the price, q its log size against the usual
  function blocks(h1, t) {
    const M = new Map(); for (const b of h1) { if (b.t + 3600 > t) break; const d = E.goldDay(b.t), k = Math.floor((b.t - E.dayStart(d)) / 14400), id = d * 6 + k, x = M.get(id); if (!x) M.set(id, { k, n: 1, o: b.o, h: b.h, l: b.l }); else { x.n++; x.h = Math.max(x.h, b.h); x.l = Math.min(x.l, b.l); } }
    const L = [...M.values()].filter((x) => x.n >= (x.k === 5 ? 3 : 4)), past = [[], [], [], [], [], []]; for (const x of L) { x.r = (x.h - x.l) / x.o; x.u = mid(past[x.k]); if (x.u) x.q = Math.log(x.r / x.u); past[x.k].push(x.r); } return { L: L.filter((x) => x.q != null && isFinite(x.q)), past };
  }
  const mid = (P) => { const S = P.slice(-20).sort((a, b) => a - b), n = S.length; return n < 15 ? null : n % 2 ? S[n >> 1] : (S[n / 2 - 1] + S[n / 2]) / 2; };
  // For the block that starts at t. p: chance of more than usual, usual: high to low in dollars, call: 1 big, -1 quiet, 0 no call
  function size(h1, t, price) {
    const { L, past } = blocks(h1, t), k = Math.floor((t - E.dayStart(E.goldDay(t))) / 14400), u = mid(past[k] || []), same = L.filter((x) => x.k === k).pop(); if (!u || !same || L.length < 30) return null;
    const avg = (n) => L.slice(-n).reduce((s, x) => s + x.q, 0) / n, z = C0 + W[0] * L[L.length - 1].q + W[1] * same.q + W[2] * avg(6) + W[3] * avg(30), p = 1 / (1 + Math.exp(-z));
    return { p, usual: u * price, call: p >= SURE ? 1 : p <= 1 - SURE ? -1 : 0 };
  }
  if (typeof module === 'object' && module.exports) module.exports = { size, SURE }; root.GoldSize = { size, SURE };
})(typeof window !== 'undefined' ? window : globalThis);
