// The order heat map and the volume profile of the Prediction page. Both are only drawn: the buy and sell signals do not read them.
//   Heat map: the orders waiting at every price, averaged over each 5 minutes. Our feed gives only the orders of this moment, so it records
//     what this browser sees while the page is open, and keeps the last two days on this device.
//   Profile: how much was traded at every price. A candle does not say where inside it the volume was, so its volume is spread evenly
//     from its low to its high. That is an estimate.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.GoldHeat = factory(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const KEY = 'gold-book-1', KEEP = 2 * 86400;

  // near: the book in $1 steps, 20 prices on each side. far: the same in $10 steps. A bid at 3590 in $10 steps holds 3590 to 3600, an ask at 3610 holds 3600 to 3610
  function recorder(store) {
    let C = []; try { C = JSON.parse(store.getItem(KEY)) || []; } catch (e) { C = []; } // columns: { t, n: { price: [sum, times] }, f: the same for far }
    if (!Array.isArray(C)) C = [];
    const put = (O, book, step) => {
      const now = new Map(); for (const [L, s] of [[book.bids, 0.5], [book.asks, -0.5]]) for (const x of L) { const p = x.p + s * step; now.set(p, (now.get(p) || 0) + x.s); }
      const all = [...now.keys()], lo = Math.min(...all), hi = Math.max(...all);
      for (const p of now.keys()) if (!O[p]) O[p] = [0, 0];
      for (const p in O) if (+p >= lo && +p <= hi) { O[p][0] += now.get(+p) || 0; O[p][1]++; } // a price with no order left counts as zero, a price outside our view does not count
    };
    return {
      add(near, far, now) {
        const t = Math.floor(now / 300) * 300; let c = C[C.length - 1]; if (c && c.t > t) return; if (!c || c.t !== t) { C = C.filter((x) => x.t > t - KEEP); C.push(c = { t, n: {}, f: {} }); }
        if (near && near.bids.length && near.asks.length) put(c.n, near, 1); if (far && far.bids.length && far.asks.length) put(c.f, far, 10);
      },
      save() { try { store.setItem(KEY, JSON.stringify(C, (k, v) => (typeof v === 'number' ? Math.round(v * 10) / 10 : v))); } catch (e) { /* no room or not allowed: it still works until the page closes */ } },
      get since() { return C.length ? C[0].t : null; },
      // one column for every candle of the chart: rows [middle price, height in dollars, ounces for each dollar]
      columns(sec) {
        const G = new Map(); for (const c of C) { const t = Math.floor(c.t / sec) * sec; if (!G.has(t)) G.set(t, []); G.get(t).push(c); }
        return [...G].map(([t, L]) => {
          const sum = (k) => { const O = new Map(); for (const c of L) for (const p in c[k]) { const [s, n] = c[k][p]; if (!n) continue; const q = O.get(+p) || [0, 0]; q[0] += s / n; q[1]++; O.set(+p, q); } return [...O].map(([p, [s, n]]) => [p, s / n]); };
          const N = sum('n'), lo = Math.min(...N.map((x) => x[0])) - 0.5, hi = Math.max(...N.map((x) => x[0])) + 0.5, rows = N.map(([p, v]) => [p, 1, v]);
          for (const [p, v] of sum('f')) for (const [a, b] of N.length ? [[p - 5, Math.min(p + 5, lo)], [Math.max(p - 5, hi), p + 5]] : [[p - 5, p + 5]]) if (b - a > 0.01) rows.push([(a + b) / 2, b - a, v / 10]); // the $10 steps only where the $1 steps do not reach
          return { t, rows };
        });
      },
    };
  }

  // The day profile he uses is of gold futures (COMEX). Their live volume is not free for a page, and our own feed is a small market whose busy
  // prices are elsewhere. So a candle gets the futures volume that is usual for a candle of its size at its hour in New York: contracts for each
  // dollar of range, from 20 Oct to 14 Dec 2026. On the 10 days after that, the middle distance of the POC to that of the real futures was $1, with our feed's volume $14.
  const USUAL = [87, 90, 97, 114, 113, 115, 111, 132, 173, 183, 196, 181, 159, 196, 126, 116, 82, 82, 71, 72, 84, 86, 79, 72];
  const futures = (b, hour) => ({ ...b, v: USUAL[hour] * (b.h - b.l) });

  // B: candles with volume. count: the most rows it may have. Returns rows from low to high, the price with the most volume, and the band around it that holds 70%
  function profile(B, count = 60) {
    const L = B.filter((b) => b.v > 0); if (L.length < 5) return null; const lo = Math.min(...L.map((b) => b.l)), hi = Math.max(...L.map((b) => b.h)), step = [0.5, 1, 2, 5, 10, 20, 50].find((s) => (hi - lo) / s <= count) || 100;
    const a = Math.floor(lo / step), V = new Array(Math.floor(hi / step) - a + 1).fill(0);
    for (const b of L) { const i = Math.floor(b.l / step), j = Math.floor(b.h / step), w = b.h - b.l; for (let k = i; k <= j; k++) V[k - a] += b.v * (w > 0 ? Math.max(0, Math.min(b.h, (k + 1) * step) - Math.max(b.l, k * step)) / w : 1 / (j - i + 1)); }
    const all = V.reduce((s, v) => s + v, 0), m = V.indexOf(Math.max(...V)); let i = m, j = m, sum = V[m];
    while (sum < 0.7 * all) { const d = i > 0 ? V[i - 1] : -1, u = j < V.length - 1 ? V[j + 1] : -1; if (u < 0 && d < 0) break; if (u >= d) sum += V[++j]; else sum += V[--i]; }
    return { step, all, top: (a + m + 0.5) * step, low: (a + i) * step, high: (a + j + 1) * step, rows: V.map((v, k) => ({ p: (a + k + 0.5) * step, v, in: k >= i && k <= j })) };
  }
  return { recorder, profile, futures };
});
