// The card above the live map: how far gold usually moves in each hour of this weekday. Same prices (data.js), same groups and same hours as the first study on research.html.
// It is about size only. It never says up or down.
(function () {
  const E = window.GoldEngine, box = document.getElementById('hrs'), DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], tz = window.GM_TZ;
  const NAME = { act: 'Big moves', good: 'Active', quiet: 'Quiet', avoid: 'Very quiet' }, group = (c) => (!c ? 'closed' : c >= 19 ? 'act' : c >= 15 ? 'good' : c < 10 ? 'avoid' : 'quiet');
  const fmt = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'long', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });
  const local = (t) => { const p = {}; for (const x of fmt.formatToParts(new Date(t * 1000))) p[x.type] = x.value; return { wd: DAY.indexOf(p.weekday), h: +p.hour, m: +p.minute }; };
  const med = (a) => { const s = a.sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  let W = null, M = 0, from = '', last = ''; // W[weekday][hour]: the usual range in dollars, 0 when gold is closed. M: minutes past the hour where an hour starts in this time zone
  function read(R) {
    const B = DAY.map(() => Array.from({ length: 24 }, () => [])), mins = {}; R.t.forEach((t, i) => { const x = local(t); mins[x.m] = (mins[x.m] || 0) + 1; B[x.wd][x.h].push(R.rng[i]); });
    M = +Object.keys(mins).sort((a, b) => mins[b] - mins[a])[0]; W = B.map((d) => d.map((a) => (a.length < 5 ? 0 : med(a))));
    const mon = (t) => new Date(t * 1000).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }); from = `${mon(R.t[0])} to ${mon(R.t[R.t.length - 1])}`;
  }
  const clock = (h, m = M) => `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''} ${h < 12 ? 'AM' : 'PM'}`, span = (h) => `${clock(h)} to ${clock((h + 1) % 24)}`;
  function draw() {
    if (!W) return; const now = Date.now() / 1000, n = local(now - M * 60), H0 = Math.floor((now - M * 60) / 3600) * 3600 + M * 60;
    const at = (k) => { const t = H0 + k * 3600, x = local(t - M * 60); return { ...x, k, v: E.isOpen(t) ? W[x.wd][x.h] : 0 }; }; // k hours from now; holidays and early closes count as closed
    const today = Array.from({ length: 24 }, (_, h) => at(h - n.h)), c = E.isOpen(now) ? today[n.h].v : 0, g = group(c), top = Math.max(1, ...today.map((x) => x.v));
    let nx = null; for (let k = 1; k <= 168 && !nx; k++) { const x = at(k); if (group(x.v) === 'act') nx = x; }
    const day = nx && (nx.k + n.h < 24 ? 'today' : nx.k + n.h < 48 ? 'tomorrow' : DAY[nx.wd]), end = E.dayClose(now), e = local(end), early = E.isOpen(now) && end - E.dayStart(E.goldDay(now)) < 22 * 3600;
    const html = `<div class="ht"><div><p class="hk">Right now, ${DAY[n.wd]} ${span(n.h)}</p><h3>${c ? `This hour gold usually moves $${Math.round(c)}` : 'Gold is closed now'}${c ? ` <em class="${g}">${NAME[g]}</em>` : ''}</h3></div>`
      + `<p class="hn">${g === 'act' ? '<b>One of the biggest hours</b>' : nx ? `Next big hour <b>${day} at ${clock(nx.h)}</b>` : ''}${early ? `<span>Gold closes early today, at ${clock(e.h, e.m)}</span>` : ''}</p></div>`
      + `<div class="hb" role="img" aria-label="Usual move in each hour today: ${today.filter((x) => x.v).map((x) => `${clock(x.h)} $${Math.round(x.v)}`).join(', ')}">${today.map((x, h) => `<div class="${group(x.v)}${h === n.h ? ' now' : ''}" title="${span(h)}: ${x.v ? 'usually $' + Math.round(x.v) : 'closed'}"><span>${x.v ? '$' + Math.round(x.v) : ''}</span><i style="height:${x.v ? Math.max(4, Math.round((x.v / top) * 62)) : 3}px"></i><small>${h === n.h ? 'Now' : h % 3 ? '' : (h % 12 || 12) + (h < 12 ? 'a' : 'p')}</small></div>`).join('')}</div>`
      + `<p class="hf">Usual high to low on a ${DAY[n.wd]}, ${from}. Orange means bigger moves, not up or down.</p>`;
    if (html !== last) { box.innerHTML = last = html; box.hidden = false; }
  }
  window.goldHours = () => { if (!W) return ''; const x = [...box.querySelectorAll('.hk,h3,.hn')].map((e) => e.textContent).join('. '); return `HOW FAR GOLD USUALLY MOVES AT THIS HOUR (size only, never a direction): ${x}\n`; };
  const s = document.createElement('script'); s.src = 'data.js?v=20261218e'; s.onload = () => { read(window.GM.R); draw(); setInterval(draw, 20000); }; s.onerror = () => { box.hidden = true; }; document.body.append(s);
})();
