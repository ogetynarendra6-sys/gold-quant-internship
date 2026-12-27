// Our buy and sell model for the Prediction page: a failed break of a 15 minute level, with the 1H and 4H trend.
// The same rules as our one-year test (research/day19_fakeout_test.js). Pure functions, no page access. Every rule reads closed candles only.
//   Level: a 15m high or low that is the most extreme of itself and the 4 candles on each side. Used for 2 days, or until its first break is over.
//   Failed break: a 5m candle trades past the level, and that candle or one of the next 6 closes back inside: right color, body at least
//     half of the candle, close past the body of the candle before it.
//   Trend: the last closed 1H and 4H candles both point the same way. A trend turns when a close passes the last swing (2 candles on each side).
//   Entry at that close, stop behind the break plus a tenth of an average candle, target twice the risk, out after 288 candles, one trade at a time.
//   Two filters, both picked after seeing the past results, so they are not proven: enter only from 12:30 to 17:30 UTC (05:30 to 10:30 in Denver
//     in winter), and skip a stop smaller than one average candle. A skipped signal does not count as a trade.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GoldFakeout = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const SET = { cost: 0.3, rr: 2, k: 4, life: 2 * 86400, wait: 6, max: 288, from: 12.5 * 3600, to: 17.5 * 3600 }; // from and to: seconds of the UTC day, the test used fixed UTC hours

  function group(B, sec) {
    const out = []; let x = null;
    for (const b of B) { const t = Math.floor(b.t / sec) * sec; if (x && x.t === t) { x.h = Math.max(x.h, b.h); x.l = Math.min(x.l, b.l); x.c = b.c; } else out.push(x = { t, o: b.o, h: b.h, l: b.l, c: b.c }); }
    return out;
  }
  // at: when the swing is known, p: price, s: 1 a high, -1 a low, b: where the body of that candle ends, only to draw the zone
  function swings(B, sec, k) {
    const out = [];
    for (let i = k; i < B.length - k; i++) {
      let hi = true, lo = true; for (let j = i - k; j <= i + k; j++) { if (B[j].h > B[i].h) hi = false; if (B[j].l < B[i].l) lo = false; }
      const at = B[i + k].t + sec; if (hi) out.push({ at, p: B[i].h, s: 1, t: B[i].t, b: Math.max(B[i].o, B[i].c) }); if (lo) out.push({ at, p: B[i].l, s: -1, t: B[i].t, b: Math.min(B[i].o, B[i].c) });
    }
    return out;
  }
  // The direction at the close of every candle, and a function that reads the last closed one at any time
  function trend(B, sec) {
    const W = swings(B, sec, 2), T = [], D = []; let j = 0, hi = null, lo = null, d = 0;
    for (const x of B) {
      for (; j < W.length && W[j].at <= x.t; j++) if (W[j].s > 0) hi = W[j].p; else lo = W[j].p;
      if (hi != null && x.c > hi) d = 1; if (lo != null && x.c < lo) d = -1; T.push(x.t + sec); D.push(d);
    }
    const f = (t) => { let a = 0, b = T.length; while (a < b) { const m = (a + b) >> 1; if (T[m] <= t) a = m + 1; else b = m; } return a ? D[a - 1] : 0; };
    f.hi = hi; f.lo = lo; return f; // the last swings: a close past the other one turns the trend
  }

  const inHours = (t) => t % 86400 >= SET.from && t % 86400 < SET.to;

  // B: closed 5m candles. h1: older 1H candles, so the trends start earlier than B. run: the candle still open, it can only end a trade.
  // all: true leaves the two filters out, as in the first one-year test
  function read(B, h1, run, all) {
    const own = group(B, 3600), H = h1 && h1.length && own.length > 1 ? h1.filter((b) => b.t < own[1].t).concat(own.slice(1)) : own;
    const t1 = trend(H, 3600), t4 = trend(group(H, 14400), 14400), W = swings(group(B, 900), 900, SET.k), P = run ? B.concat(run) : B, calls = [], skipped = [];
    let act = [], n = 0, busy = -1;
    for (let i = 60; i < B.length; i++) {
      const b = B[i], q = B[i - 1], t = b.t + 300; for (; n < W.length && W[n].at <= b.t; n++) act.push({ ...W[n], from: null, used: false });
      act = act.filter((a) => t - a.at < SET.life && !a.used); let hit = null;
      for (const a of act) {
        if (a.from == null && (a.s > 0 ? b.h > a.p : b.l < a.p)) a.from = i; if (a.from == null) continue; if (i - a.from > SET.wait) { a.used = true; continue; }
        const back = a.s > 0 ? b.c < a.p && b.c < b.o && b.c < Math.min(q.o, q.c) : b.c > a.p && b.c > b.o && b.c > Math.max(q.o, q.c);
        if (back && Math.abs(b.c - b.o) >= 0.5 * (b.h - b.l)) { a.used = true; hit = a; }
      }
      if (!hit || i <= busy || t1(t) !== -hit.s || t4(t) !== -hit.s) continue;
      let size = 0, end = hit.s > 0 ? -Infinity : Infinity; for (let j = i - 20; j < i; j++) size += (B[j].h - B[j].l) / 20; for (let j = hit.from; j <= i; j++) end = hit.s > 0 ? Math.max(end, B[j].h) : Math.min(end, B[j].l);
      const side = -hit.s, stop = end - side * 0.1 * size, risk = Math.abs(b.c - stop), z = { t, bar: b.t, side, level: hit.p, body: hit.b, from: B[hit.from].t, end0: end, born: hit.t, entry: b.c, stop, target: b.c + side * SET.rr * risk, risk, r: null, end: null };
      const why = all ? null : !inHours(t) ? 'hours' : risk < size ? 'stop' : null; if (why) { skipped.push({ ...z, why }); continue; }
      let j = i + 1; for (; j < P.length && j <= i + SET.max; j++) { const x = P[j]; if (side > 0 ? x.l <= stop : x.h >= stop) z.r = -1; else if (side > 0 ? x.h >= z.target : x.l <= z.target) z.r = SET.rr; else if (j === i + SET.max && j < B.length) z.r = side * (x.c - b.c) / risk; if (z.r != null) break; }
      if (z.r == null) busy = Infinity; else { z.end = P[j].t; z.net = z.r - SET.cost / risk; busy = j; } calls.push(z);
    }
    const last = B[B.length - 1], t = last ? last.t + 300 : 0;
    return { t, calls, skipped, open: calls.find((z) => z.r == null) || null, h1: t1(t), h4: t4(t), levels: act.filter((a) => !a.used).map((a) => ({ p: a.p, b: a.b, s: a.s, t: a.t, broken: a.from != null, from: a.from != null ? B[a.from].t : null, left: a.from != null ? SET.wait - (B.length - 1 - a.from) : null })) };
  }
  // The three parts of the entry, 30%, 50% and 20%. He gives only the sizes. Where the second and third go is ours and was not in the test,
  // which entered everything at the first price. 50%: a candle closes past the end of the signal candle. 20%: the first small step back after that.
  function parts(B, z) {
    const i = B.findIndex((b) => b.t === z.bar), out = [{ n: 30, t: z.bar, p: z.entry }]; if (i < 0) return out; const past = z.side > 0 ? B[i].h : B[i].l;
    for (let j = i + 1; j < B.length && out.length < 3 && !(z.end && B[j].t >= z.end); j++) { const b = B[j]; if (out.length === 1 ? (b.c - past) * z.side > 0 : (b.c - b.o) * z.side < 0 && (b.c - z.entry) * z.side > 0) out.push({ n: out.length === 1 ? 50 : 20, t: b.t, p: b.c }); }
    return out;
  }
  return { SET, inHours, group, swings, trend, read, parts };
});
