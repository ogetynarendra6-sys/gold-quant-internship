// The rule behind the Main map. 1H gives the side, 15m gives the setup, 5m gives the entry.
//   1H   price above (buy) or below (sell) the 200 average
//   15m  four reads agree: price action, levels, volume and real buying or selling (delta)
//   5m   a candle closes past the high (buy) or low (sell) of the candle before it
//   Stop 1.5 times the usual 15m candle, at least $6. Target twice the stop.
// The same steps were tested on April 2025 to December 2026 data. This file has no page code, so the test and the page share it.
(function (root) {
  const DAY = 86400, sum = (a) => a.reduce((s, x) => s + x, 0);
  const STOP = 1.5, MIN_STOP = 6, REWARD = 2, MAX_BARS = 288;

  // ---------- helpers ----------
  const ema = (x, a) => { let e = x[0]; return x.map((v, i) => (e = i ? e + a * (v - e) : v)); };
  function group(m5, sec) { // bigger candles from 5m ones; end is the last 5m candle inside
    const out = []; let g = null;
    m5.forEach((b, i) => { const t = Math.floor(b.t / sec) * sec; if (!g || g.t !== t) out.push(g = { t, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v, end: i }); else { g.h = Math.max(g.h, b.h); g.l = Math.min(g.l, b.l); g.c = b.c; g.v += b.v; g.end = i; } });
    return out;
  }
  const atr = (B) => ema(B.map((b, i) => { const p = i ? B[i - 1].c : b.o; return Math.max(b.h, p) - Math.min(b.l, p); }), 1 / 14);
  function londonMinute(t) { // London clock: summer time from the last Sunday of March to the last Sunday of October
    const y = new Date(t * 1000).getUTCFullYear(), last = (m) => { const d = new Date(Date.UTC(y, m + 1, 0, 1)); return (d - d.getUTCDay() * DAY * 1000) / 1000; };
    return (Math.floor(t / 60) + (t >= last(2) && t < last(9) ? 60 : 0)) % 1440;
  }

  // ---------- the 15m reads, each +1 buy, -1 sell or 0 ----------
  function structure(B) { // higher highs and higher lows, or the opposite, on the right side of the 200 average. A swing is known 3 candles later
    const k = 3, E = ema(B.map((b) => b.c), 2 / 201), H = [], L = [];
    return B.map((b, i) => {
      if (i < 2 * k) return 0;
      const j = i - k, s = B[j]; let hi = true, lo = true;
      for (let q = j - k; q <= i; q++) { if (q === j) continue; const x = B[q]; if (x.h > s.h || (x.h === s.h && q < j)) hi = false; if (x.l < s.l || (x.l === s.l && q < j)) lo = false; }
      if (hi) H.push(s.h); if (lo) L.push(s.l);
      const h = H.slice(-2), l = L.slice(-2); if (h.length < 2 || l.length < 2) return 0;
      const d = h[1] > h[0] && l[1] > l[0] ? 1 : h[1] < h[0] && l[1] < l[0] ? -1 : 0;
      return d === Math.sign(b.c - E[i]) ? d : 0;
    });
  }
  function levels(m5, B, dayOf) { // the last known price crossed: yesterday's high and low, the finished Asia and London ranges, round $50
    const D = new Map(), range = (x, b) => { x.h = Math.max(x.h, b.h); x.l = Math.min(x.l, b.l); x.n++; }, none = () => ({ h: -Infinity, l: Infinity, n: 0 });
    const clock = m5.map((b) => { const u = Math.floor(b.t / 60) % 1440, ldn = londonMinute(b.t), asia = u < 420 || u >= 1320; return { u, ldn, asia, lon: ldn >= 480 && ldn < 780 && !asia, day: dayOf(b.t) }; });
    m5.forEach((b, i) => { const c = clock[i]; let x = D.get(c.day); if (!x) D.set(c.day, x = { all: none(), asia: none(), lon: none() }); range(x.all, b); if (c.asia) range(x.asia, b); if (c.lon) range(x.lon, b); });
    const full = [...D.keys()].filter((d) => D.get(d).all.n > 100), names = ["Yesterday's high", "Yesterday's low", 'Asia high', 'Asia low', 'London high', 'London low'];
    const known = (i) => {
      const c = clock[i], x = D.get(c.day); let y = null; for (const d of full) if (d < c.day) y = D.get(d).all;
      const asia = x.asia.n && c.u >= 420 && c.u < 1320 ? x.asia : null, lon = x.lon.n && c.ldn >= 780 && c.u < 1320 ? x.lon : null;
      return [y, y, asia, asia, lon, lon].map((r, k) => (r ? (k % 2 ? r.l : r.h) : null));
    };
    let side = 0, at = -99, price = 0, name = '';
    const read = B.map((b, i) => {
      const c = b.c, p = i ? B[i - 1].c : c; let hit = null;
      known(b.end).forEach((v, k) => { if (v == null) return; if (p <= v && c > v) hit = [1, v, names[k]]; else if (p >= v && c < v) hit = [-1, v, names[k]]; });
      if (!hit && Math.floor(c / 50) !== Math.floor(p / 50)) { const s = Math.sign(c - p); hit = [s, s > 0 ? Math.floor(c / 50) * 50 : Math.ceil(c / 50) * 50, 'Round number']; }
      if (hit) { [side, price, name] = hit; at = i; }
      if (side && (i - at >= 12 || side * (c - price) < 0)) side = 0;
      return { d: side, p: price, name };
    });
    return { read, now: known(m5.length - 1).map((p, k) => ({ p, name: names[k] })).filter((x) => x.p != null) };
  }
  function volume(m5, B, dayOf) { // two closes outside the zone where 70% of the last full day traded
    const G = new Map(), zones = new Map(); for (const b of m5) { const d = dayOf(b.t); if (!G.has(d)) G.set(d, []); G.get(d).push(b); }
    for (const [d, x] of G) {
      if (x.length < 100 || !(sum(x.map((b) => b.v)) > 0)) continue;
      const lo = Math.min(...x.map((b) => b.l)), hi = Math.max(...x.map((b) => b.h)), n = 60, st = (hi - lo) / n, bins = new Array(n).fill(0), at = (p) => Math.min(Math.trunc((p - lo) / st), n - 1);
      for (const b of x) { const p = at(b.l), q = at(b.h); for (let i = p; i <= q; i++) bins[i] += b.v / (q - p + 1); }
      let p = bins.indexOf(Math.max(...bins)), q = p, got = bins[p]; const need = 0.7 * sum(bins);
      while (got < need) { const u = q < n - 1 ? bins[q + 1] : -1, w = p > 0 ? bins[p - 1] : -1; if (u >= w) { q++; got += u; } else { p--; got += w; } }
      zones.set(d, { lo: lo + p * st, hi: lo + (q + 1) * st });
    }
    const days = [...zones.keys()];
    return B.map((b, i) => { const day = dayOf(m5[b.end].t); let z = null; for (const d of days) if (d < day) z = zones.get(d); if (!z) return { d: 0, z }; const p = i ? B[i - 1].c : b.c; return { d: b.c > z.hi && p > z.hi ? 1 : b.c < z.lo && p < z.lo ? -1 : 0, z }; });
  }
  function delta(B, flow) { // market buys minus market sells over 20 candles, against its own last 500 readings: top third is buying, bottom third is selling
    const R = B.map((b, i) => { if (i < 19) return null; let d = 0, v = 0; for (let j = i - 19; j <= i; j++) { const f = flow.get(B[j].t); if (f) { d += f[0] - f[1]; v += f[0] + f[1]; } } return v ? d / v : null; });
    const cut = (S, q) => { const x = (S.length - 1) * q, k = Math.floor(x); return S[k] + (x - k) * ((S[k + 1] ?? S[k]) - S[k]); };
    return R.map((r, i) => { if (r == null || !flow.has(B[i].t)) return { d: 0, r: null }; const S = R.slice(Math.max(0, i - 500), i).filter((x) => x != null).sort((a, b) => a - b); if (S.length < 100) return { d: 0, r }; return { d: r > cut(S, 2 / 3) ? 1 : r < cut(S, 1 / 3) ? -1 : 0, r }; });
  }

  // ---------- the rule ----------
  // m5: closed 5m candles in market hours. h1: closed 1h candles, longer history. flow: 15m start -> [bought, sold]. dayOf: gold day number
  function reads(m5, h1, flow, dayOf) {
    const B = group(m5, 900), last = m5[m5.length - 1]; if (last.t + 300 < B[B.length - 1].t + 900 && dayOf(last.t + 300) === dayOf(last.t)) B.pop(); // the open 15m candle does not count
    const pa = structure(B), lv = levels(m5, B, dayOf), vol = volume(m5, B, dayOf), del = delta(B, flow), A = atr(B), H = ema(h1.map((b) => b.c), 2 / 201);
    let i = -1, j = -1;
    const at = m5.map((b, n) => {
      while (i + 1 < B.length && B[i + 1].end <= n) i++; while (j + 1 < h1.length && h1[j + 1].t + 3600 <= b.t + 300) j++;
      if (i < 1 || j < 0 || !n) return { h1: 0, m15: 0, m5: 0, side: 0 };
      const four = [pa[i], lv.read[i].d, vol[i].d, del[i].d], h = Math.sign(b.c - H[j]), all = four.every((x) => x === four[0]) ? four[0] : 0, p = m5[n - 1], go = b.c > p.h ? 1 : b.c < p.l ? -1 : 0;
      return { h1: h, line: H[j], four, m15: all, m5: go, side: all && all === h && all === go ? all : 0, stop: Math.max(MIN_STOP, STOP * A[i]), level: lv.read[i], zone: vol[i].z, r: del[i].r };
    });
    return { at, known: lv.now, B };
  }
  function trades(m5, at, from = 0, cost = 0, reward = REWARD) { // one trade at a time, in at the next open; if a candle touches both, the stop counts
    const T = []; let n = from;
    while (n < m5.length) {
      const s = at[n]; if (!s.side || (m5[n + 1] && m5[n + 1].t - m5[n].t > 900)) { n++; continue; }
      const d = s.side, e = n + 1, open = m5[e] ? m5[e].o : null, x = { side: d, t: m5[n].t + 300, entry: open ?? m5[n].c, risk: s.stop, open: true };
      x.stop = x.entry - d * s.stop; x.target = x.entry + d * reward * s.stop; T.push(x); let j = e;
      for (; j < m5.length; j++) {
        const b = m5[j], lost = d > 0 ? b.l <= x.stop : b.h >= x.stop, won = d > 0 ? b.h >= x.target : b.l <= x.target;
        if (lost || won || j - e + 1 >= MAX_BARS) { x.open = false; x.end = b.t; x.exit = lost ? x.stop : won ? x.target : b.c; x.hit = lost ? 'stop' : won ? 'target' : 'time'; x.R = (d * (x.exit - x.entry) - cost) / x.risk; break; }
      }
      if (x.open) break; n = Math.max(j, n + 1);
    }
    return T;
  }
  const api = { reads, trades, group, atr, ema, REWARD };
  if (typeof module !== 'undefined') module.exports = api; else root.MapRule = api;
})(typeof window !== 'undefined' ? window : globalThis);
