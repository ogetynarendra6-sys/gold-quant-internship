// The Mayank read: his order of checks as rules. The home page and research/day14_mayank_rules.js run this same file.
// What he said, with video times, is in his rule sheet; `src` on each step links the moment. Where he gave no number the map needs one to draw,
// so SET holds those numbers. They are ours, not his, and the page says so.
(function (root) {
  const E = root.GoldEngine || require('./engine.js');
  const SET = {
    swing: 2,        // candles on each side that make a swing high or low
    leg: 3,          // a 1H leg must be this many average candles long to count
    base: 1.3,       // a zone's 2 to 4 candles fit inside this many average candles
    leave: 1,        // and price must leave it by this many average candles
    sweep: 3,        // 15m candles price has to come back inside after taking stops
    flat: 0.6,       // EMA 15 moved less than this many average candles in 2 hours: sideways
    reasons: 3,      // reasons needed out of 4. He says "2, 3, 4"
    fresh: 4,        // 15m candles a signal stays new
    buffer: 0.15,    // stop this far (in average 1H candles) behind the zone or swing
  };
  // His own numbers
  const HIS = { fib: [0.5, 0.61], over: 0.78, rr: 2, news: 3600, pip: 0.1 };
  const V = (id, s) => `https://youtu.be/${id}?t=${s}`;
  const SRC = { trend: V('pilK-HAtiTM', 1262), flip: V('JSetkeDxS1g', 2712), dollar: V('rOAeBCXc1PA', 792), fib: V('CNI2j6nIG4k', 7972), over: V('6FsqMIBY6V4', 2839), zone: V('RhoAvjhWa9A', 1385), late: V('rOAeBCXc1PA', 1359), sweep: V('zp1g5GAXr7w', 3629), close: V('RhoAvjhWa9A', 2484), ema: V('pilK-HAtiTM', 1575), reasons: V('CaMBZ16T6mM', 4045), stop: V('CNI2j6nIG4k', 1457), target: V('egPhH9jaylo', 5793), exit: V('uGowTGk-0ro', 1449), news: V('Jta4qVH7Vfs', 5634), side: V('qh6iEy8G3MU', 2944) };

  const days = (h1) => { const out = []; let c = null; for (const b of h1) { const d = E.goldDay(b.t); if (!c || c.d !== d) out.push(c = { d, t: b.t, o: b.o, h: b.h, l: b.l, c: b.c }); else { c.h = Math.max(c.h, b.h); c.l = Math.min(c.l, b.l); c.c = b.c; } } return out; };
  const weeks = (D) => { const out = []; let c = null; for (const b of D) { const w = Math.floor((b.d + 3) / 7); if (!c || c.w !== w) out.push(c = { ...b, w }); else { c.h = Math.max(c.h, b.h); c.l = Math.min(c.l, b.l); c.c = b.c; } } return out; };

  // Trend: down until a close above the last lower high, up until a close below the last higher low
  function trend(B, k = SET.swing) {
    let hi = null, lo = null, dir = 0;
    for (let i = 0; i < B.length; i++) {
      const j = i - k; // a swing is known only k candles later
      if (j >= k) { let H = true, L = true; for (let m = j - k; m <= i; m++) if (m !== j) { if (B[m].h > B[j].h || (B[m].h === B[j].h && m < j)) H = false; if (B[m].l < B[j].l || (B[m].l === B[j].l && m < j)) L = false; } if (H) hi = { t: B[j].t, p: B[j].h }; if (L) lo = { t: B[j].t, p: B[j].l }; }
      if (hi && B[i].c > hi.p) dir = 1; else if (lo && B[i].c < lo.p) dir = -1;
    }
    return { dir, hi, lo, flip: dir > 0 ? lo : dir < 0 ? hi : null };
  }
  // Legs on the 1H chart: a turn counts when price comes back SET.leg average candles
  function legs(B, a) {
    const min = SET.leg * a, P = []; let d = 0, x = { t: B[0].t, p: B[0].h, i: 0 }, n = { t: B[0].t, p: B[0].l, i: 0 };
    B.forEach((b, i) => {
      if (d >= 0 && b.h >= x.p) x = { t: b.t, p: b.h, i }; if (d <= 0 && b.l <= n.p) n = { t: b.t, p: b.l, i };
      if (d >= 0 && x.p - b.l >= min && i > x.i) { P.push({ ...x, up: true }); d = -1; n = { t: b.t, p: b.l, i }; } else if (d <= 0 && b.h - n.p >= min && i > n.i) { P.push({ ...n, up: false }); d = 1; x = { t: b.t, p: b.h, i }; }
    });
    P.push({ ...(d < 0 ? n : x), up: d >= 0, live: true }); return P;
  }
  // Zones: 2 to 4 candles that could not leave a small range, then a strong move away. Gone when a candle closes through
  function zones(B, a) {
    const Z = [];
    for (let i = 4; i < B.length - 1; i++) for (let n = 4; n >= 2; n--) {
      const S = B.slice(i - n + 1, i + 1), hi = Math.max(...S.map((b) => b.h)), lo = Math.min(...S.map((b) => b.l)); if (hi - lo > SET.base * a) continue;
      const out = B.slice(i + 1, i + 4), dn = B[i + 1].c < lo && Math.min(...out.map((b) => b.l)) < lo - SET.leave * a, up = B[i + 1].c > hi && Math.max(...out.map((b) => b.h)) > hi + SET.leave * a;
      if (dn || up) Z.push({ side: up ? 1 : -1, hi, lo, t: S[0].t, i: i + 1 }); if (dn || up) break;
    }
    const live = Z.filter((z) => !B.slice(z.i).some((b) => (z.side > 0 ? b.c < z.lo : b.c > z.hi))), out = [];
    for (const z of live.reverse()) if (!out.some((y) => y.side === z.side && y.lo <= z.hi && z.lo <= y.hi)) out.push(z); // the newest of zones that overlap
    return out;
  }
  // Stops taken: price goes past an earlier 15m swing and closes back inside. s: 1 above highs, -1 below lows
  function sweeps(B, s, from) {
    const P = E.pivots(B, SET.swing)[s > 0 ? 'hi' : 'lo'], out = [], ext = (b) => (s > 0 ? b.h : b.l);
    for (const p of P) {
      let i = p.i + 1; while (i < B.length && (ext(B[i]) - p.p) * s <= 0) i++; if (i >= B.length || i < p.i + 1 + SET.swing || B[i].t < from) continue;
      for (let j = i; j < Math.min(B.length, i + SET.sweep); j++) if ((B[j].c - p.p) * s < 0) { const x = B.slice(i, j + 1).reduce((m, b) => (s > 0 ? Math.max(m, b.h) : Math.min(m, b.l)), ext(B[i])); if (!out.some((o) => o.t === B[j].t)) out.push({ t: B[j].t, p: p.p, x }); break; }
    }
    return out.sort((p, q) => p.t - q.t);
  }

  // D: { m15, h1 } closed candles only, all known at time t. Everything his order needs, in his order
  function read(D, t, opt = {}) {
    const h1 = D.h1, m15 = D.m15.slice(-400), dd = days(h1), full = (B, len) => (B.length && B[B.length - 1].t + len > t ? B.slice(0, -1) : B), dayDone = E.dayClose(t - 1) <= t;
    const D1 = dayDone ? dd : dd.slice(0, -1), W1 = weeks(D1), h4 = full(E.resample(h1, 14400), 14400), last = m15[m15.length - 1], c = last.c;
    const T = { w: trend(W1, 1), d: trend(D1), h4: trend(h4) }, dir = T.d.dir && T.d.dir === T.h4.dir ? T.d.dir : 0, a1 = E.atr(h1), a15 = E.atr(m15);
    const e9 = E.ema(m15, 9), e15 = E.ema(m15, 15), n = m15.length - 1, R = { t, c, T, dir, a1, a15, e9: e9[n], e15: e15[n], state: 'mixed', why: {} };
    const L = m15.slice(-8), both = L.filter((b) => b.c > b.o).length; R.side = Math.abs(e15[n] - e15[n - 8]) < SET.flat * a15 && both > 1 && both < 7;
    const H = h1.slice(-360), P = legs(H, a1), Z = zones(h1.slice(-300), a1); R.zones = [-1, 1].map((s) => Z.filter((z) => z.side === s && (s < 0 ? z.hi > c : z.lo < c)).sort((p, q) => (s < 0 ? p.lo - q.lo : q.hi - p.hi))[0] || null);
    if (!dir) return R;
    // the last leg with the trend and how much of it price has taken back
    const s = dir, live = P[P.length - 1], k = live.up === (s > 0) ? P.length - 1 : P.length - 2, B1 = P[k], A = P[k - 1]; if (!A) return R;
    const size = Math.abs(B1.p - A.p), lvl = (f) => B1.p - s * size * f, after = m15.filter((b) => b.t >= B1.t + (B1.t % 3600 ? 0 : 3600)); // the hour that made the turn is left out
    const deep = after.reduce((m, b) => Math.max(m, (B1.p - (s > 0 ? b.l : b.h)) * s / size), 0), shut = after.reduce((m, b) => Math.max(m, (B1.p - b.c) * s / size), 0);
    const top = after.reduce((m, b) => (m == null || (s > 0 ? b.l < m.p : b.h > m.p) ? { p: s > 0 ? b.l : b.h, t: b.t } : m), null);
    R.leg = { a: A, b: B1, size, f50: lvl(0.5), f61: lvl(0.61), f78: lvl(0.78), now: (B1.p - c) * s / size, deep }; R.top = top;
    const mine = Z.filter((z) => z.side === s && (s < 0 ? z.lo > B1.p : z.hi < B1.p)), hit = top && mine.find((z) => (s < 0 ? top.p >= z.lo && top.p <= z.hi + a1 * 0.5 : top.p <= z.hi && top.p >= z.lo - a1 * 0.5)) || null; R.hit = hit;
    const sw = top ? sweeps(m15, -s, B1.t) : []; R.sweeps = sw;
    // the trigger: the first 15m close on the trend side of both EMAs, with a candle of that color
    const good = (i) => (m15[i].c - Math.max(e9[i], e15[i]) * (s > 0) - Math.min(e9[i], e15[i]) * (s < 0)) * s > 0 && (m15[i].c - m15[i].o) * s > 0;
    let g = -1; for (let i = n; i > Math.max(20, n - 40); i--) if (good(i) && (m15[i - 1].c - (s > 0 ? Math.max(e9[i - 1], e15[i - 1]) : Math.min(e9[i - 1], e15[i - 1]))) * s <= 0) { g = i; break; }
    const inZone = deep >= HIS.fib[0], afterTop = g >= 0 && top && m15[g].t >= top.t, back = deep < HIS.over || (B1.p - c) * s / size < HIS.fib[1];
    R.why = { fib: inZone, zone: !!hit, sweep: sw.length > 0, close: afterTop && good(n) || (afterTop && (c - e15[n]) * s > 0) };
    R.count = Object.values(R.why).filter(Boolean).length; R.broken = shut >= 1; R.dollar = opt.dollar || 0;
    const news = opt.news != null && opt.news - t <= HIS.news && opt.news > t; R.news = news;
    if (R.broken) { R.state = 'broken'; return R; }
    if (!inZone) { R.state = 'pullback'; return R; }
    if (!R.why.close) { R.state = back ? 'close' : 'deep'; return R; }
    // entry at the close of the trigger candle, stop behind the zone or the pullback's end, target 1:2
    const x = m15[g], stop = (hit ? (s < 0 ? Math.max(hit.hi, top.p) : Math.min(hit.lo, top.p)) : top.p) - s * SET.buffer * a1, risk = Math.abs(x.c - stop);
    R.trade = { t: x.t + 900, side: s, entry: x.c, stop, risk, target: x.c + s * HIS.rr * risk, candle: s < 0 ? Math.max(x.h, m15[g - 1].h) : Math.min(x.l, m15[g - 1].l) };
    if (!back) R.state = 'deep'; else if (R.count < SET.reasons) R.state = 'weak'; else if (news) R.state = 'news'; else if (R.side) R.state = 'side'; else R.state = n - g < SET.fresh && (c - x.c) * s < risk * 0.5 ? 'enter' : 'late';
    return R;
  }
  // The first thing he looks at, and the only part that pointed the right way a little more often than a coin (research/day15_direction_test.js):
  // the Week, Day and 4H trend. All three the same: that side. Anything else: no side. h1: 1H candles closed at time t
  function three(h1, t) {
    if (h1.length < 1400) return null; const H = h1.slice(-1500), D = days(H).filter((b) => b.d < E.goldDay(t)), h4 = E.resample(H, 14400); if (h4[h4.length - 1].t + 14400 > t) h4.pop();
    const T = [trend(weeks(D), 1).dir, trend(D).dir, trend(h4).dir]; return { T, dir: T[0] && T[0] === T[1] && T[1] === T[2] ? T[0] : 0 };
  }
  // Cuts candles to what was closed at time t
  const cut = (F, t) => { const f = (B, len, max) => { let l = 0, h = B.length; while (l < h) { const m = (l + h) >> 1; if (B[m].t + len <= t) l = m + 1; else h = m; } return B.slice(max ? Math.max(0, l - max) : 0, l); }; return { m15: f(F.m15, 900, 400), h1: f(F.h1, 3600) }; };
  // Every past signal between two times, and how each ended. One trade at a time; if one candle touches both, it counts as the stop
  function past(F, from, to, cost = 0) {
    const out = []; let busy = 0, seen = 0;
    for (const b of F.m15) {
      const t = b.t + 900; if (t < from || t > to || t < busy) continue; const D = cut(F, t); if (D.m15.length < 300 || D.h1.length < 600) continue;
      const r = read(D, t); if (r.state !== 'enter' || r.trade.t !== t || r.leg.b.t === seen) continue; seen = r.leg.b.t; // one signal for one pullback
      const z = { ...r.trade, count: r.count, why: r.why, hit: null, end: null, R: null }; for (const x of F.m15) { if (x.t < t) continue; const s = z.side; if (s > 0 ? x.l <= z.stop : x.h >= z.stop) { z.hit = 'stop'; z.R = -1; } else if (s > 0 ? x.h >= z.target : x.l <= z.target) { z.hit = 'target'; z.R = HIS.rr; } if (z.hit) { z.end = x.t + 900; z.R -= cost / z.risk; break; } }
      busy = z.end || Infinity; out.push(z);
    }
    return out;
  }
  const api = { SET, HIS, SRC, trend, legs, zones, sweeps, read, three, cut, past };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; root.Mayank = api;
})(typeof window !== 'undefined' ? window : globalThis);
