// The card above the live map: how far gold usually moves in each hour of today, in the visitor's time zone. Same prices (data.js) and same groups as the first study on research.html.
// The usual move belongs to the hour in New York, where gold's day is set, so everyone sees the same number at the same moment, also when their clocks change on other dates.
// It is about size only. It never says up or down.
(function () {
  const E = window.GoldEngine, box = document.getElementById('hrs'), DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], HOUR = 3600;
  const NAME = { act: 'Big moves', good: 'Active', quiet: 'Quiet', avoid: 'Very quiet' }, group = (c) => (!c ? 'closed' : c >= 19 ? 'act' : c >= 15 ? 'good' : c < 10 ? 'avoid' : 'quiet');
  const reader = (tz) => { const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'long', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }); return (t) => { const p = {}; for (const x of f.formatToParts(new Date(t * 1000))) p[x.type] = x.value; return { wd: DAY.indexOf(p.weekday), d: +p.day, h: +p.hour, m: +p.minute }; }; };
  const local = reader(window.GM_TZ), ny = reader('America/New_York'), med = (a) => { const s = a.sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  let W = null, from = '', last = ''; // W[weekday][hour] in New York: the usual range in dollars, 0 when gold is closed
  function read(R) {
    const B = DAY.map(() => Array.from({ length: 24 }, () => [])); R.t.forEach((t, i) => { const x = ny(t); B[x.wd][x.h].push(R.rng[i]); }); W = B.map((d) => d.map((a) => (a.length < 5 ? 0 : med(a))));
    const mon = (t) => new Date(t * 1000).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }); from = `${mon(R.t[0])} to ${mon(R.t[R.t.length - 1])}`;
  }
  const clock = (x) => `${x.h % 12 || 12}${x.m ? ':' + String(x.m).padStart(2, '0') : ''} ${x.h < 12 ? 'AM' : 'PM'}`, span = (t) => `${clock(local(t))} to ${clock(local(t + HOUR))}`;
  function draw() {
    if (!W) return; const now = Date.now() / 1000, H0 = Math.floor(now / HOUR) * HOUR, n = local(H0), open = E.isOpen(now); // in India an hour of prices runs from half past to half past
    const at = (k) => { const t = H0 + k * HOUR, q = ny(t); return { ...local(t), t, k, v: E.isOpen(t) ? W[q.wd][q.h] : 0 }; }; // k hours from now; holidays and early closes count as closed
    const today = []; for (let k = -25; k <= 25; k++) { const x = at(k); if (x.d === n.d) today.push(x); } // 23 or 25 hours on the days the clocks change
    const c = open ? at(0).v : 0, g = group(c), top = Math.max(1, ...today.map((x) => x.v));
    let nx = null; for (let k = 1; k <= 168 && !nx; k++) { const x = at(k); if (group(x.v) === 'act') nx = x; }
    const day = (x, k) => (x.d === n.d ? 'today' : x.wd === (n.wd + 1) % 7 && k < 48 ? 'tomorrow' : DAY[x.wd]), end = E.dayClose(now), e = local(end), early = open && end - E.dayStart(E.goldDay(now)) < 22 * HOUR;
    const html = `<div class="ht"><div><p class="hk">Right now, ${DAY[n.wd]} ${span(H0)}, ${window.GoldZone.name(window.GM_TZ)}</p><h3>${c ? `This hour gold usually moves $${Math.round(c)}` : 'Gold is closed now'}${c ? ` <em class="${g}">${NAME[g]}</em>` : ''}</h3></div>`
      + `<p class="hn">${g === 'act' ? '<b>One of the biggest hours</b>' : nx ? `Next big hour <b>${day(nx, nx.k)} at ${clock(nx)}</b>` : ''}${early ? ` <span>Gold closes early, ${day(e, 0)} at ${clock(e)}</span>` : ''}</p></div>`
      + `<div class="hb" role="img" aria-label="Usual move in each hour today: ${today.filter((x) => x.v).map((x) => `${clock(x)} $${Math.round(x.v)}`).join(', ')}">${today.map((x) => `<div class="${group(x.v)}${x.k ? '' : ' now'}" title="${span(x.t)}: ${x.v ? 'usually $' + Math.round(x.v) : 'closed'}"><span>${x.v ? '$' + Math.round(x.v) : ''}</span><i style="height:${x.v ? Math.max(4, Math.round((x.v / top) * 62)) : 3}px"></i><small>${!x.k ? 'Now' : x.h % (x.m ? 6 : 3) || Math.abs(x.k) < (x.m ? 4 : 2) ? '' : clock(x).replace(/ (.)M/, (_, a) => a.toLowerCase())}</small></div>`).join('')}</div>`
      + `<p class="hf">Usual high to low in each hour of today, ${from}. Orange means bigger moves, not up or down.</p>`;
    if (html !== last) { box.innerHTML = last = html; box.hidden = false; }
  }
  window.goldHours = () => { if (!W) return ''; const x = [...box.querySelectorAll('.hk,h3,.hn')].map((e) => e.textContent).join('. '); return `HOW FAR GOLD USUALLY MOVES AT THIS HOUR (size only, never a direction): ${x}\n`; };
  const s = document.createElement('script'); s.src = 'data.js?v=20261218e'; s.onload = () => { read(window.GM.R); draw(); setInterval(draw, 10000); }; s.onerror = () => { box.hidden = true; }; document.body.append(s);
})();
