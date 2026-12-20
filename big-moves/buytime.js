// Live "best time to buy" panel.
// Rules come from our backtest of Naren's MT5 XAUUSD data, Jan 2019 to Dec 2026, costs included:
//  1. Asia-hours drift: buy at the 6 PM New York reopen only if the US session (8:20 AM to 5 PM NY) closed up; sell at 2 AM NY.
//  2. Asian range breakout: mark 8 PM to 2 AM NY high/low, trade the break 2 AM to 11 AM NY, close by 3 PM NY.
//  3. Avoid new buys 8 AM to noon NY (weakest hours since 2023).
// All rules are anchored to New York time and shown in the visitor's chosen time zone (window.GM_TZ).
(function () {
  const box = document.getElementById('buytime');
  if (!box) return;
  const NY = 'America/New_York';
  const W = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const nyFmt = new Intl.DateTimeFormat('en-US', { timeZone: NY, hour: 'numeric', minute: 'numeric', hour12: false, weekday: 'short' });
  const ny = (d) => { const p = {}; for (const x of nyFmt.formatToParts(d)) p[x.type] = x.value; return { wd: W[p.weekday], m: (+p.hour % 24) * 60 + +p.minute }; };
  const tz = () => window.GM_TZ || Intl.DateTimeFormat().resolvedOptions().timeZone || NY;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const tLocal = (d) => d.toLocaleTimeString('en-US', { timeZone: tz(), hour: 'numeric', minute: '2-digit' });
  const dayLocal = (d, now) => {
    const k = (x) => x.toLocaleDateString('en-CA', { timeZone: tz() });
    const a = k(d), b = k(now), t = k(new Date(now.getTime() + 864e5));
    if (a === b) return 'Today';
    if (a === t) return 'Tomorrow';
    return d.toLocaleDateString('en-US', { timeZone: tz(), weekday: 'long', month: 'short', day: 'numeric' });
  };
  const H = (h, m = 0) => h * 60 + m;

  // Scheduled actions, in New York wall time. days = NY weekdays the action happens on.
  const EVENTS = [
    { id: 'check', at: H(16, 55), days: [0, 1, 2, 3, 4], kind: 'check', title: 'Check the US session', text: 'Is gold above its price at the US open (8:20 AM New York)? If yes, tonight is a buy.' },
    { id: 'buy', at: H(18), days: [0, 1, 2, 3, 4], kind: 'buy', title: 'Best time to buy', text: 'Market reopens. Buy only if the US session closed up (or on Sunday, if Friday did).' },
    { id: 'range', at: H(20), days: [0, 1, 2, 3, 4], kind: 'info', title: 'Start marking the Asian range', text: 'Track the high and low until the London open.' },
    { id: 'sell', at: H(2), days: [1, 2, 3, 4, 5], kind: 'sell', title: 'Sell the overnight buy', text: 'London opens. Close the long from the reopen.' },
    { id: 'brk', at: H(2), days: [1, 2, 3, 4, 5], kind: 'buy', title: 'Breakout window opens', text: 'Buy stop above the Asian high, sell stop below the low. Stop at the other side, target 2x risk.' },
    { id: 'avoid', at: H(8), days: [1, 2, 3, 4, 5], kind: 'avoid', title: 'Avoid new buys', text: 'US morning and data releases: weakest hours since 2023.' },
    { id: 'brkend', at: H(11), days: [1, 2, 3, 4, 5], kind: 'info', title: 'Breakout window closes', text: 'Cancel unfilled breakout orders.' },
    { id: 'flat', at: H(15), days: [1, 2, 3, 4, 5], kind: 'sell', title: 'Close breakout trades', text: 'Be flat before the afternoon.' }
  ];

  function status(n) {
    const { wd, m } = n;
    const closed = wd === 6 || (wd === 0 && m < H(18)) || (wd === 5 && m >= H(17)) || (m >= H(17) && m < H(18));
    if (closed) return { kind: 'closed', label: 'Market closed', text: 'Gold is on its break. The next buy chance is the reopen.' };
    if (m >= H(18) && m < H(19)) return { kind: 'buy', label: 'Buy window', text: 'This is the strongest hour of the day: gold rose in it on 57% of days. Buy only if the US session closed up.' };
    if (m >= H(19) || m < H(2)) return { kind: 'hold', label: 'Asian session: hold', text: 'Gold has tended to rise in these hours. Hold any reopen buy and mark the range until the London open.' };
    if (m < H(8)) return { kind: 'buy', label: 'Breakout window', text: 'Trade a break of the Asian range. The overnight buy should be closed.' };
    if (m < H(12)) return { kind: 'avoid', label: 'Avoid new buys', text: 'US morning: the weakest hours since 2023. Breakout orders expire at 11 AM New York.' };
    if (m < H(15)) return { kind: 'info', label: 'Wind down', text: 'Close breakout trades by 3 PM New York.' };
    return { kind: 'check', label: 'Get ready', text: 'Near 5 PM New York, check whether gold is above its 8:20 AM price. That decides tonight\'s buy.' };
  }

  // Next occurrences of each event: walk forward minute by minute in 5-minute steps (8 days = 2304 steps).
  function upcoming(now, count, only) {
    const out = [], start = Math.ceil(now.getTime() / 300000) * 300000;
    for (let t = start; t < now.getTime() + 8 * 864e5 && out.length < count; t += 300000) {
      const d = new Date(t), n = ny(d);
      for (const e of EVENTS) if ((!only || e.id === only) && e.at === n.m && e.days.includes(n.wd)) out.push({ e, d });
    }
    return out;
  }
  const until = (ms) => {
    const m = Math.max(0, Math.round(ms / 60000)), h = Math.floor(m / 60), r = m % 60;
    return h >= 24 ? `${Math.floor(h / 24)} d ${h % 24} h` : h ? `${h} h ${r} min` : `${r} min`;
  };

  function draw() {
    const now = new Date(), n = ny(now), s = status(n);
    const next = upcoming(now, 6);
    const buy = upcoming(now, 1, 'buy')[0];
    const dateStr = now.toLocaleDateString('en-US', { timeZone: tz(), weekday: 'long', month: 'long', day: 'numeric' });
    const rows = next.map((x) => `<li class="${x.e.kind}"><span class="t num">${esc(dayLocal(x.d, now))}, ${esc(tLocal(x.d))}</span><span><b>${esc(x.e.title)}</b> ${esc(x.e.text)}</span><span class="in num">in ${esc(until(x.d - now))}</span></li>`).join('');
    box.innerHTML = `<div class="top"><div><div class="k"><span class="dot"></span>Best time to buy, live · ${esc(dateStr)}, ${esc(tLocal(now))}</div>
      <div class="big">${esc(s.label)}<span class="lvl ${s.kind === 'buy' ? 'act' : s.kind === 'avoid' ? 'avoid' : s.kind === 'closed' ? 'closed' : 'good'}">${s.kind === 'buy' ? 'Act' : s.kind === 'avoid' ? 'Avoid' : s.kind === 'closed' ? 'Closed' : 'Watch'}</span></div>
      <p class="bt-now">${esc(s.text)}</p></div>
      <div class="nx">${s.label === 'Buy window' ? '<b>This is the buy window now.</b><br>It lasts one hour from the reopen.<br>' : ''}${buy ? `Next best time to buy<br><b>${esc(dayLocal(buy.d, now))} at ${esc(tLocal(buy.d))}</b><br><span class="num">in ${esc(until(buy.d - now))}</span>` : ''}</div></div>
      <ol class="bt-list">${rows}</ol>
      <div class="hint" style="margin-top:8px">From our backtest of 5-minute, 15-minute and 1-hour XAUUSD bars, Jan 2019 to Dec 2026, costs included. Edges are small and only pay over many trades. Not financial advice.</div>`;
  }
  let lastTz = null, lastMin = -1;
  draw();
  setInterval(() => { const m = Math.floor(Date.now() / 60000); if (m !== lastMin || tz() !== lastTz) { lastMin = m; lastTz = tz(); draw(); } }, 1000);
})();
