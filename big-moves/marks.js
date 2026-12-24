// What the four indicators see on one timeframe, in one place: the live map and the Prediction page draw and describe the same picks.
window.GoldMarks = (function () {
  const E = window.GoldEngine, M = (x) => '$' + Math.round(x).toLocaleString('en-US');
  // each indicator has one color on the button, on the chart and in the text
  const FOUR = { pa: ['Price action', '#a86a00'], sr: ['Support & resistance', '#23808f'], liq: ['Liquidity', '#8057e8'], lev: ['Levels', '#cf2a62'] }, TFN = { h1: '1H', m15: '15m', m5: '5m' };
  // the same three lines as on Naren's own chart: simple 25 and 200, smoothed 15
  const sma = (B, n) => { let s = 0; return B.map((b, i) => { s += b.c - (i >= n ? B[i - n].c : 0); return i >= n - 1 ? s / n : null; }); }, smma = (B, n) => { const S = sma(B, n); let e = null; return B.map((b, i) => (e = e == null ? S[i] : e + (b.c - e) / n)); };
  const averages = (B) => [['MA 25', '#ee5f57', 2, sma(B, 25)], ['MA 200', '#1553e0', 4, sma(B, 200)], ['SMMA 15', '#3aa648', 2, smma(B, 15)]];
  // The closest thing above and below the price. R: what GoldEngine.analyze returned, c: the price, tf: h1, m15 or m5.
  function look(R, c, tf) {
    const q = R.tf[tf], near = (L, f, side) => L.filter((x) => (f(x) - c) * side > 0.15 * q.atr && Math.abs(f(x) - c) < 14 * q.atr).sort((x, y) => Math.abs(f(x) - c) - Math.abs(f(y) - c))[0], both = (L, f) => [near(L, f, 1), near(L, f, -1)];
    const pv = E.pivots(q.bars), name = (L, a, b) => L.map((p, i) => i && { ...p, up: b === 'LL', text: p.p > L[i - 1].p ? a : b }).filter(Boolean);
    // support is the closest box below the price, resistance the closest above. When this timeframe has none, the next bigger one is used
    const box = (side) => { for (const k of ['m5', 'm15', 'h1'].slice(['m5', 'm15', 'h1'].indexOf(tf))) { const z = near(R.tf[k].sr.zones, (x) => x.mid, side); if (z) return { ...z, from: k === tf ? '' : ` (${TFN[k]})` }; } };
    return { sr: [box(1), box(-1)], liq: both(q.liq.pools.filter((x) => (x.p - c) * x.side > 0), (x) => x.p), lev: both(R.K.list.filter((l) => l.k !== 'R'), (l) => l.p), swings: name(pv.hi, 'HH', 'LH').slice(-4).concat(name(pv.lo, 'HL', 'LL').slice(-4)) };
  }
  return { FOUR, TFN, averages, sma, look, M };
})();
