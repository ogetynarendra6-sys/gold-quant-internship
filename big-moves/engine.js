// Gold live read: the analysis engine.
// Pure functions, no page access, so the page and research/day08_live_read_test.js run the same code.
// A bar is {t: open time in UTC seconds, o, h, l, c, v, d?}; d is real buy-minus-sell volume when we have it.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GoldEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const clamp = (x, a = -1, b = 1) => Math.max(a, Math.min(b, x));
  const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
  const money = (x) => '$' + x.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  // ---------- clocks: daylight saving worked out by rule, no time zone library needed ----------
  const dstCache = {};
  function nthSunday(y, month, n) { // n = -1 means the last Sunday
    if (n < 0) { const e = new Date(Date.UTC(y, month + 1, 0)); return e.getUTCDate() - e.getUTCDay(); }
    const f = new Date(Date.UTC(y, month, 1)).getUTCDay();
    return 1 + ((7 - f) % 7) + (n - 1) * 7;
  }
  function dst(y) {
    return dstCache[y] || (dstCache[y] = {
      us: [Date.UTC(y, 2, nthSunday(y, 2, 2), 7) / 1000, Date.UTC(y, 10, nthSunday(y, 10, 1), 6) / 1000],
      uk: [Date.UTC(y, 2, nthSunday(y, 2, -1), 1) / 1000, Date.UTC(y, 9, nthSunday(y, 9, -1), 1) / 1000],
    });
  }
  const yearOf = (t) => new Date(t * 1000).getUTCFullYear();
  const nyOffset = (t) => { const d = dst(yearOf(t)).us; return t >= d[0] && t < d[1] ? -4 * 3600 : -5 * 3600; };
  const ukOffset = (t) => { const d = dst(yearOf(t)).uk; return t >= d[0] && t < d[1] ? 3600 : 0; };
  // The gold day runs 6 PM to 5 PM New York and is named by the day it closes.
  const goldDay = (t) => Math.floor((t + nyOffset(t) + 6 * 3600) / 86400);
  const goldWeekday = (t) => (goldDay(t) + 4) % 7; // 0 Sunday ... 5 Friday
  const dayStart = (day) => { const g = day * 86400 - 6 * 3600; return g - nyOffset(g + 5 * 3600); };
  // US holidays when gold does not trade, and days it stops early (hours after the 6 PM open). Extend once a year.
  const CLOSED_DAYS = ['2026-12-25', '2027-01-01', '2027-03-26', '2027-12-24'], EARLY = { '2026-12-24': 19.75 };
  const dateKey = (day) => new Date(day * 864e5).toISOString().slice(0, 10);
  const closeOf = (day) => dayStart(day) + (EARLY[dateKey(day)] || 23) * 3600;
  const dayClose = (t) => closeOf(goldDay(t));
  function isOpen(t) {
    const day = goldDay(t), wd = goldWeekday(t);
    if (wd === 0 || wd === 6) return false;
    if (CLOSED_DAYS.includes(dateKey(day))) return false;
    return t < closeOf(day);
  }
  // Session times inside one gold day.
  function sessions(day) {
    const s = dayStart(day), midday = s + 12 * 3600, d0 = day * 86400;
    return {
      asia: [d0 + 0 * 3600, d0 + 7 * 3600],                                      // 9:00 Tokyo to 4 PM Tokyo
      london: [d0 + 8 * 3600 - ukOffset(midday), d0 + 13 * 3600 - ukOffset(midday)],
      comex: d0 + 8 * 3600 + 20 * 60 - nyOffset(midday),
      usNews: d0 + 8 * 3600 + 30 * 60 - nyOffset(midday),
      usStocks: d0 + 9 * 3600 + 30 * 60 - nyOffset(midday),
      shanghai: d0 + 1 * 3600, close: closeOf(day), start: s,
    };
  }

  // ---------- basics ----------
  function resample(bars, sec) {
    const out = []; let cur = null;
    for (const b of bars) {
      const t = Math.floor(b.t / sec) * sec;
      if (!cur || cur.t !== t) { cur = { t, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v, d: barDelta(b), real: !!b.real }; out.push(cur); }
      else { if (b.h > cur.h) cur.h = b.h; if (b.l < cur.l) cur.l = b.l; cur.c = b.c; cur.v += b.v; cur.d += barDelta(b); cur.real = cur.real && !!b.real; }
    }
    return out;
  }
  function ema(bars, n) { const k = 2 / (n + 1), out = []; let e = bars.length ? bars[0].c : 0; for (const b of bars) { e += k * (b.c - e); out.push(e); } return out; }
  function smma(bars, n) { const out = []; let e = bars.length ? bars[0].c : 0; for (const b of bars) { e += (b.c - e) / n; out.push(e); } return out; }
  function atr(bars, n = 14) {
    let a = 0, c = 0;
    for (let i = Math.max(1, bars.length - n * 4); i < bars.length; i++) {
      const b = bars[i], p = bars[i - 1].c, tr = Math.max(b.h, p) - Math.min(b.l, p);
      c++; a += (tr - a) / Math.min(c, n);
    }
    return a || 1;
  }
  // Buy minus sell volume. Real when the trade feed covered the bar, else estimated from where the bar closed in its range.
  function barDelta(b) { if (b.d != null) return b.d; const r = b.h - b.l; return r > 0 ? b.v * (2 * b.c - b.h - b.l) / r : 0; }
  function pivots(bars, k = 3) {
    const hi = [], lo = [];
    for (let i = k; i < bars.length - k; i++) {
      let H = true, L = true;
      for (let j = i - k; j <= i + k; j++) { if (j === i) continue; if (bars[j].h > bars[i].h || (bars[j].h === bars[i].h && j < i)) H = false; if (bars[j].l < bars[i].l || (bars[j].l === bars[i].l && j < i)) L = false; }
      if (H) hi.push({ i, t: bars[i].t, p: bars[i].h }); if (L) lo.push({ i, t: bars[i].t, p: bars[i].l });
    }
    return { hi, lo };
  }

  // ---------- the layers. Each returns dir (-1 bearish ... +1 bullish) with the reasons in words ----------
  function priceAction(B, pv, a) {
    const c = B[B.length - 1].c, e200 = ema(B, 200), e25 = ema(B, 25), s15 = smma(B, 15), n = B.length - 1, why = [];
    let dir = 0; const H = pv.hi.slice(-2), L = pv.lo.slice(-2);
    let st = 0;
    if (H.length > 1 && L.length > 1) {
      if (H[1].p > H[0].p && L[1].p > L[0].p) st = 1; else if (H[1].p < H[0].p && L[1].p < L[0].p) st = -1;
    }
    dir += 0.35 * st;
    why.push([st, st > 0 ? 'Higher highs and higher lows: buyers are in control of the structure.' : st < 0 ? 'Lower highs and lower lows: sellers are in control of the structure.' : 'Highs and lows are mixed, so the structure is sideways.']);
    const g = Math.sign(c - e200[n]); dir += 0.25 * g;
    why.push([g, `Price is ${g > 0 ? 'above' : 'below'} the EMA 200 (${money(e200[n])}), the long trend line.`]);
    const f = c > e25[n] && c > s15[n] ? 1 : c < e25[n] && c < s15[n] ? -1 : 0; dir += 0.2 * f;
    why.push([f, f ? `Price is ${f > 0 ? 'above' : 'below'} both the EMA 25 and the SMMA 15, the short trend lines.` : 'Price is between the EMA 25 and the SMMA 15, so the short trend is undecided.']);
    const lh = pv.hi[pv.hi.length - 1], ll = pv.lo[pv.lo.length - 1];
    const br = lh && c > lh.p ? 1 : ll && c < ll.p ? -1 : 0; dir += 0.2 * br;
    if (br) why.push([br, br > 0 ? `It closed above the last swing high (${money(lh.p)}): a break upward.` : `It closed below the last swing low (${money(ll.p)}): a break downward.`]);
    // Parallel channel: a straight-line fit with the widest highs and lows as its edges.
    const m = Math.min(70, B.length), S = B.slice(-m); let sx = 0, sy = 0, sxy = 0, sxx = 0;
    S.forEach((b, i) => { const y = (b.h + b.l) / 2; sx += i; sy += y; sxy += i * y; sxx += i * i; });
    const slope = (m * sxy - sx * sy) / (m * sxx - sx * sx), base = (sy - slope * sx) / m;
    let up = 0, dn = 0; S.forEach((b, i) => { const y = base + slope * i; up = Math.max(up, b.h - y); dn = Math.max(dn, y - b.l); });
    const end = base + slope * (m - 1), pos = (c - (end - dn)) / (up + dn), tilt = slope * m / a;
    const kind = tilt > 2 ? 'rising' : tilt < -2 ? 'falling' : 'flat';
    why.push([0, `Channel is ${kind}. Price sits ${pos > 0.75 ? 'near its top line' : pos < 0.25 ? 'near its bottom line' : 'around its middle'}.`]);
    return { dir: clamp(dir), why, e200, e25, s15, channel: { t0: S[0].t, t1: S[m - 1].t, mid0: base, mid1: end, up, dn, kind, pos }, structure: st };
  }

  function zones(B, pv, a) {
    const pts = [...pv.hi.map((p) => ({ ...p, s: 'h' })), ...pv.lo.map((p) => ({ ...p, s: 'l' }))].sort((x, y) => x.p - y.p), out = [];
    for (const p of pts) {
      const z = out[out.length - 1];
      if (z && p.p - z.lo <= 0.7 * a) { z.hi = Math.max(z.hi, p.p); z.n++; z.last = Math.max(z.last, p.i); z.t = Math.min(z.t, p.t); }
      else out.push({ lo: p.p, hi: p.p, n: 1, last: p.i, t: p.t });
    }
    for (const z of out) { z.mid = (z.lo + z.hi) / 2; const w = 0.15 * a; z.lo = Math.min(z.lo, z.mid - w); z.hi = Math.max(z.hi, z.mid + w); }
    return out;
  }
  function supportResistance(B, pv, a) {
    const c = B[B.length - 1].c, all = zones(B, pv, a), strong = all.filter((z) => z.n >= 2);
    const sup = strong.filter((z) => z.mid < c).sort((x, y) => y.mid - x.mid)[0], res = strong.filter((z) => z.mid >= c).sort((x, y) => x.mid - y.mid)[0];
    const why = []; let dir = 0;
    const before = B[Math.max(0, B.length - 5)].c;
    const broke = strong.find((z) => (before < z.lo && c > z.hi) || (before > z.hi && c < z.lo));
    if (broke) { dir = c > broke.hi ? 0.8 : -0.8; why.push([dir, `Price just broke ${dir > 0 ? 'up' : 'down'} through the ${money(broke.mid)} zone, touched ${broke.n} times before.`]); }
    else if (sup && res) { const u = res.lo - c, d = c - sup.hi; dir = clamp(0.6 * (u - d) / Math.max(u + d, a * 0.5), -0.6, 0.6); }
    else dir = sup ? 0.4 : res ? -0.4 : 0;
    if (sup) why.push([1, `Support at ${money(sup.mid)}, touched ${sup.n} times, ${money(Math.max(0, c - sup.mid))} below price.`]);
    if (res) why.push([-1, `Resistance at ${money(res.mid)}, touched ${res.n} times, ${money(Math.max(0, res.mid - c))} above price.`]);
    if (!sup) why.push([0, 'No tested support below price in this window.']); if (!res) why.push([0, 'No tested resistance above price in this window.']);
    if (sup && res && !broke) why.push([Math.sign(dir), Math.abs(dir) < 0.15 ? 'Price is in the middle of the range, which is the worst place to enter.' : dir > 0 ? 'Price is closer to support, so there is more room up than down.' : 'Price is closer to resistance, so there is more room down than up.']);
    return { dir, why, sup, res, zones: strong };
  }

  function liquidity(B, pv, a) {
    const n = B.length, c = B[n - 1].c, why = [], pools = [];
    const add = (list, side) => {
      for (const p of list) {
        let taken = false; for (let j = p.i + 1; j < n; j++) if (side > 0 ? B[j].h > p.p : B[j].l < p.p) { taken = true; break; }
        if (taken) continue;
        const q = pools.find((x) => x.side === side && Math.abs(x.p - p.p) < 0.25 * a);
        if (q) { q.n++; q.p = side > 0 ? Math.max(q.p, p.p) : Math.min(q.p, p.p); } else pools.push({ p: p.p, side, n: 1, t: p.t });
      }
    };
    add(pv.hi, 1); add(pv.lo, -1);
    // A sweep: the wick runs past an old swing, then the bar closes back inside.
    let sweep = null;
    for (let i = n - 1; i >= Math.max(1, n - 12) && !sweep; i--) {
      const b = B[i];
      const h = pv.hi.filter((p) => p.i < i - 2 && p.i > i - 120 && b.h > p.p && b.c < p.p && !passed(B, p, i, 1)).pop();
      const l = pv.lo.filter((p) => p.i < i - 2 && p.i > i - 120 && b.l < p.p && b.c > p.p && !passed(B, p, i, -1)).pop();
      if (h && !l) sweep = { side: 1, p: h.p, t: b.t, x: b.h, i }; else if (l && !h) sweep = { side: -1, p: l.p, t: b.t, x: b.l, i };
    }
    const up = pools.filter((x) => x.side > 0 && x.p > c).sort((x, y) => x.p - y.p)[0], dn = pools.filter((x) => x.side < 0 && x.p < c).sort((x, y) => y.p - x.p)[0];
    let dir = 0;
    if (sweep) { dir = sweep.side > 0 ? -0.8 : 0.8; why.push([dir, sweep.side > 0 ? `Stops above ${money(sweep.p)} were taken, then price closed back below. That often traps buyers.` : `Stops below ${money(sweep.p)} were taken, then price closed back above. That often traps sellers.`]); }
    else if (up && dn) { const u = up.p - c, d = c - dn.p; dir = 0.3 * (d - u) / Math.max(u + d, 0.1); why.push([Math.sign(dir), `No fresh stop hunt. The nearest untouched pool is ${u < d ? 'above' : 'below'}, and price tends to be pulled to the closer one.`]); }
    if (up) why.push([0, `Stops are likely resting above ${money(up.p)}${up.n > 1 ? ' (equal highs)' : ''}.`]);
    if (dn) why.push([0, `Stops are likely resting below ${money(dn.p)}${dn.n > 1 ? ' (equal lows)' : ''}.`]);
    return { dir, why, pools, sweep, up, dn };
  }
  function passed(B, p, i, side) { for (let j = p.i + 1; j < i; j++) if (side > 0 ? B[j].h > p.p : B[j].l < p.p) return true; return false; }

  function keyLevels(m5) {
    const last = m5[m5.length - 1], day = goldDay(last.t), s = sessions(day), L = [];
    const rng = (from, to) => { let h = -Infinity, l = Infinity, o = null, c = null; for (let i = m5.length - 1; i >= 0 && m5[i].t >= from; i--) { const b = m5[i]; if (b.t < to) { h = Math.max(h, b.h); l = Math.min(l, b.l); o = b.o; if (c == null) c = b.c; } } return o == null ? null : { h, l, o, c }; };
    let pd = day - 1, prev = null; for (let k = 0; k < 5 && !prev; k++, pd--) prev = rng(dayStart(pd), dayStart(pd) + 86400);
    const today = rng(s.start, s.start + 86400), wk = day - goldWeekday(last.t) + 1, week = rng(dayStart(wk), s.start + 86400);
    const asia = rng(s.start, s.asia[1]), london = last.t >= s.london[0] ? rng(s.london[0], s.london[1]) : null;
    if (prev) L.push({ k: 'PDH', name: 'Yesterday high', p: prev.h }, { k: 'PDL', name: 'Yesterday low', p: prev.l });
    if (asia) L.push({ k: 'AH', name: 'Asia high', p: asia.h, live: last.t < s.asia[1] }, { k: 'AL', name: 'Asia low', p: asia.l, live: last.t < s.asia[1] });
    if (london) L.push({ k: 'LH', name: 'London high', p: london.h }, { k: 'LL', name: 'London low', p: london.l });
    if (today) L.push({ k: 'DO', name: 'Today open', p: today.o });
    if (week) L.push({ k: 'WO', name: 'Week open', p: week.o });
    const r = Math.round(last.c / 50) * 50; for (const x of [r - 50, r, r + 50]) L.push({ k: 'R', name: 'Round number', p: x });
    return { list: L, prev, today, asia, asiaDone: last.t >= s.asia[1], london, week };
  }
  function levelsRead(c, K) {
    const why = []; let dir = 0;
    if (K.today) { const g = Math.sign(c - K.today.o); dir += 0.3 * g; why.push([g, `Price is ${g >= 0 ? 'above' : 'below'} today's open (${money(K.today.o)}): ${g >= 0 ? 'buyers' : 'sellers'} are winning the day so far.`]); }
    if (K.prev) { const g = c > K.prev.h ? 1 : c < K.prev.l ? -1 : 0; dir += 0.4 * g; why.push([g, g ? `Price is ${g > 0 ? "above yesterday's high" : "below yesterday's low"} (${money(g > 0 ? K.prev.h : K.prev.l)}): a new area.` : `Price is inside yesterday's range, ${money(K.prev.l)} to ${money(K.prev.h)}.`]); }
    if (K.asia && K.asiaDone) { const g = c > K.asia.h ? 1 : c < K.asia.l ? -1 : 0; dir += 0.3 * g; why.push([g, g ? `Price broke ${g > 0 ? 'above the Asia high' : 'below the Asia low'} (${money(g > 0 ? K.asia.h : K.asia.l)}).` : `Price is still inside the Asia range, ${money(K.asia.l)} to ${money(K.asia.h)}.`]); }
    return { dir: clamp(dir), why };
  }

  function volumeProfile(B, a, count) {
    const S = B.slice(-count); let lo = Infinity, hi = -Infinity; for (const b of S) { lo = Math.min(lo, b.l); hi = Math.max(hi, b.h); }
    const step = Math.max((hi - lo) / 48, 0.1), n = Math.max(1, Math.ceil((hi - lo) / step)), bins = Array.from({ length: n }, (_, i) => ({ p: lo + (i + 0.5) * step, v: 0, d: 0 }));
    for (const b of S) { const i0 = clamp(Math.floor((b.l - lo) / step), 0, n - 1), i1 = clamp(Math.floor((b.h - lo) / step), 0, n - 1), w = 1 / (i1 - i0 + 1), d = barDelta(b); for (let i = i0; i <= i1; i++) { bins[i].v += b.v * w; bins[i].d += d * w; } }
    const tot = sum(bins, (x) => x.v) || 1; let poc = 0; bins.forEach((x, i) => { if (x.v > bins[poc].v) poc = i; });
    let i0 = poc, i1 = poc, acc = bins[poc].v;
    while (acc < 0.7 * tot && (i0 > 0 || i1 < n - 1)) { const u = i1 < n - 1 ? bins[i1 + 1].v : -1, d = i0 > 0 ? bins[i0 - 1].v : -1; if (u >= d) acc += bins[++i1].v; else acc += bins[--i0].v; }
    const vah = bins[i1].p + step / 2, val = bins[i0].p - step / 2, pocP = bins[poc].p, c = S[S.length - 1].c, why = [];
    const dir = c > vah ? 0.7 : c < val ? -0.7 : 0.3 * Math.sign(c - pocP);
    why.push([0, `Most volume traded at ${money(pocP)} (the point of control). Price often returns there.`]);
    why.push([dir, c > vah ? `Price is above the busy area (top ${money(vah)}): buyers accept higher prices.` : c < val ? `Price is below the busy area (bottom ${money(val)}): sellers accept lower prices.` : `Price is inside the busy area, ${money(val)} to ${money(vah)}, on the ${c > pocP ? 'upper' : 'lower'} side.`]);
    return { dir, why, bins, step, poc: pocP, vah, val, from: S[0].t };
  }

  function deltaRead(B) {
    const S = B.slice(-20), v = sum(S, (b) => b.v) || 1, d = sum(S, barDelta), r = d / v, why = [], dir = clamp(2.5 * r), n = B.length;
    const avg = sum(B.slice(-60), (b) => b.v) / Math.min(60, n);
    const aggr = B.slice(-120).filter((b) => b.v > 2 * avg && Math.abs(barDelta(b)) > 0.55 * b.v).map((b) => ({ t: b.t, side: Math.sign(barDelta(b)), v: b.v }));
    why.push([Math.abs(r) < 0.04 ? 0 : Math.sign(r), Math.abs(r) < 0.04 ? 'Buying and selling are about equal over the last 20 candles.' : `${r > 0 ? 'Buyers' : 'Sellers'} were stronger over the last 20 candles (net ${Math.round(Math.abs(r) * 100)}% of volume).`]);
    const px = S[S.length - 1].c - S[0].o;
    if (Math.abs(r) >= 0.04 && Math.sign(px) !== Math.sign(r)) why.push([Math.sign(r), `Price moved ${px > 0 ? 'up' : 'down'} while ${r > 0 ? 'buyers' : 'sellers'} were stronger. That mismatch is a warning.`]);
    const g = aggr[aggr.length - 1];
    if (g) why.push([g.side, `Last aggressive ${g.side > 0 ? 'buying' : 'selling'} candle is marked on the chart (more than twice normal volume).`]);
    const real = S.filter((b) => b.real).length;
    why.push([0, real ? `${real} of these 20 candles use real buy and sell trades. The rest are estimated from the candle shape.` : 'Estimated from candle shape and volume. Real trades are counted while this page stays open.']);
    return { dir, why, ratio: r, aggr };
  }

  function bookRead(book, c, span = 0.006) {
    if (!book || !book.bids.length || !book.asks.length) return null;
    const near = (l) => l.filter((x) => Math.abs(x.p - c) <= c * span), b = near(book.bids), s = near(book.asks), B = sum(b, (x) => x.s), S = sum(s, (x) => x.s);
    const wall = (l) => l.reduce((m, x) => (!m || x.s > m.s ? x : m), null), wb = wall(b), ws = wall(s), r = (B - S) / Math.max(B + S, 1e-9), why = [];
    why.push([Math.abs(r) < 0.1 ? 0 : Math.sign(r), Math.abs(r) < 0.1 ? 'Waiting buy and sell orders are about equal.' : `More ${r > 0 ? 'buy' : 'sell'} orders are waiting (${Math.round((r > 0 ? B : S) / (B + S) * 100)}% of nearby orders).`]);
    if (wb) why.push([1, `Biggest buy wall: ${money(wb.p)} (${Math.round(wb.s)} oz).`]); if (ws) why.push([-1, `Biggest sell wall: ${money(ws.p)} (${Math.round(ws.s)} oz).`]);
    why.push([0, 'Orders can be cancelled in a second and there is no past record to test, so this is shown but not counted in the prediction.']);
    return { dir: clamp(1.5 * r), why, wallBid: wb, wallAsk: ws, ratio: r };
  }

  // ---------- one timeframe, then all three ----------
  const WEIGHT = { pa: 0.3, sr: 0.15, liq: 0.15, lev: 0.15, vol: 0.15, delta: 0.1 };
  const TF = { h1: { sec: 3600, look: 260, prof: 120, w: 0.45, name: '1 hour' }, m15: { sec: 900, look: 300, prof: 184, w: 0.35, name: '15 min' }, m5: { sec: 300, look: 300, prof: 276, w: 0.2, name: '5 min' } };
  function readTf(B, key, K) {
    const a = atr(B), pv = pivots(B), c = B[B.length - 1].c;
    const r = { atr: a, bars: B, c, pa: priceAction(B, pv, a), sr: supportResistance(B, pv, a), liq: liquidity(B, pv, a), lev: levelsRead(c, K), vol: volumeProfile(B, a, TF[key].prof), delta: deltaRead(B) };
    r.score = 0; for (const k in WEIGHT) r.score += WEIGHT[k] * r[k].dir;
    return r;
  }
  // m5: closed 5-minute bars. h1: closed 1-hour bars (longer history). Both must already be market-hours only.
  function analyze(m5, h1) {
    const K = keyLevels(m5), tf = {
      h1: readTf(h1.slice(-TF.h1.look), 'h1', K),
      m15: readTf(closedOnly(resample(m5.slice(-TF.m15.look * 3 - 3), 900), 900, m5).slice(-TF.m15.look), 'm15', K),
      m5: readTf(m5.slice(-TF.m5.look), 'm5', K),
    };
    let score = 0; for (const k in TF) score += TF[k].w * tf[k].score;
    const c = m5[m5.length - 1].c, a = tf.m15.atr, out = { t: m5[m5.length - 1].t + 300, c, K, tf, score };
    Object.assign(out, breakouts(tf, K, c, a));
    out.setup = setup(out, m5);
    return out;
  }
  function closedOnly(B, sec, m5) { const end = m5[m5.length - 1].t + 300; return B.length && B[B.length - 1].t + sec > end ? B.slice(0, -1) : B; }

  function breakouts(tf, K, c, a) {
    const P = [];
    for (const z of tf.m15.sr.zones) P.push({ p: z.mid > c ? z.hi : z.lo, name: 'zone touched ' + z.n + ' times' });
    for (const z of tf.h1.sr.zones) P.push({ p: z.mid > c ? z.hi : z.lo, name: '1-hour zone' });
    for (const l of K.list) if (l.k !== 'DO' && l.k !== 'WO') P.push({ p: l.p, name: l.name });
    for (const q of tf.m15.liq.pools) P.push({ p: q.p, name: q.n > 1 ? 'equal ' + (q.side > 0 ? 'highs' : 'lows') : 'swing ' + (q.side > 0 ? 'high' : 'low') });
    const pick = (side) => {
      const l = P.filter((x) => side * (x.p - c) > 0.5 * a).sort((x, y) => side * (x.p - y.p)), first = l[0];
      const p = first || { p: c + side * 2 * a, name: 'two average candles away' };
      const next = l.find((x) => side * (x.p - p.p) > a) || { p: p.p + side * 2 * a, name: 'next step' };
      return { p: p.p, name: p.name, next: next.p, nextName: next.name };
    };
    return { up: pick(1), down: pick(-1) };
  }

  // ---------- how far may gold move today? ----------
  // m = live-stats.json "range", fitted in research/day09_range_and_impact.py. bars: 1-hour bars with at least 22 full days.
  // All sizes are high to low in percent of the day's open. The forecast at the open uses past days only; after that
  // it also uses how much of the day's range is already done. big = a Fed decision, jobs report or CPI today.
  const isBig = (title) => /Non-Farm|\bCPI\b|Federal Funds Rate/.test(title);
  function days(bars) {
    const D = []; for (const b of bars) { const d = goldDay(b.t); let x = D[D.length - 1]; if (!x || x.day !== d) D.push(x = { day: d, o: b.o, h: b.h, l: b.l, n: 0 }); x.h = Math.max(x.h, b.h); x.l = Math.min(x.l, b.l); x.n++; }
    return D;
  }
  function dayForecast(m, bars, day, big) {
    const L = days(bars).filter((x) => x.day < day && x.n >= 18).slice(-22).map((x) => Math.log((x.h - x.l) / x.o * 100)); if (L.length < 15) return null;
    const avg = (a) => sum(a, (x) => x) / a.length, wd = (day + 4) % 7, x = [1, L[L.length - 1], avg(L.slice(-5)), avg(L), ...[2, 3, 4, 5].map((w) => +(w === wd))];
    const f = sum(x.map((v, i) => v * m.b[i]), (v) => v) + (big ? Math.log(m.big) : 0);
    return { f, mid: Math.exp(f), lo: Math.exp(f + m.q[0]), hi: Math.exp(f + m.q[1]) };
  }
  function dayRange(m, bars, today, now, big) {
    const day = goldDay(now), F = dayForecast(m, bars, day, big); if (!F || !today) return F && { ...F, used: 0 };
    const k = Math.min(20, Math.floor((now - dayStart(day)) / 3600) - 1), used = (today.h - today.l) / today.o * 100;
    if (k < 0 || !(used > 0)) return { ...F, mid: Math.max(F.mid, used), lo: Math.max(F.lo, used), hi: Math.max(F.hi, used), used };
    const z = F.f - Math.log(used), e = m.hours[k].map((c) => used * Math.exp(Math.max(0, c[0] + c[1] * z + c[2] * Math.max(z, 0))));
    return { f: F.f, lo: e[0], mid: Math.max(e[0], e[1]), hi: Math.max(e[1], e[2]), used };
  }

  // The five checks, top timeframe first. Entry is only ever on the 5-minute chart.
  const RULE = { bias: 0.25, agree: 0.15, stopAtr: 1, rr: 2 };
  function setup(r, m5) {
    const h = r.tf.h1.score, m = r.tf.m15.score, dir = h >= RULE.bias ? 1 : h <= -RULE.bias ? -1 : 0, a = r.tf.m15.atr, c = r.c, S = [];
    const word = dir > 0 ? 'up' : 'down', side = dir || Math.sign(h) || 1;
    S.push({ ok: !!dir, name: '1 hour: direction', text: dir ? `The 1-hour chart leans ${word}.` : 'The 1-hour chart has no clear direction. Stop here and wait.' });
    const ag = dir && m * dir >= RULE.agree; S.push({ ok: !!ag, name: '15 min: agrees', text: ag ? `The 15-minute chart leans ${word} too.` : 'The 15-minute chart does not agree with the 1-hour chart yet.' });
    const z = side > 0 ? r.tf.m15.sr.sup : r.tf.m15.sr.res, near = z && Math.abs(c - z.mid) <= 1.2 * a, sw = r.tf.m5.liq.sweep, swept = sw && sw.side === -side;
    const lv = r.K.list.find((l) => side * (c - l.p) >= 0 && Math.abs(c - l.p) <= 0.6 * a);
    const loc = !!(near || swept || lv);
    S.push({ ok: loc, name: 'Price is at a level', text: swept ? `Stops at ${money(sw.p)} were just taken.` : near ? `Price is close to ${side > 0 ? 'support' : 'resistance'} at ${money(z.mid)}.` : lv ? `Price is at ${lv.name} (${money(lv.p)}).` : `Price is in open space. Wait for ${z ? money(z.mid) : 'a tested level'}.` });
    const fl = r.tf.m5.delta.dir * side > 0.05; S.push({ ok: fl, name: 'Volume and delta agree', text: fl ? `${side > 0 ? 'Buyers' : 'Sellers'} are the stronger side on 5 minutes.` : `${side > 0 ? 'Buyers' : 'Sellers'} are not in control on 5 minutes yet.` });
    const b = m5[m5.length - 1], p = m5[m5.length - 2], e = r.tf.m5.pa.e25[r.tf.m5.pa.e25.length - 1];
    const body = Math.abs(b.c - b.o) >= 0.5 * (b.h - b.l) && b.h > b.l, trig = body && (side > 0 ? b.c > p.h && b.c > b.o && b.c > e : b.c < p.l && b.c < b.o && b.c < e);
    S.push({ ok: trig, name: '5 min: entry candle', text: trig ? 'The last closed 5-minute candle broke the one before it with a strong body.' : `Wait for a 5-minute candle to close ${side > 0 ? 'above the previous high' : 'below the previous low'} with a strong body.` });
    const ready = S.every((x) => x.ok), last12 = m5.slice(-12);
    const ext = side > 0 ? Math.min(...last12.map((x) => x.l)) : Math.max(...last12.map((x) => x.h));
    const risk = Math.max(side * (c - ext) + 0.2 * a, RULE.stopAtr * a);
    return { dir: side, bias: dir, steps: S, passed: S.findIndex((x) => !x.ok) < 0 ? 5 : S.findIndex((x) => !x.ok), ready, entry: c, stop: c - side * risk, target: c + side * RULE.rr * risk };
  }

  // ---------- three calls a day: Asia, London and US open ----------
  // A call uses only bars that closed before the open, and candle-shape delta, so the page and the
  // recorder (scripts/update_calls.js) get the same answer from the same public candles.
  const LEAN = 0.15, HOLD = 4 * 3600;
  function callTimes(day) { const s = sessions(day); return isOpen(s.start + 60) ? [['Asia', s.asia[0]], ['London', s.london[0]], ['US', s.usStocks]].filter((x) => x[1] + HOLD <= s.close) : []; }
  // Older 1-hour bars from the feed, then hours built from our own 5-minute bars. Closed bars only.
  function hours(m5, h1, end) {
    const own = resample(m5, 3600);
    return own.length < 2 ? [] : h1.filter((b) => b.t < own[1].t).concat(own.slice(1)).filter((b) => b.t + 3600 <= end || !isOpen(end));
  }
  function callAt(m5, h1, t, full) {
    const B = m5.filter((b) => b.t + 300 <= t).map((b) => ({ t: b.t, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v })), H = hours(B, h1, t);
    if (B.length < 1101 || H.length < 210 || t - B[B.length - 1].t > 1800) return null;
    const r = analyze(B.slice(-1101), H), dir = Math.abs(r.score) < LEAN ? 0 : Math.sign(r.score), a = dir < 0 ? r.down : r.up, b = dir < 0 ? r.up : r.down;
    // The level that ends the call sits at least two average 15-minute candles away, so normal noise does not end it.
    const far = 2 * r.tf.m15.atr, side = dir || 1, wrong = [b.p, b.next].find((p) => side * (r.c - p) >= far) || r.c - side * far;
    return { t, dir, score: +r.score.toFixed(3), c: r.c, target: +a.p.toFixed(1), wrong: +wrong.toFixed(1), ...(full ? { read: r } : {}) };
  }
  // Right or wrong: is price on the called side 4 hours after the open?
  function scoreCall(k, m5) { const z = m5.find((b) => b.t + 300 === k.t + HOLD); return z ? z.c : null; }
  // When did price first touch the level that ends the call? null if it has not.
  function cutAt(k, m5, until) { const hit = k.dir && m5.find((b) => b.t >= k.t && b.t < until && (k.dir > 0 ? b.l <= k.wrong : b.h >= k.wrong)); return hit ? hit.t : null; }

  // ---------- one side at a time, all day ----------
  // Starts from the call at each open. Between opens the side ends when price touches its "wrong" level, and a new side
  // starts only on a clear read (NEW), checked at each closed 15-minute candle, so it does not flip on noise.
  // Every change is written down, so the page can show what happened and when. memo keeps finished reads between calls.
  const NEW = 0.3, ALERT = { PDH: "yesterday's high", PDL: "yesterday's low", AH: 'the Asia high', AL: 'the Asia low', LH: 'the London high', LL: 'the London low', R: 'the round number' };
  function track(m5, h1, now, memo = {}) {
    const day = goldDay(now), T = callTimes(day), ev = [], B = m5.filter((b) => b.t >= dayStart(day)); let S = null, i = 0, seenSweep = null, prev = null;
    const add = (t, dir, kind, text) => ev.push({ t, dir, kind, text });
    const londonDone = sessions(day).london[1], step = 900, first = Math.ceil((dayStart(day) + 1) / step) * step;
    for (let t = first; t <= now; t += step) {
      for (; i < B.length && B[i].t + 300 <= t; i++) if (S && (S.dir > 0 ? B[i].l <= S.wrong : B[i].h >= S.wrong)) { add(B[i].t + 300, 0, 'end', `${S.dir > 0 ? 'Buy' : 'Sell'} side ended. Price touched ${money(S.wrong)}.`); S = null; }
      const r = memo[t] || (memo[t] = callAt(m5, h1, t, true)); if (!r) continue;
      const open = T.find((x) => x[1] === t), q = r.read, a = q.tf.m15.atr, c = r.c, name = open && open[0] + ' open';
      if (open ? r.dir : Math.abs(r.score) >= NEW && (!S || Math.sign(r.score) !== S.dir)) {
        const dir = r.dir, same = S && S.dir === dir; S = { dir, t, c, wrong: r.wrong, from: name || null, r };
        add(t, dir, 'side', `${name ? name + ': ' + (dir > 0 ? 'buy' : 'sell') : dir > 0 ? 'Buy' : 'Sell'} side${same ? ' again' : ''} from ${money(c)}. It ends at ${money(r.wrong)}.`);
      }
      // a 15-minute close through a level that traders watch
      if (prev) for (const l of prev.list) {
        if (l.live || !ALERT[l.k] || (/^L[HL]$/.test(l.k) && t - step < londonDone)) continue; const up = prev.c <= l.p && c > l.p + 0.1 * a, dn = prev.c >= l.p && c < l.p - 0.1 * a;
        if ((up || dn) && !ev.some((e) => e.key === l.k + l.p && t - e.t < 2 * 3600)) { add(t, up ? 1 : -1, 'level', `Closed ${up ? 'above' : 'below'} ${ALERT[l.k]} (${money(l.p)}).`); ev[ev.length - 1].key = l.k + l.p; }
      }
      const w = q.tf.m15.liq.sweep; if (w && w.t !== seenSweep) { if (w.t + step > t - step) add(t, -w.side, 'sweep', `Stops ${w.side > 0 ? 'above' : 'below'} ${money(w.p)} were taken, then price came back.`); seenSweep = w.t; }
      const L = q.tf.m15.bars[q.tf.m15.bars.length - 1]; if (L.t + step === t && Math.abs(L.c - L.o) > 1.8 * a) add(t, Math.sign(L.c - L.o), 'move', `Fast move ${L.c > L.o ? 'up' : 'down'}: ${money(Math.abs(L.c - L.o))} in 15 minutes.`);
      prev = { c, list: q.K.list };
    }
    for (; i < B.length; i++) if (S && (S.dir > 0 ? B[i].l <= S.wrong : B[i].h >= S.wrong)) { add(Math.min(now, B[i].t + 300), 0, 'end', `${S.dir > 0 ? 'Buy' : 'Sell'} side ended. Price touched ${money(S.wrong)}.`); S = null; }
    return { side: S, events: ev };
  }

  return { track, callTimes, callAt, scoreCall, cutAt, hours, LEAN, HOLD, isBig, days, dayForecast, dayRange, analyze, resample, ema, smma, pivots, atr, barDelta, bookRead, goldDay, goldWeekday, dayStart, dayClose, sessions, isOpen, nyOffset, WEIGHT, TF, RULE, money };
});
