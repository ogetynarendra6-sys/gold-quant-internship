// The Prediction page: saved predictions (big-moves/predict/, written by scripts/predict.js) on the left, real candles on the right.
(function () {
  const E = window.GoldEngine, $ = (id) => document.getElementById(id), esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let tz; try { tz = localStorage.getItem('gm_tz'); new Intl.DateTimeFormat('en', { timeZone: tz || undefined }); } catch (e) { tz = null; } tz = tz || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const nowS = () => Date.now() / 1000, M = (x) => '$' + Math.round(x).toLocaleString('en-US'), at = (t, o) => new Date(t * 1000).toLocaleString('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit', ...o }), hr = (t) => at(t).replace(':00', '');
  const UP = '#0c7a3d', DN = '#c81e1e', INK = '#0b1b33', cl = (d) => (d > 0 ? 'up' : d < 0 ? 'dn' : 'fl'), ar = (d) => (d > 0 ? '▲' : d < 0 ? '▼' : '•'), sg = (x) => (x > 0.15 ? 1 : x < -0.15 ? -1 : 0), pc = (a, b) => (b ? Math.round(a / b * 100) + '%' : 'None yet');
  const dayNo = (d) => Date.parse(d) / 864e5, iso = (n) => new Date(n * 864e5).toISOString().slice(0, 10), nice = (d, o) => new Date(d + 'T12:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric', ...o });
  const FOUR = { pa: ['Price action', '#a86a00'], sr: ['Support & resistance', '#23808f'], liq: ['Liquidity', '#8057e8'], lev: ['Levels', '#cf2a62'] }, TFN = { h1: '1H', m15: '15m', m5: '5m' }, SEC = { h1: 3600, m15: 900, m5: 300 };
  const L = window.GoldChart($('left'), () => tz, 'ghost'), R = window.GoldChart($('right'), () => tz, true), feed = window.GoldFeed(onFeed);
  const cache = new Map(); let I = null, from = '', to = '', tf = 'm15', F = [], lastBar = 0, today = null, run = 0, shown = '';
  const get = async (f) => { const r = await fetch(`predict/${f}?t=${Math.floor(Date.now() / 120000)}`); if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); };

  // the day that is open now, or null when gold is closed
  const openDay = () => { const t = nowS(); return E.isOpen(t) ? iso(E.goldDay(t)) : null; };
  const list = () => { const D = I.days.map((x) => x.d), o = openDay(); if (o && !D.includes(o)) D.push(o); else if (!o && today && !D.includes(today.date)) D.push(today.date); return D; };
  const blocks = (d) => { const n = dayNo(d), s = E.dayStart(n), c = E.sessions(n).close, B = []; for (let t = s; t < s + 86400; t += 14400) { const e = Math.min(t + 14400, c); if (e - t >= 7200) B.push([t, e]); } return B; };
  const candles = (f) => (f.m5 ? f.m5.map(([i, o, h, l, c]) => ({ t: f.start + i * 300, o: f.p0 + o / 10, h: f.p0 + h / 10, l: f.p0 + l / 10, c: f.p0 + c / 10, v: 1 })) : feed.m5.filter((b) => b.t >= f.start && b.t < f.close));

  async function load(d) {
    const done = I.days.some((x) => x.d === d); if (cache.has(d)) return cache.get(d);
    let f; try { f = await get(`days/${d}.json`); } catch (e) { if (done) throw e; const n = dayNo(d); f = { date: d, start: E.dayStart(n), close: E.sessions(n).close, b: [] }; }
    if (f.done) cache.set(d, f); return f;
  }
  async function pick(a, b, keepTf) {
    const D = list(); if (a > b) [a, b] = [b, a]; let P = D.filter((d) => d >= a && d <= b); if (!P.length) P = [D.filter((d) => d <= a).pop() || D[0]];
    if (P.length > 23) P = P.slice(-23); from = P[0]; to = P[P.length - 1]; if (!keepTf) tf = P.length > 3 ? 'h1' : 'm15';
    const me = ++run; let got; try { got = await Promise.all(P.map(load)); } catch (e) { if (me === run) say('This day did not load. Check the connection and try again.'); return; } if (me !== run) return;
    F = got; shown = ''; $('d0').value = from; $('d1').value = to; $('d0').min = $('d1').min = D[0]; $('d0').max = $('d1').max = D[D.length - 1]; history.replaceState(null, '', P.length === 1 && P[0] === D[D.length - 1] ? location.pathname : `#${from}${to === from ? '' : '_' + to}`); render(true);
  }
  const say = (t) => { $('msg').hidden = !t; $('msg').textContent = t; };

  // a block is over, running or still to come
  const state = (b) => (b.out ? 'done' : nowS() < b.e ? 'run' : 'wait'), colorOf = (b) => (b.out ? (b.out.hit ? UP : DN) : INK);
  function render(fit) {
    if (!F.length) return; const one = F.length === 1, sec = SEC[tf], raw = F.flatMap(candles), D = list(), small = innerWidth < 760;
    for (const b of $('tf').children) b.setAttribute('aria-pressed', b.dataset.k === tf); const n = F.length, last = to === D[D.length - 1]; for (const b of $('quick').children) b.setAttribute('aria-pressed', last && +b.dataset.n === n);
    $('prev').disabled = from === D[0]; $('next').disabled = last;
    const B = F.flatMap((f) => f.b), J = B.filter((b) => b.out), hit = J.filter((b) => b.out.hit).length, box = J.filter((b) => b.out.box).length, live = B.filter((b) => b.live).length;
    $('score').innerHTML = `<div><b>${J.length ? `${hit} of ${J.length}` : 'Not yet'}</b>arrows right${J.length > 11 ? `, ${pc(hit, J.length)}` : ''}</div><div><b>${J.length ? `${box} of ${J.length}` : 'Not yet'}</b>price stayed in the box${J.length > 11 ? `, ${pc(box, J.length)}` : ''}</div><div><b>${live} of ${B.length}</b>saved before the result${live < B.length ? ', the rest worked out later' : ''}</div>`;
    $('zone').textContent = one ? `Gold's day: ${at(F[0].start, { weekday: 'short' })} to ${at(F[0].close, { weekday: 'short' })}, your time` : 'Times in your time zone';
    if (raw.length) {
      say(''); const V = tf === 'm5' ? raw : E.resample(raw, sec), z = V[V.length - 1].t, fut = [], end = F[F.length - 1].close; if (!F[F.length - 1].done) for (let t = z + sec; t < end; t += sec) if (E.isOpen(t)) fut.push(t);
      const pred = [], over = [], lim = [Math.min(...raw.map((b) => b.l)), Math.max(...raw.map((b) => b.h))];
      for (const b of B) {
        const c = colorOf(b), t1 = b.e - 1, zone = { k: 'zone', back: 1, line: n < 6, lo: b.c - b.w, hi: b.c + b.w, t: b.made, t1 }; lim[0] = Math.min(lim[0], b.c - b.w); lim[1] = Math.max(lim[1], b.c + b.w);
        pred.push({ ...zone, color: '#c98f00' }); over.push({ ...zone, color: '#c98f00' });
        const m = b.made + (b.e - b.made) * 0.82; pred.push({ k: 'arrow', pts: [[b.made, b.c], [m, b.to]], color: c, w: n > 5 ? 2 : small ? 4 : 6, text: one && !small ? M(b.to) : '' });
      }
      const nowLine = !F[F.length - 1].done && nowS() < end ? [{ k: 'vline', t: z, text: 'Now' }] : [], opens = n > 1 ? [] : F.flatMap((f) => { const s = E.sessions(dayNo(f.date)); return [['Asia', s.asia[0]], ['London', s.london[0]], ['US', s.usStocks]].filter((x) => x[1] < f.close).map(([text, t]) => ({ k: 'vline', t, text })); });
      const v = [L, R].map((c) => c.chart.timeScale().getVisibleLogicalRange()); mute = true;
      L.data(V, fut, sec); R.data(V, fut, sec); L.shapes([...opens, ...pred], lim); R.shapes([...opens, ...nowLine, ...($('lay').checked ? over : [])], lim);
      [L, R].forEach((c, i) => { if (fit || !v[i]) c.zoom(V.length + fut.length + 1); else c.chart.timeScale().setVisibleLogicalRange(v[i]); }); setTimeout(() => { mute = false; }, 50);
    } else say(feed.ok || F.every((f) => f.m5) ? 'No candles for this day yet.' : 'Waiting for the live gold candles.');
    const key = JSON.stringify([from, to, B.map((b) => [b.t, b.out]), raw.length]); if (key !== shown) { shown = key; $('detail').innerHTML = one ? dayView(F[0], raw) : rangeView(); }
  }

  // ---------- one day ----------
  const reads = (b, k) => (k === 'lev' ? [b.f[9]] : ['h1', 'm15', 'm5'].map((t) => b.f[I.keys.indexOf(`${t}.${k}`)]));
  function dayView(f, raw) {
    const n = nowS(), rows = blocks(f.date).map(([t, e]) => {
      const b = f.b.find((x) => x.t === t), when = `<td class="nw"><b>${hr(t)}</b><small>to ${hr(e)}</small></td>`;
      if (!b) return `<tr>${when}<td colspan="4" class="fl">${n < t ? `Not made yet. It is written soon after ${hr(t)}.` : n < e && n < t + 7200 ? 'Being written now. It comes within the hour.' : 'No prediction was saved in time. It is worked out after the close and marked so.'}</td></tr>`;
      const o = b.out, p = o ? o.c : raw.length ? raw[raw.length - 1].c : b.c, mv = p - b.c, far = o && !o.box ? Math.max(o.hi - b.c, b.c - o.lo) : 0;
      return `<tr>${when}<td><b class="${cl(b.d)}">${ar(b.d)} ${M(b.to)}</b><small>from ${M(b.c)}, box ${M(b.c - b.w)} to ${M(b.c + b.w)}</small></td><td><b class="${cl(mv)}">${ar(mv)} ${M(Math.abs(mv))}</b><small>${o ? `closed at ${M(p)}` : `now ${M(p)}`}</small></td><td>${o ? `<b class="${o.hit ? 'up' : 'dn'}">${o.hit ? '✓ Right' : '✗ Wrong'}</b><small>${o.box ? 'stayed in the box' : `broke the box, went ${M(far)}`}</small>` : `<b>Running</b><small>${mv * b.d > 0 ? 'on our side so far' : 'against us so far'}</small>`}</td><td><small>${Object.keys(FOUR).map((k) => `${FOUR[k][0]} ${reads(b, k).map((v) => `<b class="${cl(sg(v))}">${ar(sg(v))}</b>`).join(' ')}`).join('<br>')}</small></td></tr>`;
    }).join('');
    return `<h2>${nice(f.date)}: every 4 hours</h2><div class="tb"><table class="blk"><thead><tr><th>Time</th><th>We said</th><th>The market</th><th>Result</th><th>Why we said it<small>1H, 15m, 5m</small></th></tr></thead><tbody>${rows}</tbody></table></div>${raw.length > 12 ? why(f, raw) + four(f, raw) + frames(raw) : ''}${taught(f)}`;
  }
  function why(f, raw) {
    const w = f.why; if (!w) return `<h3 class="sub">Normal move or a reason?</h3><p class="say2">This is worked out after the close, at ${at(f.close)}.</p>`;
    const x = w.range / w.usual, size = x > 1.5 ? '<b>A big day.</b>' : x < 0.6 ? '<b>A quiet day.</b>' : '<b>A normal day.</b>', fast = Math.abs(w.m) / w.um;
    const cause = w.news ? `Reason on the calendar: <b>${esc(w.news.join(', '))}</b> at ${at(w.nt)}.` : `No US news on our calendar stood next to it${w.open ? `. It came around the ${esc(w.open)} open, when gold often moves` : ', so we have no reason for it'}.`;
    return `<h3 class="sub">Normal move or a reason?</h3><p class="say2">${size} Gold covered ${M(w.range)} from low to high. The usual day is ${M(w.usual)}. The fastest 30 minutes began at ${at(w.t)}: <b class="${cl(w.m)}">${w.m > 0 ? 'up' : 'down'} ${M(Math.abs(w.m))}</b>${fast > 1.4 ? ', much faster than usual' : ''}. ${cause}${(I.notes[f.date] || []).map((s) => ` ${esc(s.x)}${s.u ? ` <a href="${esc(s.u)}" rel="noopener">${esc(s.s)}</a>.` : ''}`).join('')}</p>`;
  }
  function four(f, raw) { // what each of the four said, and what price did at the prices it was watching
    const B = f.b.filter((b) => b.z), first = (t, g) => raw.find((b) => b.t >= t && g(b)), T = { held: [0, 0], broke: [0, 0] }, taken = []; if (!B.length) return '';
    for (const b of B) {
      const V = raw.filter((x) => x.t >= b.made && x.t < b.e);
      [b.z.sup, b.z.res].forEach((z, i) => { if (!z) return; const low = i === 0; if (V.some((x) => (low ? x.c < z[0] : x.c > z[1]))) T.broke[i]++; else if (V.some((x) => (low ? x.l <= z[1] : x.h >= z[0]))) T.held[i]++; });
      for (const [p, up] of [[b.z.up, 1], [b.z.dn, 0]]) { const x = p && V.find((y) => (up ? y.h > p : y.l < p)); if (x && !taken.some((q) => q.up === up && Math.abs(q.p - p) < 0.5)) taken.push({ p, up, t: x.t }); }
    }
    const o = raw[0].o, c = raw[raw.length - 1].c, hi = raw.reduce((a, b) => (b.h > a.h ? b : a)), lo = raw.reduce((a, b) => (b.l < a.l ? b : a)), pd = (B.find((b) => b.h > 0) || {}).z, late = B.filter((b) => b.h >= 12).pop(), asiaEnd = E.sessions(dayNo(f.date)).asia[1], lev = [];
    if (pd) for (const [k, name, up] of [['PDH', "yesterday's high", 1], ['PDL', "yesterday's low", 0]]) { const x = first(f.start, (b) => (up ? b.h > pd[k] : b.l < pd[k])); if (x) lev.push(`${name} ${M(pd[k])} at ${at(x.t)}`); }
    if (late) for (const [k, name, up] of [['AH', 'the Asia high', 1], ['AL', 'the Asia low', 0]]) { const x = first(asiaEnd, (b) => (up ? b.h > late.z[k] : b.l < late.z[k])); if (x) lev.push(`${name} ${M(late.z[k])} at ${at(x.t)}`); }
    const sr = (i) => (T.held[i] + T.broke[i] ? `was reached in ${T.held[i] + T.broke[i]} of the 4-hour blocks: held ${T.held[i]}, broke ${T.broke[i]}` : 'was not reached');
    const text = { pa: `Went ${c > o ? 'up' : 'down'} ${M(Math.abs(c - o))}, from ${M(o)} to ${M(c)}. High ${M(hi.h)} at ${at(hi.t)}, low ${M(lo.l)} at ${at(lo.t)}.`, sr: `Support ${sr(0)}. Resistance ${sr(1)}.`, liq: taken.length ? `Stops were likely taken ${taken.slice(0, 4).map((x) => `${x.up ? 'above' : 'below'} ${M(x.p)} at ${at(x.t)}`).join(', ')}.` : 'No high or low it was watching was passed.', lev: lev.length ? `Price passed ${lev.join(', ')}.` : "Price stayed inside yesterday's range and the Asia range." };
    const rt = f.learn && f.learn.right, score = (k) => (rt ? (k === 'lev' ? [['', rt[9]]] : ['h1', 'm15', 'm5'].map((t) => [TFN[t] + ' ', rt[I.keys.indexOf(`${t}.${k}`)]])).map(([a, r]) => `${a}${r[1] ? `${r[0]} of ${r[1]}` : 'no side'}`).join(', ') : '');
    return `<h3 class="sub">What happened in the four indicators</h3><div class="g4">${Object.keys(FOUR).map((k) => `<div><h3 style="--c:${FOUR[k][1]}">${FOUR[k][0].replace('&', '&amp;')}</h3><p>${text[k]}</p>${rt ? `<small>Hours it pointed right: ${score(k)}</small>` : ''}</div>`).join('')}</div>`;
  }
  function frames(raw) {
    return `<h3 class="sub">How it moved on 1H, 15m and 5m</h3><div class="g3">${Object.keys(TFN).map((k) => {
      const V = E.resample(raw, SEC[k]), up = V.filter((b) => b.c > b.o).length, dn = V.filter((b) => b.c < b.o).length, big = V.reduce((a, b) => (Math.abs(b.c - b.o) > Math.abs(a.c - a.o) ? b : a)), net = V[V.length - 1].c - V[0].o, way = V.reduce((a, b) => a + Math.abs(b.c - b.o), 0), one = Math.abs(net) / (way || 1), size = V.reduce((a, b) => a + b.h - b.l, 0) / V.length;
      return `<div><h3>${TFN[k]}</h3><p>${up} green and ${dn} red candles, usual size ${M(size)}. Biggest: <b class="${cl(big.c - big.o)}">${big.c > big.o ? 'up' : 'down'} ${M(Math.abs(big.c - big.o))}</b> at ${at(big.t)}.${k === 'h1' ? ` ${one > 0.4 ? `Mostly one way, ${net > 0 ? 'up' : 'down'}` : 'Back and forth, no clean direction'}.` : ''}</p></div>`;
    }).join('')}</div>`;
  }
  function taught(f) {
    const g = f.learn; if (!g) return `<h3 class="sub">What it learns from this day</h3><p class="say2">The lesson comes after gold closes at ${at(f.close, { weekday: 'long' })}. The new weights are used from the next day.</p>`;
    const p = (x) => (x * 100).toFixed(1) + '%', D = g.w1.map((v, i) => v - g.w0[i]), name = (i) => { const [a, b] = I.keys[i].split('.'); return b ? `${FOUR[b][0]} on ${TFN[a]}` : FOUR.lev[0]; }, best = D.indexOf(Math.max(...D)), worst = D.indexOf(Math.min(...D)), wide = (g.k1 / g.k0 - 1) * 100, miss = f.b.filter((b) => b.out && !b.out.hit).length;
    const cell = (i) => { const r = g.right[i], d = D[i]; return `<td><b>${p(g.w0[i])} → ${p(g.w1[i])}</b> <b class="${cl(Math.abs(d) < 0.0005 ? 0 : d)}">${ar(Math.abs(d) < 0.0005 ? 0 : d)}</b><small>${r[1] ? `right ${r[0]} of ${r[1]} hours` : 'pointed nowhere'}</small></td>`; };
    return `<h3 class="sub">What it learned for the next day</h3><p class="say2">${miss ? `${miss} arrow${miss > 1 ? 's were' : ' was'} wrong.` : 'Every arrow was right.'} <b>${name(best)}</b> counts more from the next day, <b>${name(worst)}</b> counts less. ${g.out ? `Price broke ${g.out} of ${g.boxes} test boxes` : `No test box was broken`}, so the next boxes are <b>${Math.abs(wide) < 0.5 ? 'about the same' : `${Math.abs(wide).toFixed(0)}% ${wide > 0 ? 'wider' : 'tighter'}`}</b>.</p>
      <div class="tb"><table><thead><tr><th>How much each one counts</th><th>1H</th><th>15m</th><th>5m</th></tr></thead><tbody>${['pa', 'sr', 'liq'].map((k) => `<tr><td><b>${FOUR[k][0].replace('&', '&amp;')}</b></td>${['h1', 'm15', 'm5'].map((t) => cell(I.keys.indexOf(`${t}.${k}`))).join('')}</tr>`).join('')}<tr><td><b>Levels</b><small>same on every timeframe</small></td>${cell(9).replace('<td>', '<td colspan="3">')}</tr></tbody></table></div>`;
  }

  // ---------- many days ----------
  function rangeView() {
    return `<h2>Day by day</h2><div class="tb"><table><thead><tr><th>Day</th><th>Arrows right</th><th>In the box</th><th>Gold</th><th>Fastest move</th></tr></thead><tbody>${F.slice().reverse().map((f) => {
      const J = f.b.filter((b) => b.out), V = candles(f), c = V.length ? V[V.length - 1].c - V[0].o : 0, w = f.why;
      return `<tr><td class="nw"><button data-day="${f.date}">${nice(f.date)}</button></td><td>${J.filter((b) => b.out.hit).length} of ${J.length}</td><td>${J.filter((b) => b.out.box).length} of ${J.length}</td><td class="nw"><b class="${cl(c)}">${ar(c)} ${M(Math.abs(c))}</b>${w && w.range > 1.5 * w.usual ? '<small>big day</small>' : ''}</td><td>${w ? `<span class="${cl(w.m)}">${w.m > 0 ? 'up' : 'down'} ${M(Math.abs(w.m))}</span> at ${at(w.t)}<small>${w.news ? esc(w.news.join(', ')) : w.open ? `${esc(w.open)} open` : 'no known reason'}</small>` : 'Not closed yet'}</td></tr>`;
    }).join('')}</tbody></table></div>`;
  }

  // ---------- the record: all days, two groups that are never mixed ----------
  function record() {
    const D = I.days, S = (L, k) => L.reduce((a, x) => a + (x[k] || 0), 0), ln = S(D, 'ln'), on = S(D, 'n') - ln, oh = S(D, 'hit') - S(D, 'lh'), ob = S(D, 'box') - S(D, 'lb'), os = S(D, 's') - S(D, 'ls'), G = new Map();
    for (const x of D) { const k = x.d.slice(0, 7), g = G.get(k) || { k, n: 0, hit: 0, box: 0 }; g.n += x.n; g.hit += x.hit; g.box += x.box; G.set(k, g); } const Q = [...G.values()].filter((g) => g.n > 30), W = 900, H = 250, X = (i) => 46 + i * (W - 150) / Math.max(1, Q.length - 1), Y = (p) => 14 + (100 - p) * 2, P = (k) => Q.map((g, i) => [X(i), Y(g[k] / g.n * 100), Math.round(g[k] / g.n * 100), g]);
    const lineOf = (k, c, name) => { const p = P(k), e = p[p.length - 1]; return `<polyline fill="none" stroke="${c}" stroke-width="2.5" stroke-linejoin="round" points="${p.map((a) => a[0].toFixed(1) + ',' + a[1].toFixed(1)).join(' ')}"/>${p.map((a) => `<circle cx="${a[0].toFixed(1)}" cy="${a[1].toFixed(1)}" r="4" fill="${c}" stroke="#fff" stroke-width="2"><title>${a[3].k}: ${name} ${a[2]}% (${a[3][k]} of ${a[3].n})</title></circle>`).join('')}<text x="${e[0] + 12}" y="${e[1] + 4}" style="fill:${INK}">${name} ${e[2]}%</text>`; };
    $('record').innerHTML = `<h2>How often it is right</h2><div class="tb"><table><thead><tr><th></th><th>Predictions</th><th>Arrow right</th><th>Starting model, no learning</th><th>Price stayed in the box</th></tr></thead><tbody>
      <tr><td><b>Saved before the result</b><small>the only fair test, counting from Dec 24, 2026</small></td><td>${ln}</td><td><b>${pc(S(D, 'lh'), ln)}</b></td><td>${pc(S(D, 'ls'), ln)}</td><td><b>${pc(S(D, 'lb'), ln)}</b></td></tr>
      <tr><td><b>Worked out later</b><small>past days, each using only the candles before it</small></td><td>${on.toLocaleString('en-US')}</td><td><b>${pc(oh, on)}</b></td><td>${pc(os, on)}</td><td><b>${pc(ob, on)}</b></td></tr></tbody></table></div>
      <p class="say2" style="margin-top:18px"><b>The arrow is close to a coin toss.</b> A coin gets 50%, and learning every day has not made the arrow better so far. <b>The box is the useful part:</b> it is built to hold 8 times out of 10. So trust how far gold can go, not which way.</p>
      ${Q.length > 2 ? `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Arrow and box accuracy by month">${[0, 50, 100].map((p) => `<line x1="46" x2="${W - 104}" y1="${Y(p)}" y2="${Y(p)}" stroke="${p === 50 ? '#53617a' : '#dfe5ec'}"${p === 50 ? ' stroke-dasharray="4 4"' : ''}/><text x="36" y="${Y(p) + 4}" text-anchor="end">${p}%</text>`).join('')}<text x="50" y="${Y(50) + 18}">Coin toss</text>${lineOf('box', '#c98f00', 'Box')}${lineOf('hit', '#1553e0', 'Arrow')}${Q.map((g, i) => `<text x="${X(i)}" y="${H - 8}" text-anchor="middle">${new Date(g.k + '-15').toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })}</text>`).join('')}</svg>` : ''}`;
  }

  function head() {
    const n = nowS(), o = E.isOpen(n), b = today && today.b.find((x) => n >= x.made && n < x.e), c = feed.ok ? feed.m5[feed.m5.length - 1].c : null, ok = o && feed.ok && feed.fresh();
    $('live').className = 'live' + (ok ? ' on' : ''); $('live').lastElementChild.textContent = !o ? 'Market closed' : ok ? 'Live' : 'Connecting';
    $('h').innerHTML = !o ? 'Gold is closed' : b ? `${ar(b.d)} ${b.d > 0 ? 'Up' : 'Down'} toward ${M(b.to)}` : 'Next prediction is on its way';
    $('s').innerHTML = !o ? 'Pick any day below to see what we said and what gold did.' : b ? `Until ${hr(b.e)} price should stay between <b>${M(b.c - b.w)}</b> and <b>${M(b.c + b.w)}</b>.${c ? ` It is ${M(c)} now.` : ''} Saved at ${at(b.made)}. The arrow is a guess, close to a coin toss. The box holds about 8 times in 10.` : 'A new one is saved soon after every 4 hours begin. Pick any day below to see how the last ones did.';
  }
  function onFeed(kind) { if (!I) return; head(); if (!feed.ok || !F.length || F[F.length - 1].done) return; const z = feed.m5[feed.m5.length - 1]; if (kind === 'history' || z.t !== lastBar) { lastBar = z.t; render(false); } else if (kind === 'tick' && tf === 'm5') { R.tick(z); } }
  async function fresh() { // new predictions and results, without a page reload
    try {
      const [i, notes] = await Promise.all([get('index.json'), get('notes.json').catch(() => ({}))]); i.notes = notes; const first = !I, grew = I && i.days.length !== I.days.length, end = I && to === list().pop(); I = i; const o = openDay(); today = o ? await load(o) : null; record(); head();
      if (first) { const h = location.hash.match(/^#(\d{4}-\d\d-\d\d)(?:_(\d{4}-\d\d-\d\d))?$/), D = list(); await pick(h ? h[1] : D[D.length - 1], h ? h[2] || h[1] : D[D.length - 1]); }
      else if (grew && end && from === to) { const D = list(); await pick(D[D.length - 1], D[D.length - 1], true); } else if (F.length && !F[F.length - 1].done) await pick(from, to, true);
    } catch (e) { if (!I) { say('The saved predictions did not load. It tries again in 2 minutes.'); $('s').textContent = 'The saved predictions did not load. It tries again in 2 minutes.'; } }
  }

  // both charts move together
  let mute = false; const tie = (a, b) => a.chart.timeScale().subscribeVisibleLogicalRangeChange((r) => { if (mute || !r) return; const q = b.chart.timeScale().getVisibleLogicalRange(); if (q && Math.abs(q.from - r.from) + Math.abs(q.to - r.to) < 0.01) return; mute = true; b.chart.timeScale().setVisibleLogicalRange(r); requestAnimationFrame(() => { mute = false; }); }); tie(L, R); tie(R, L);
  const cross = (a, b) => a.chart.subscribeCrosshairMove((p) => { if (!p.sourceEvent) return; if (!p.time || !p.point) return b.chart.clearCrosshairPosition(); const y = a.candles.coordinateToPrice(p.point.y); if (y != null) b.chart.setCrosshairPosition(y, p.time, b.candles); }); cross(L, R); cross(R, L);
  const move = (k) => { const D = list(), n = F.length, i = D.indexOf(k < 0 ? from : to), a = k < 0 ? Math.max(0, i - n) : Math.min(D.length - n, i + 1); pick(D[a], D[Math.min(D.length - 1, a + n - 1)], true); };
  $('prev').onclick = () => I && move(-1); $('next').onclick = () => I && move(1); $('lay').onchange = () => render(false);
  $('d0').onchange = (e) => { if (I && e.target.value) pick(e.target.value, F.length > 1 && to >= e.target.value ? to : e.target.value); }; $('d1').onchange = (e) => { if (I && e.target.value) pick(from > e.target.value ? e.target.value : from, e.target.value); };
  $('quick').onclick = (e) => { const b = e.target.closest('button'); if (!b || !I) return; const D = list(); pick(D[Math.max(0, D.length - b.dataset.n)], D[D.length - 1]); };
  $('tf').onclick = (e) => { const b = e.target.closest('button'); if (b) { tf = b.dataset.k; render(true); } };
  $('detail').onclick = (e) => { const b = e.target.closest('[data-day]'); if (b) { pick(b.dataset.day, b.dataset.day); scrollTo({ top: 0, behavior: 'smooth' }); } };
  fresh(); setInterval(fresh, 120000); setInterval(() => I && head(), 10000); feed.start();
})();
