// The Prediction page: the live gold chart with our buy and sell signals, and nothing else. All rules are in fakeout.js.
(function () {
  const E = window.GoldEngine, F = window.GoldFakeout, $ = (id) => document.getElementById(id), tz = window.GM_TZ; // zone.js
  const UP = '#0c7a3d', DN = '#c81e1e', INK = '#0b1b33', BLUE = '#1553e0', DAY = 86400, nowS = () => Date.now() / 1000;
  const M = (x) => '$' + x.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }), word = (d) => (d > 0 ? 'up' : d < 0 ? 'down' : 'not clear');
  const at = (t) => { const d = new Date(t * 1000), o = { timeZone: tz }, same = d.toLocaleDateString('en-US', o) === new Date().toLocaleDateString('en-US', o); return d.toLocaleString('en-US', { ...o, hour: 'numeric', minute: '2-digit', ...(same ? {} : { weekday: 'short', month: 'short', day: 'numeric' }) }); };
  const C = window.GoldChart($('chart'), () => tz, true), feed = window.GoldFeed(onFeed, 60);
  let tf = 300, R = null, calls = [], key = '', view = [], sel = -1, lastBar = 0; // sel: the signal in view, -1 is now

  // The last candle can still be open. It may end a trade, but it never starts one
  function work() {
    const B = feed.m5, z = B[B.length - 1], open = z.t + 300 > nowS(), shut = open ? B.slice(0, -1) : B;
    R = F.read(shut, feed.h1, open ? z : null);
    calls = R.calls.filter((c) => c.t > B[0].t + 3 * DAY); // the levels need a few days of candles before they are complete
    if (R.open && !calls.includes(R.open)) calls.push(R.open);
  }
  const near = () => { // the closest level on each side of price that is still waiting
    const c = feed.m5[feed.m5.length - 1].c, L = R.levels; return [L.filter((x) => x.s < 0 && (x.broken || x.p < c)).sort((a, b) => b.p - a.p)[0], L.filter((x) => x.s > 0 && (x.broken || x.p > c)).sort((a, b) => a.p - b.p)[0]];
  };

  function head() {
    const n = nowS(), open = E.isOpen(n), ok = open && feed.ok && feed.fresh(); $('live').className = 'live' + (ok ? ' on' : ''); $('live').lastElementChild.textContent = !open ? 'Market closed' : ok ? 'Live' : 'Connecting';
    if (!R) return; const z = R.open, c = feed.m5[feed.m5.length - 1].c, d = R.h1 === R.h4 ? R.h1 : 0, [lo, hi] = near(), l = d > 0 ? lo : hi, act = d > 0 ? 'buy' : 'sell';
    $('h').textContent = z ? `${z.side > 0 ? 'Buy' : 'Sell'} since ${at(z.t)}` : !open ? 'Gold is closed' : d ? `Wait to ${act}` : 'No trade now';
    const plan = !d ? `The 1 hour trend is <b>${word(R.h1)}</b> and the 4 hour trend is <b>${word(R.h4)}</b>. Both must point the same way.`
      : `The 1 hour and 4 hour trends are <b>${word(d)}</b>, so only a ${act} counts. ${!l ? `No ${d > 0 ? 'support' : 'resistance'} is close yet.` : l.broken ? `Price broke <b>${M(l.p)}</b>. If a strong ${d > 0 ? 'green' : 'red'} 5m candle closes back ${d > 0 ? 'above' : 'below'} it soon, it is a ${act}.` : `Price must go ${d > 0 ? 'below' : 'above'} <b>${M(l.p)}</b>, then a strong ${d > 0 ? 'green' : 'red'} 5m candle must close back ${d > 0 ? 'above' : 'below'} it.`}`;
    $('s').innerHTML = z ? `Entry <b>${M(z.entry)}</b>, stop <b>${M(z.stop)}</b>, target <b>${M(z.target)}</b>. Gold is ${M(c)} now.` : `${plan} Gold ${open ? 'is' : 'closed at'} ${M(c)}${open ? ' now' : ''}.`;
    if (feed.source === 'backup') $('s').innerHTML += ' <b>The main price feed is not answering.</b> These are prices of a gold token, which can sit $20 or more away from your broker.';
  }

  function draw(fit) {
    const B = tf === 300 ? feed.m5 : tf === 3600 ? E.hours(feed.m5, feed.h1, nowS() + 3600) : E.resample(feed.m5, tf), end = B[B.length - 1].t, fut = []; for (let i = 1; i <= 12; i++) fut.push(end + i * tf);
    view = B.map((b) => b.t); C.data(B, fut, tf); const S = [], z = R.open;
    for (const c of calls) {
      const t1 = c.end || fut[fut.length - 1], good = c.r > 0; S.push({ k: 'zone', back: 1, lo: Math.min(c.entry, c.target), hi: Math.max(c.entry, c.target), t: c.bar, t1, color: '#1f9d69' }, { k: 'zone', back: 1, lo: Math.min(c.entry, c.stop), hi: Math.max(c.entry, c.stop), t: c.bar, t1, color: '#e0454a' });
      const b = B[Math.max(0, view.findIndex((t) => t + tf > c.bar))]; S.push({ k: 'mark', t: c.bar, p: c.side > 0 ? b.l : b.h, up: c.side > 0, big: 1, clip: 1, color: c.side > 0 ? UP : DN, text: `${c.side > 0 ? 'BUY' : 'SELL'}${c.r == null ? '' : good ? ', won' : ', lost'}` });
    }
    let lim = null;
    if (z) { S.push({ k: 'line', p: z.entry, t: z.bar, color: INK, w: 2, right: 1, text: `Entry ${M(z.entry)}` }, { k: 'line', p: z.stop, t: z.bar, color: DN, w: 2, right: 1, text: `Stop ${M(z.stop)}` }, { k: 'line', p: z.target, t: z.bar, color: UP, w: 2, right: 1, text: `Target ${M(z.target)}` }); if (sel < 0) lim = [Math.min(z.stop, z.target), Math.max(z.stop, z.target)]; }
    else near().forEach((l, i) => l && S.push({ k: 'line', p: l.p, t: l.t, color: BLUE, w: 2, dash: [6, 4], right: 1, text: `${i ? 'Resistance' : 'Support'} ${M(l.p)}` }));
    C.shapes(S, lim); if (fit) go(); buttons();
  }
  const buttons = () => { $('prev').disabled = !calls.length || sel === 0; $('next').disabled = sel < 0 || sel === calls.length - 1; $('now').disabled = sel < 0; };
  function go() { // show the chosen signal in the middle, or the newest candles
    const wide = innerWidth < 760 ? 48 : 120; if (sel < 0) return C.zoom(wide);
    const i = view.findIndex((t) => t + tf > calls[sel].bar); C.chart.timeScale().setVisibleLogicalRange({ from: i - wide * 0.45, to: i + wide * 0.55 });
  }

  function onFeed(kind) {
    if (kind === 'error' && !feed.ok) { $('msg').hidden = false; $('msg').textContent = 'The live price did not load. It tries again every minute.'; return; }
    if (kind !== 'history' && kind !== 'tick') return head(); if (!feed.m5.length) return;
    const z = feed.m5[feed.m5.length - 1], first = !R; work(); const k = JSON.stringify([z.t, feed.m5[0].t, feed.source, calls.map((c) => [c.t, c.r]), R.levels.length]); $('msg').hidden = true;
    if (first || k !== key || kind === 'history') { const v = C.chart.timeScale().getVisibleLogicalRange(); key = k; if (sel >= calls.length) sel = -1; draw(first); if (!first && v) { const add = z.t > lastBar ? Math.round((z.t - lastBar) / tf) : 0; C.chart.timeScale().setVisibleLogicalRange(sel < 0 && add && add < 3 ? { from: v.from + add, to: v.to + add } : v); } lastBar = z.t; }
    else if (tf === 300) C.tick(z); else { const s = Math.floor(z.t / tf) * tf, L = feed.m5.filter((b) => b.t >= s); C.tick({ t: s, o: L[0].o, h: Math.max(...L.map((b) => b.h)), l: Math.min(...L.map((b) => b.l)), c: z.c }); }
    head();
  }
  $('tf').onclick = (e) => { const b = e.target.closest('button'); if (!b || !R) return; tf = +b.dataset.k; for (const x of $('tf').children) x.setAttribute('aria-pressed', x === b); draw(true); };
  const move = (i) => { sel = i; draw(true); };
  $('prev').onclick = () => move(sel < 0 ? calls.length - 1 : sel - 1); $('next').onclick = () => move(sel + 1); $('now').onclick = () => move(-1);
  setInterval(head, 10000); head(); feed.start();
})();
