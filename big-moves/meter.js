// The Move Meter under the live chart: the chance, 0 to 100, that gold moves 0.4% up OR down in the next 60 minutes.
// It is about size only. It never says up or down, and it is not a buy or sell signal.
// The formula was fitted on 2023 to 2025 spot gold (Dukascopy, 5m candles) and checked once on 2026. Do not edit the numbers by hand.
// This page's candles come from a gold perpetual, where the meter has not been tested. The card says so.
(function () {
  const E = typeof window === 'undefined' ? require('./engine.js') : window.GoldEngine;
  const HOUR = 3600, DAY = 86400, STEP = 300, MOVE = 0.004, SHOW = 36;
  const BASE = 19.681627, ATR = 2.058405, LAST_HOUR = 0.240833, LAST_DAY = 0.624621, YESTERDAY = 0.258458;
  const HALF_HOUR = [-0.315282, 0.109037, 0.489962, 0.393093, 0.322220, 0.156711, 0.136774, 0.024511, -0.550124, -0.637803, -0.536796, -0.158229, -0.137286, -0.150995, 0.167505, 1.826649, 1.952123, 1.270861, 1.473999, 1.027446, 0.184019, -0.199866, -0.468127, -0.741273, -0.967721, -0.720632, -0.462220, -0.529401, -0.320732, -0.241509, -0.662901, -1.283660, 0, 0, -0.002239, -0.002239, -0.144029, -0.357749, 0.348698, 0.809196, 0.737150, 0.797138, 0.397644, -0.143682, -0.413639, -0.654218, -1.146828, -0.783007]; // from midnight in New York
  const WEEKDAY = [0, -0.158432, 0.040515, 0.051798, 0.014962, 0.049903, 0]; // Sunday to Saturday, the gold day
  // how often the move really came on 2026 spot prices: [readings below, times in 100]
  const PAST = [[10, 8, 'under 10'], [25, 18, '10 to 25'], [50, 38, '25 to 50'], [75, 59, '50 to 75'], [101, 86, 'over 75']];
  const ln = (x) => Math.log(Math.max(x, 1e-6));

  // The test only used candles with a full open hour after them, so the hour before a close has no reading.
  const hasHour = (t) => E.isOpen(t) && E.isOpen(t + HOUR);

  // closed: finished 5m candles, oldest first. Returns one reading for each of the last `count` candles, null where there is none.
  function readings(closed, count) {
    const n = closed.length, tr = closed.map((b, i) => (i ? Math.max(b.h - b.l, Math.abs(b.h - closed[i - 1].c), Math.abs(b.l - closed[i - 1].c)) : b.h - b.l));
    const atr = []; tr.forEach((x, i) => atr.push(i ? atr[i - 1] + (x - atr[i - 1]) / 14 : x));
    const index = new Map(closed.map((b, i) => [b.t, i])), out = [];
    const range = (from, to) => { let hi = -Infinity, lo = Infinity; for (let i = from; i <= to; i++) { hi = Math.max(hi, closed[i].h); lo = Math.min(lo, closed[i].l); } return hi - lo; };
    for (let i = Math.max(0, n - count); i < n; i++) {
      const { t, c } = closed[i]; if (i < 600 || !hasHour(t)) { out.push({ t, p: null }); continue; }
      let day = 0; for (let k = i - 275; k <= i; k++) day += tr[k]; day /= 276;
      const y = index.get(t - DAY), yesterday = y == null ? day / c * 3 : range(y + 1, y + 12) / closed[y].c; // the same coming hour, one day earlier
      const slot = (Math.floor((t - E.dayStart(E.goldDay(t))) / 1800) + 36) % 48; // the gold day starts at 18:00 in New York
      const z = BASE + HALF_HOUR[slot] + WEEKDAY[E.goldWeekday(t)] + ATR * ln(atr[i] / c) + LAST_HOUR * ln(range(i - 11, i) / c) + LAST_DAY * ln(day / c) + YESTERDAY * ln(yesterday);
      out.push({ t, p: 100 / (1 + Math.exp(-z)) });
    }
    return out;
  }
  if (typeof window === 'undefined') { module.exports = { readings, hasHour }; return; }

  window.MoveMeter = function (box, tzOf) {
    let L = [], price = 0, last = '', words = 'no reading now';
    const at = (t) => new Date(t * 1000).toLocaleString('en-US', { timeZone: tzOf(), hour: 'numeric', minute: '2-digit' }), kind = (p) => (p >= 75 ? 'act' : p >= 50 ? 'good' : '');
    const put = (html) => { if (html !== last) box.innerHTML = last = html; };
    const none = (title, text) => { words = `no reading now. ${text}`; put(`<p class="hk">Move Meter</p><h3>${title}</h3><p class="mt">${text}</p>`); };
    return {
      update(closed) { L = readings(closed, SHOW); price = closed[closed.length - 1].c; },
      // A number is shown only while it is live: main feed, connected, and made from the candle that closed last.
      draw(feed) {
        const now = Date.now() / 1000, x = L[L.length - 1];
        if (!E.isOpen(now)) return none('Gold is closed', 'The meter returns when gold opens.');
        if (feed.ok && feed.source !== 'main') return none('No reading now', 'The main price feed is down. The backup is a gold token, and the meter is not made for it.');
        if (!x || !feed.ok) return none('Reading the live candles', 'The meter needs the last few days of 5 minute candles.');
        if (!hasHour(x.t)) return none('No reading in the last hour', 'Gold closes in about an hour or less. The meter was not tested there.');
        if (!feed.fresh() || now - x.t > 3 * STEP || x.p == null) return none('No live reading now', 'The live candles are late. The meter returns when they do.');
        const n = Math.round(x.p), usd = Math.round(price * MOVE), past = PAST.find((r) => x.p < r[0]);
        words = `${n} in 100 chance that gold moves $${usd} (0.4%) or more, up or down, by ${at(x.t + STEP + HOUR)}. Made at the ${at(x.t + STEP)} candle close`;
        const bar = (r, i) => `<i class="${r.p == null ? 'off' : kind(r.p)}${i === L.length - 1 ? ' now' : ''}" style="height:${r.p == null ? 2 : Math.max(2, r.p).toFixed(1)}%" title="${at(r.t + STEP)}: ${r.p == null ? 'no reading' : Math.round(r.p)}"></i>`;
        put(`<p class="hk">Move Meter, ${at(x.t + STEP)} to ${at(x.t + STEP + HOUR)}</p><h3>${n} in 100 chance of a $${usd} move <em class="${kind(x.p)}">Up or down, it cannot tell</em></h3>`
          + `<div class="mb" role="img" aria-label="Move Meter after each 5 minute candle since ${at(L[0].t + STEP)}. Now ${n} out of 100.">${L.map(bar).join('')}</div><div class="mx" aria-hidden="true"><span>${at(L[0].t + STEP)}</span><span>Line: 50 in 100</span><span>Now</span></div>`
          + `<p class="mt"><b>Not a buy or sell signal.</b> It only says how likely gold is to move 0.4% in the next hour, from the time of day and the size of recent candles. It updates when a 5 minute candle closes.</p>`
          + `<p class="mt">On 2026 spot gold prices, readings ${past[2]} came true ${past[1]} of 100 times. This page uses the price of a gold perpetual, where the meter has not been tested yet.</p>`);
      },
      words: () => `MOVE METER (size only, never a direction, not a buy or sell signal, tested on spot gold but not on this feed): ${words}.\n`,
    };
  };
})();
