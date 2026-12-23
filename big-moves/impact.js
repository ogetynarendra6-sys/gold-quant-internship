// News impact: what gold and the US dollar did after a US release, whether the move is still there, and what may come next.
// Dollar: euro, pound and yen against the dollar, weighted like the dollar index (the free feeds have no live index).
// Euro and pound come from Kraken, the yen from Hyperliquid, which is also the spare for the other two.
window.NewsImpact = function () {
  const E = window.GoldEngine, NS = 'http://www.w3.org/2000/svg', M = E.money, D0 = (x) => '$' + Math.round(Math.abs(x)).toLocaleString('en-US');
  const HL = 'https://api.hyperliquid.xyz/info', FX = { eur: ['xyz:EUR', 'EURUSD', -0.576], gbp: ['xyz:GBP', 'GBPUSD', -0.119], jpy: ['xyz:JPY', null, 0.136] };
  const raw = {}; let told = '', picked = null, last = null, busy = false, cur = null;
  const $ = (id) => document.getElementById(id), GOLD = '#b87a00', USD = '#1f5eff', INK = '#0b1b33', MUT = '#5a6779', GRID = '#e3e8ee', UP = '#15803d', DN = '#c81e1e';
  const dirOf = (x, flat) => (Math.abs(x) < flat ? 0 : Math.sign(x)), arrow = (d) => (d > 0 ? '▲' : d < 0 ? '▼' : '•'), tone = (d) => (d > 0 ? 'up' : d < 0 ? 'dn' : 'nu'), pct = (x) => (x > 0 ? '+' : x < 0 ? '-' : '') + Math.abs(x).toFixed(2) + '%';

  // ---------- the dollar ----------
  const json = async (u, body) => { const c = new AbortController(), to = setTimeout(() => c.abort(), 12000); try { const r = await fetch(u, { signal: c.signal, ...(body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) }); if (!r.ok) throw new Error(r.status); return await r.json(); } finally { clearTimeout(to); } };
  async function load() {
    if (busy || document.hidden) return; busy = true;
    await Promise.all(Object.entries(FX).flatMap(([k, [coin, pair]]) => [
      json(HL, { type: 'candleSnapshot', req: { coin, interval: '5m', startTime: Date.now() - 6 * 864e5, endTime: Date.now() } }).then((a) => { if (a.length) raw[k] = new Map(a.map((x) => [x.t / 1000, +x.c])); }).catch(() => {}),
      pair && json(`https://api.kraken.com/0/public/OHLC?pair=${pair}&interval=5`).then((r) => { const a = Object.values(r.result || {})[0]; if (Array.isArray(a) && a.length) raw[k + 'K'] = new Map(a.map((x) => [x[0], +x[4]])); }).catch(() => {}),
    ]));
    busy = false; if (last) render(last);
  }
  function dollar(t0, t1, base) { // percent change of the dollar since the base candle, one value per 5 minutes
    const use = []; for (const k in FX) { const K = raw[k + 'K'], H = raw[k], m = K && K.has(t0) ? K : H && H.size ? H : K; if (m) use.push([m, FX[k][2], k]); }
    if (!use.some((u) => u[2] === 'eur')) return null;
    const at = (m, t) => { for (let i = 0; i < 12; i++) if (m.has(t - i * 300)) return Math.log(m.get(t - i * 300)); return null; }, B = use.map((u) => at(u[0], base)), out = [];
    const ok = use.map((u, i) => B[i] != null), W = use.reduce((s, u, i) => s + (ok[i] ? Math.abs(u[1]) : 0), 0); if (!ok[use.findIndex((u) => u[2] === 'eur')]) return null;
    for (let t = t0; t <= t1; t += 300) { let s = 0, good = true; use.forEach((u, i) => { if (!ok[i]) return; const v = at(u[0], t); if (v == null) good = false; else s += u[1] * (v - B[i]); }); if (good) out.push({ t, v: s / W * 100 }); }
    out.names = use.filter((u, i) => ok[i]).map((u) => ({ eur: 'euro', gbp: 'pound', jpy: 'yen' }[u[2]])); return out.length > 3 ? out : null;
  }

  // ---------- which release, and what it did ----------
  function releases(c) { // this week's finished releases, one entry per time
    const G = []; for (const x of c.week) { if (x.future || !x.fam || x.fam === 'Fed speech') continue; const t = x.ts / 1000, g = G.find((y) => y.t === t), n = c.name(x); if (g) { if (!g.names.includes(n)) g.names.push(n); g.x = Math.max(g.x, c.size(x)); } else G.push({ t, names: [n], x: c.size(x) }); }
    return G.filter((g) => c.m5.length && g.t > c.m5[0].t + 3 * 86400).sort((a, b) => b.t - a.t);
  }
  function choose(L) { if (picked) { const p = L.find((g) => g.t === picked); if (p) return p; } if (!L.length) return null; const d = E.goldDay(L[0].t), same = L.filter((g) => E.goldDay(g.t) === d); return same.find((g) => g.x >= 1.4) || same[0]; }
  const short = (n) => { const m = n.match(/\(([^)]+)\)/); return m ? m[1] : n; };
  const join = (L) => (L.length < 2 ? L[0] : L.slice(0, -1).join(', ') + ' and ' + L[L.length - 1]);
  function measure(c, g) {
    const t = g.t - (g.t % 300), m5 = c.m5, bi = m5.findIndex((b) => b.t >= t) - 1; if (bi < 24) return null;
    const stop = Math.min(t + 8 * 3600, E.dayClose(t)), over = c.now >= stop, B = m5[bi].c, after = m5.filter((b) => b.t >= t && b.t < stop); if (!after.length) return null;
    const rng = (a) => Math.max(...a.map((b) => b.h)) - Math.min(...a.map((b) => b.l)), first = after.slice(0, 6), far0 = first.reduce((a, b) => (Math.abs(b.c - B) > Math.abs(a) ? b.c - B : a), 0), p = after[after.length - 1].c, net = p - B;
    // a normal half hour: the middle of the last five days, before the release
    const past = m5.slice(Math.max(0, bi - 1300), bi + 1), R = []; for (let i = 6; i < past.length; i += 3) R.push(rng(past.slice(i - 6, i))); R.sort((a, b) => a - b); const normal = R[Math.floor(R.length / 2)];
    const day = m5.slice(Math.max(1, bi - 1300), bi + 1), sd = Math.sqrt(day.reduce((s, b, i) => s + (i ? (b.c - day[i - 1].c) ** 2 : 0), 0) / day.length);
    const min = (c.after ? c.after.normal : 0.162) / 100 * B, left = far0 ? net / far0 : 0, forming = c.now < t + 1800, s = Math.sign(far0);
    const state = forming ? 'forming' : Math.abs(far0) < min ? 'quiet' : left > 1 ? 'further' : left > 0.25 ? 'holding' : left < -0.25 ? 'turned' : 'back';
    return { t, stop, over, B, after, p, net, far0, left, state, normal, first: rng(first), recent: rng(after.slice(-6)), sd, bi, extreme: s > 0 ? Math.max(...after.map((b) => b.h)) : Math.min(...after.map((b) => b.l)), s, mins: (Math.min(c.now, stop) - t) / 60 };
  }

  // ---------- drawing ----------
  const el = (n, a, kids) => { const e = document.createElementNS(NS, n); for (const k in a) if (a[k] != null) e.setAttribute(k, a[k]); (kids || []).forEach((x) => e.append(x)); return e; };
  const text = (x, y, s, a = {}) => { const e = el('text', { x, y, 'font-size': 12, fill: MUT, ...a }); e.textContent = s; return e; };
  const halo = { stroke: '#fff', 'stroke-width': 4, 'paint-order': 'stroke', 'stroke-linejoin': 'round' };
  const ticks = (lo, hi, n) => { const r = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(r)), k = [1, 2, 2.5, 5, 10].find((m) => m * p >= r) * p, out = []; for (let v = Math.ceil(lo / k) * k; v <= hi + 1e-9; v += k) out.push(Math.abs(v) < 1e-9 ? 0 : v); return out; };
  const path = (pts) => pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
  function times(x0, x1, X, y, c, w) { const g = [], span = x1 - x0, step = [1800, 3600, 7200, 10800].find((s) => span / s * 78 <= w) || 14400; for (let t = Math.ceil(x0 / step) * step; t <= x1; t += step) if (X(t) > 24 && X(t) < w - 24) g.push(text(X(t), y, c.at(t), { 'text-anchor': 'middle' })); return g; }

  function both(c, m, g, usd) { // dollar on top, gold below, same clock
    const box = $('duo'), W = Math.max(280, box.clientWidth), small = W < 560, r = 58, ph = small ? 128 : 158, gap = 34, H = ph * 2 + gap + 48, x0 = m.t - 5400, x1 = Math.max(m.t + 5400, m.over ? m.stop : Math.min(c.now, m.stop)), w = W - r, X = (t) => (t - x0) / (x1 - x0) * w;
    const svg = el('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': $('imT').textContent }), gold = c.m5.filter((b) => b.t >= x0 && b.t < x1).map((b) => ({ t: b.t, v: b.c - m.B }));
    const sdOf = (S) => { const a = S.filter((p) => p.t < m.t); let q = 0; for (let i = 1; i < a.length; i++) q += (a[i].v - a[i - 1].v) ** 2; return Math.sqrt(q / Math.max(1, a.length - 1)); };
    const panel = (top, name, S, sd, col, unit) => {
      if (!S) { svg.append(text(0, top + 14, name, { 'font-weight': 700, fill: INK, 'font-size': 13 }), text(0, top + ph / 2, 'The live dollar price is not answering. It retries every minute.')); return null; }
      const cone = (k) => 1.28 * sd * Math.sqrt(k), kmax = (x1 - m.t) / 300; let lo = Math.min(...S.map((p) => p.v), -cone(kmax) * 0.6), hi = Math.max(...S.map((p) => p.v), cone(kmax) * 0.6); const pad = (hi - lo) * 0.12; lo -= pad; hi += pad; const Y = (v) => top + 22 + (hi - v) / (hi - lo) * (ph - 22);
      for (const v of ticks(lo, hi, 4)) if (Y(v) < top + ph - 2) svg.append(el('line', { x1: 0, x2: w, y1: Y(v), y2: Y(v), stroke: v === 0 ? '#9aa6b5' : GRID, 'stroke-width': 1 }), text(w + 6, Y(v) + 4, unit(v)));
      const up = [], dn = []; for (let k = 0; k <= kmax; k += Math.max(1, kmax / 40)) { const y = cone(k); up.push([X(m.t + k * 300), Math.max(top + 22, Y(y))]); dn.unshift([X(m.t + k * 300), Math.min(top + ph, Y(-y))]); }
      svg.append(el('path', { d: path(up.concat(dn)) + 'Z', fill: '#8593a5', opacity: 0.16 }));
      svg.append(el('path', { d: path(S.map((p) => [X(p.t), Y(p.v)])), fill: 'none', stroke: col, 'stroke-width': 2.25, 'stroke-linejoin': 'round' }));
      const z = S[S.length - 1]; svg.append(el('circle', { cx: X(z.t), cy: Y(z.v), r: 4.5, fill: col, stroke: '#fff', 'stroke-width': 2 }));
      const nm = text(0, top + 12, name, { 'font-weight': 700, fill: INK, 'font-size': 13 }); svg.append(nm); return { Y, S, unit, col };
    };
    const a = panel(0, 'US dollar, % since the news', usd, usd ? sdOf(usd) : 0, USD, (v) => pct(+v.toFixed(3))), b = panel(ph + gap, 'Gold, $ since the news', gold, m.sd, GOLD, (v) => (v > 0 ? '+' : v < 0 ? '-' : '') + '$' + Math.abs(+v.toFixed(1)));
    const xn = X(m.t); svg.append(el('line', { x1: xn, x2: xn, y1: 20, y2: H - 26, stroke: INK, 'stroke-width': 1, 'stroke-dasharray': '3 4' }), text(xn + 6, ph + gap / 2 + 1, `News, ${c.at(g.t)}`, { fill: INK, 'font-weight': 700 }), text(w, ph + gap / 2 + 1, small ? 'Grey: normal' : 'Grey: normal without news', { 'text-anchor': 'end' }), ...times(x0, x1, X, H - 6, c, w));
    // reading line
    const cur = el('g', { visibility: 'hidden' }), ln = el('line', { y1: 20, y2: H - 26, stroke: MUT, 'stroke-width': 1 }); cur.append(ln); svg.append(cur); const tip = $('duoTip');
    const move = (e) => { const q = svg.getBoundingClientRect(), t = Math.round((x0 + (e.clientX - q.left) / w * (x1 - x0)) / 300) * 300, f = (S) => S && S.reduce((k, p) => (Math.abs(p.t - t) < Math.abs(k.t - t) ? p : k)); if (t < x0 || t > x1) return leave(); const u = a && f(a.S), v = b && f(b.S); ln.setAttribute('x1', X(t)); ln.setAttribute('x2', X(t)); cur.setAttribute('visibility', 'visible'); tip.hidden = false; tip.textContent = `${c.at(t)}   Dollar ${u ? pct(u.v) : 'no price'}   Gold ${v ? b.unit(v.v) : ''}`; };
    const leave = () => { cur.setAttribute('visibility', 'hidden'); tip.hidden = true; }; svg.addEventListener('pointermove', move); svg.addEventListener('pointerdown', move); svg.addEventListener('pointerleave', leave);
    box.replaceChildren(svg);
  }

  function map(c, m, L) { // gold only: where it is, and the prices that decide what comes next
    const box = $('nextMap'), W = Math.max(280, box.clientWidth), H = W < 560 ? 300 : 340, w = W - 4, x0 = Math.max(m.t - 1800, c.now - 9000), x1 = c.now + 4 * 3600, X = (t) => (t - x0) / (x1 - x0) * w, S = c.m5.filter((b) => b.t >= x0);
    const vs = S.flatMap((b) => [b.h, b.l]).concat(L.map((l) => l.p)), pad = (Math.max(...vs) - Math.min(...vs)) * 0.16, lo = Math.min(...vs) - pad, hi = Math.max(...vs) + pad, Y = (p) => 8 + (hi - p) / (hi - lo) * (H - 40);
    const svg = el('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Map of what gold may do next' }), xn = X(c.now), p = S[S.length - 1].c;
    svg.append(el('rect', { x: xn, y: 0, width: w - xn, height: H - 26, fill: '#f1f4f8' }), text(xn + 8, H - 34, 'Next 4 hours'));
    for (const l of L) { const y = Y(l.p), d = l.p > p ? 1 : -1; svg.append(el('line', { x1: 0, x2: w, y1: y, y2: y, stroke: INK, 'stroke-width': 1.5, 'stroke-dasharray': l.dash || null }), text(2, y + (d > 0 ? -7 : 16), `${l.name} ${M(l.p)}`, { fill: INK, 'font-weight': 700, ...halo })); }
    svg.append(el('path', { d: path(S.map((b) => [X(b.t), Y(b.c)])), fill: 'none', stroke: GOLD, 'stroke-width': 2.25, 'stroke-linejoin': 'round' }));
    for (const l of L) { const d = l.p > p ? 1 : -1, col = d > 0 ? UP : DN, xe = xn + (w - xn) * 0.72, ye = Y(l.p) + d * 3, ys = Y(p), cx = xn + (xe - xn) * 0.55, an = Math.atan2(ye - ys, xe - cx); svg.append(el('path', { d: `M${xn} ${ys}Q${cx} ${ys} ${xe} ${ye}`, fill: 'none', stroke: col, 'stroke-width': 3 }), el('path', { d: `M${xe} ${ye}l${-13 * Math.cos(an - 0.45)} ${-13 * Math.sin(an - 0.45)}M${xe} ${ye}l${-13 * Math.cos(an + 0.45)} ${-13 * Math.sin(an + 0.45)}`, stroke: col, 'stroke-width': 3, 'stroke-linecap': 'round' })); }
    svg.append(el('circle', { cx: xn, cy: Y(p), r: 5, fill: GOLD, stroke: '#fff', 'stroke-width': 2 }), text(xn - 8, Y(p) - 10, `Now ${M(p)}`, { 'text-anchor': 'end', fill: INK, 'font-weight': 700, ...halo }), ...times(x0, x1, X, H - 6, c, w)); box.replaceChildren(svg);
  }

  // ---------- the simple answer: does this news push gold up or down? ----------
  // Before: the final call that scripts/update_newscalls.js saved from the facts for and against. After: the number and the first 5 minutes together.
  function verdict(c, t, X) {
    const D = c.dir || { fam: {}, usd: {} }, lead = X.find((x) => D.fam[x.fam] && D.fam[x.fam].arrow), F = lead && D.fam[lead.fam], of = (a) => `${a[0]} of ${a[1]}`, names = join([...new Set(X.map((x) => short(c.name(x))))]);
    const V = { t, names, d: 0, X }, want = F && lead.score ? -Math.sign(lead.score) : 0, jobs = lead && lead.fam === 'NFP';
    if (c.now < t) {
      V.when = 'before';
      if (F) V.ways = [[-1, jobs ? 'More jobs and pay than forecast' : 'Higher than forecast'], [1, jobs ? 'Fewer jobs and less pay' : 'Lower than forecast']];
      const k = callAt(t); V.d = k ? k.d : 0; V.p = k && k.p; V.title = !k ? 'Call on its way' : k.d ? (k.d > 0 ? 'Leans up' : 'Leans down') : 'No lean';
      V.why = !k ? 'The facts are being collected. The call appears with the next refresh, about every 30 minutes.' : k.d ? `Most likely ${k.d > 0 ? 'up' : 'down'}, about ${k.p}%. Low confidence.` : 'The facts for and against cancel out.';
      return V;
    }
    const t5 = t - (t % 300), i = c.m5.findIndex((b) => b.t === t5), B = i > 0 && c.m5[i - 1].c, usd = B && dollar(t5 - 3600, t5, t5 - 300), u = usd && usd[usd.length - 1].t === t5 ? usd[usd.length - 1].v : null;
    if (c.now < t5 + 300) { V.when = 'first'; V.d = want; V.title = want ? null : 'Wait for the first 5 minutes'; V.why = want ? 'From the number. The price check comes when the first 5 minutes are finished.' : `The answer comes at ${c.at(t5 + 300)}.`; return V; }
    V.when = 'after'; if (!B) { V.title = 'No live price for that time'; V.why = ''; return V; }
    const g = c.m5[i].c - B, G = Math.sign(g), U = u == null ? 0 : dirOf(u, 0.03), strong = Math.abs(u) >= 0.1, k = D.usd[strong ? 'strong' : 'some'], moved = `In the first 5 minutes gold went ${G > 0 ? 'up' : G < 0 ? 'down' : 'nowhere'}${G ? ' ' + D0(g) : ''}${u == null ? '' : ` and the dollar ${U ? (U > 0 ? 'rose ' : 'fell ') + Math.abs(u).toFixed(2) + '%' : 'barely moved'}`}.`;
    if (want) { V.d = want === G ? want : 0; V.why = V.d ? `The number was ${lead.score > 0 ? 'stronger' : 'weaker'} for the dollar than forecast. ${moved} Past year: right ${of(F.h1)} times after an hour.` : `The number pointed ${want > 0 ? 'up' : 'down'}, but gold did not follow. ${moved}`; }
    else if (U && G === -U) { V.d = G; V.why = `${moved} ${k ? `Past year, after a dollar move like this gold was still on that side an hour later ${of(k.h1)} times.` : ''}`; }
    else V.why = `${moved} ${U && G ? 'They did not go opposite ways, so the news gave no clear push.' : 'That is too small to call.'}`;
    if (!V.d) V.title = 'No clear direction';
    const end = Math.min(t + 8 * 3600, E.dayClose(t)), after = c.m5.filter((b) => b.t >= t5 && b.t < end), net = after[after.length - 1].c - B, over = c.now >= end; V.net = net;
    V.now = `${over ? `By ${c.at(end)}` : 'Now'} gold is ${Math.abs(net) < 0.5 ? 'at its price' : `${D0(net)} ${net > 0 ? 'above' : 'below'} its price`} before the news${V.d && Math.abs(net) >= 0.5 && Math.sign(net) !== V.d ? ', so that push is gone' : ''}.`;
    return V;
  }
  const said = (V) => V.title || (V.d > 0 ? 'Gold up' : 'Gold down');
  const NC = window.NewsCall, book = () => (window.newsCalls && window.newsCalls()) || null, callAt = (t) => { const b = book(); return b && b.calls.find((k) => k.t === t); }, openRows = new Set();
  const noteAt = (t) => { const n = window.newsNotes && window.newsNotes(); return n && n.find((k) => k.t === t); };
  function result(c, k) { // was the call right? gold 30 minutes after the release, live if the recorder has not written it yet
    if (k.out) return k.out; const i = c.m5.findIndex((b) => b.t === k.t), z = c.m5.find((b) => b.t === k.t + NC.JUDGE - 300); if (i < 1 || !z || c.now < k.t + NC.JUDGE) return null;
    const move = z.c - c.m5[i - 1].c; return { move, ok: k.d ? k.d === Math.sign(move) : null, live: true };
  }
  const verdictWord = (o) => (o.ok == null ? 'no lean to judge' : o.ok ? 'right' : 'wrong');
  function fact(c, f, learn) { // one reason, with where it comes from and when
    const w = f.k ? NC.weight(learn[f.k]) : null, r = f.k && learn[f.k], when = f.at ? c.at(f.at, { month: 'short', day: 'numeric' }) : f.day || '', src = f.url && /^https:\/\//.test(f.url) ? `<a href="${c.esc(f.url)}" target="_blank" rel="noopener noreferrer">${c.esc(f.src)}</a>` : c.esc(f.src);
    return `<li>${f.k ? `<b>${NC.NAMES[f.k]}.</b> ` : ''}${c.esc(f.text)}<small>${src}${when ? `, ${when}` : ''}${r && r[1] ? `. Right ${r[0]} of ${r[1]} times so far${w ? '' : ', so it does not count'}` : ''}</small></li>`;
  }
  function dossier(c, v, k) { // everything behind one release
    const b = book(), learn = (b && b.learn) || {}, n = noteAt(v.t), side = (L, d) => L.filter((f) => f.d === d).map((f) => fact(c, f, learn)).join('') || '<li class="nil">Nothing found.</li>', flat = (L) => { const z = L.filter((f) => !f.d); return z.length ? `<h4>Takes no side</h4><ul>${z.map((f) => fact(c, f, learn)).join('')}</ul>` : ''; };
    const cols = (L) => `<div class="pc"><div class="pro"><h4>For gold up</h4><ul>${side(L, 1)}</ul></div><div class="con"><h4>For gold down</h4><ul>${side(L, -1)}</ul></div></div>${flat(L)}`, x = v.X.reduce((a, q) => (c.size(q) > c.size(a) ? q : a)), us = c.usual(x), out = k && result(c, k), used = k ? k.signs.filter((s) => s.v && s.w) : [];
    const list = (L) => join(L.map((s) => NC.NAMES[s.k].toLowerCase())), yes = used.filter((s) => s.v === k.d), no = used.filter((s) => s.v !== k.d);
    return `${k ? `<h3>Before the news</h3>${cols(k.facts)}
      <div class="fin"><h4>Final call: ${k.d ? `<span class="${tone(k.d)}">${arrow(k.d)} gold ${k.d > 0 ? 'up' : 'down'}</span>, about ${k.p}% likely` : 'no lean'}</h4><p>${k.d ? `Decided by ${list(yes)}${no.length ? `, against ${list(no)}` : ''}. Each sign counts by how often it was right before. Facts without a record are background.` : 'No sign with a good enough record points clearly to one side.'} ${us ? `Usual size of the move: about ${D0(us)} in 30 minutes, either way.` : ''}</p>
      <p class="hint">${k.late ? 'Worked out after the news, using only prices and forecasts from before it. It is not counted in the record.' : `Saved ${c.at(k.saved, { month: 'short', day: 'numeric' })}. It is locked one hour before the news.`}</p></div>` : `<p>${v.when === 'before' ? v.why : 'No call was saved for this release.'}${us ? ` Usual size of the move: about ${D0(us)} in 30 minutes, either way.` : ''}</p>`}
      ${v.ways ? `<h4>When the number comes out</h4><p class="a-ways">${v.ways.map((w) => `<span>${w[1]}: <b class="${tone(w[0])}">${arrow(w[0])} gold ${w[0] > 0 ? 'up' : 'down'}</b></span>`).join('')}</p>` : ''}
      ${v.when === 'after' ? `<h3>After the news</h3>${n ? `<p>${c.esc(n.sum)}</p>${cols(n.facts)}` : ''}` : ''}
      ${out ? `<div class="fin"><h4>Review: the call was ${verdictWord(out)}</h4><p>${out.live ? `Gold went ${out.move > 0 ? 'up' : 'down'} ${D0(out.move)} in the 30 minutes after the news. The full review follows with the next refresh.` : `${c.esc(out.why)}</p><p><b>What it learned.</b> ${c.esc(out.learned)}`}</p></div>` : ''}`;
  }
  function record(c) { // the scoreboard of the calls, and what each sign has learned
    const b = book(); if (!b) return ''; const J = b.calls.filter((k) => !k.late && k.d && k.out), R = b.test.red || [b.test.ok, b.test.n], old = b.calls.filter((k) => k.out && E.goldDay(k.t) !== E.goldDay(c.now)).slice(-6).reverse();
    return `<p><b>Calls saved before the news: ${J.length ? `${J.filter((k) => k.out.ok).length} right of ${J.length}` : 'none finished yet'}.</b> Past test of the same method on high-impact news: ${R[0]} right of ${R[1]}, ${Math.abs(R[0] / R[1] - 0.5) < 0.05 ? 'the same as a coin flip' : `${Math.round(R[0] / R[1] * 100)}%`}. Use the reasons, not the arrow alone.</p>
      <details data-k="learn"${openRows.has('learn') ? ' open' : ''}><summary>What it has learned so far</summary><p>After every US release each sign is marked right or wrong. A sign counts only while it is right more often than wrong, so one bad call changes little.</p><ul class="lrn">${Object.entries(NC.NAMES).filter(([k]) => b.learn[k]).map(([k, n]) => `<li><span>${n}</span><b>${b.learn[k][0]} of ${b.learn[k][1]}</b><em>${NC.weight(b.learn[k]) ? 'counts' : 'does not count'}</em></li>`).join('')}</ul>
      ${old.length ? `<h4>Earlier calls</h4><ul>${old.map((k) => `<li>${c.at(k.t, { month: 'short', day: 'numeric' })}, ${c.esc(join(k.names))}: ${k.d ? `gold ${k.d > 0 ? 'up' : 'down'}, <b>${verdictWord(k.out)}</b>` : 'no lean'}${k.late ? ' (not counted)' : ''}. ${c.esc(k.out.why)}</li>`).join('')}</ul>` : ''}</details>`;
  }
  function answers(c) {
    const ny = (t) => new Date(t * 1000).toLocaleString('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }) * 1, day = (t) => new Date(t * 1000).toLocaleDateString('en-US', { timeZone: 'America/New_York' }), T = new Map(), red = c.week.filter((x) => x.hi && ny(x.ts / 1000) >= 8 && ny(x.ts / 1000) < 17);
    for (const x of red) { const t = x.ts / 1000; if (day(t) !== day(c.now)) continue; if (!T.has(t)) T.set(t, []); T.get(t).push(x); }
    const V = [...T].sort((a, b) => a[0] - b[0]).map(([t, X]) => verdict(c, t, X)), next = red.find((x) => x.future && day(x.ts / 1000) !== day(c.now)), done = V.filter((v) => v.when !== 'before'), size = (v) => Math.max(...v.X.map(c.size));
    const top = done.length ? done.reduce((a, b) => (size(b) >= size(a) ? b : a)) : V[0], soon = V.find((v) => v.when === 'before'), box = $('ansList'), had = box.contains(document.activeElement) && document.activeElement.closest('[data-k]');
    html('ansList', V.length ? V.map((v) => { const k = callAt(v.t), out = k && v.when !== 'before' && result(c, k); return `<li><details data-k="${v.t}"${openRows.has(String(v.t)) ? ' open' : ''}><summary class="${v.d ? tone(v.d) : 'none'}${v.when === 'before' ? ' lean' : ''}"><div class="a-w"><b>${c.at(v.t)}</b><span>${c.esc(v.names)}</span>${v.X.flatMap((x) => x.items || []).filter((x) => x.forecast || x.actual).slice(0, 4).map((x) => `<small>${c.esc(x.title)}: ${x.actual ? `<b>${c.esc(x.actual)}</b>, ` : ''}forecast ${c.esc(x.forecast || 'none')}${x.previous ? `, last ${c.esc(x.previous)}` : ''}</small>`).join('')}</div>
      <div class="a-v">${v.d ? `<i class="${tone(v.d)}">${arrow(v.d)}</i>` : ''}<strong>${said(v)}</strong></div>
      <div class="a-r"><p>${v.why}</p>${v.now ? `<p><b>${v.now}</b></p>` : ''}${out ? `<p>Our call before the news: ${k.d ? `gold ${k.d > 0 ? 'up' : 'down'}, <b>${verdictWord(out)}</b>` : 'no lean'}${k.late ? ', not counted' : ''}.</p>` : ''}<span class="a-m">Reasons for and against</span></div></summary><div class="a-d">${dossier(c, v, k)}</div></details></li>`; }).join('') : `<li><div class="a-n"><strong>No high-impact US news today</strong><p>${next ? `Next: ${c.esc(c.name(next))}, ${c.at(next.ts / 1000, { weekday: 'long' })}.` : 'Nothing more on this week\'s calendar.'}</p></div></li>`);
    html('ansRec', record(c)); if (had && !box.contains(document.activeElement)) { const e = box.querySelector(`[data-k="${had.dataset.k}"] > summary`); if (e) e.focus({ preventScroll: true }); }
    html('newsLine', !top ? 'High-impact US news today: none' : `US news today: ${top.when === 'before' ? `${c.esc(top.names)} at ${c.at(top.t)}${top.d ? `, <b class="${tone(top.d)}">${arrow(top.d)} leaning ${top.d > 0 ? 'up' : 'down'}</b>, low confidence` : ''}` : top.d ? `<b class="${tone(top.d)}">${arrow(top.d)} ${said(top).toLowerCase()}</b> after ${c.esc(top.names)}` : `<b>${said(top).toLowerCase()}</b> after ${c.esc(top.names)}`}${soon && soon !== top ? `, next ${c.esc(soon.names)} at ${c.at(soon.t)}` : ''}`);
    return V.map((v) => { const k = callAt(v.t), n = noteAt(v.t); return `${c.at(v.t)} ${v.names}: ${said(v)}. ${v.ways ? v.ways.map((w) => `${w[1]}: gold ${w[0] > 0 ? 'up' : 'down'}. `).join('') : ''}${v.why} ${v.now || ''}${k ? ` Call before the news: ${k.d ? `gold ${k.d > 0 ? 'up' : 'down'}, ${k.p}%, low confidence` : 'no lean'}. Reasons: ${k.facts.concat(v.when === 'after' && n ? n.facts : []).map((f) => `${f.d > 0 ? 'for up' : f.d < 0 ? 'for down' : 'no side'}: ${f.k ? NC.NAMES[f.k] + '. ' : ''}${f.text}`).join(' ')}` : ''}`; }).join('\n') || 'No high-impact US news today.';
  }
  $('answer').addEventListener('toggle', (e) => { const k = e.target.dataset && e.target.dataset.k; if (k) openRows[e.target.open ? 'add' : 'delete'](k); }, true);

  function big(d, len, col) { const h = 26 + 38 * Math.min(1, len), y0 = d > 0 ? 70 - (70 - h) / 2 : (70 - h) / 2, y1 = d > 0 ? y0 - h : y0 + h, k = d > 0 ? 1 : -1; return d ? `<svg width="44" height="70" viewBox="0 0 44 70" aria-hidden="true"><path d="M22 ${y0}V${y1 + k * 6}M8 ${y1 + k * 16}L22 ${y1 + k * 2}L36 ${y1 + k * 16}" fill="none" stroke="${col}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/></svg>` : `<svg width="44" height="70" viewBox="0 0 44 70" aria-hidden="true"><path d="M6 35H38" stroke="${col}" stroke-width="7" stroke-linecap="round"/></svg>`; }
  const html = (id, h) => { const e = $(id); if (e._h !== h) e.innerHTML = e._h = h; };

  function render(c) {
    last = c; told = answers(c); const L = releases(c), g = choose(L), m = g && measure(c, g); cur = m;
    const next = c.week.find((x) => x.future && x.fam && x.fam !== 'Fed speech');
    html('imPick', L.length > 1 ? L.slice(0, 5).reverse().map((x) => `<button data-t="${x.t}" aria-pressed="${g && x.t === g.t}">${c.esc(x.names.map(short).join(' + '))}<small>${c.at(x.t, { weekday: 'short' })}</small></button>`).join('') : '');
    $('imBody').hidden = !m;
    if (!m) { $('imT').textContent = 'No US news has come out yet this week'; $('imS').textContent = next ? `Next: ${c.name(next)}, ${c.at(next.ts / 1000, { weekday: 'short' })}. This section fills in by itself the moment it is released.` : 'This section fills in by itself after the next US release.'; return; }
    const t0 = m.t - 5400, tEnd = Math.min(c.now, m.stop), usd = dollar(t0, tEnd - (tEnd % 300), m.t - 300), uNow = usd ? usd[usd.length - 1].v : null, dU = usd ? dirOf(uNow, 0.02) : 0, gp = m.net / m.B * 100, dG = dirOf(gp, 0.07);
    const verb = (d) => (d > 0 ? 'up' : d < 0 ? 'down' : 'almost flat'), today = E.goldDay(g.t) === E.goldDay(c.now);
    $('imT').textContent = `${join(g.names.map(short))}: ${usd ? `dollar ${verb(dU)}, ` : ''}gold ${verb(dG)}`;
    const pair = !usd ? 'The live dollar price is not answering, so only gold is shown.' : dU && dG ? (dU !== dG ? 'They moved in opposite directions, which is the usual pattern.' : `Both went ${verb(dG)} this time. The usual opposite pattern did not hold.`) : !dU && !dG ? 'Both are close to where they were before the news.' : dU ? 'The dollar moved, but gold is close to where it was before the news.' : 'The dollar is almost flat, so the dollar does not explain the move in gold.';
    $('imS').textContent = `Released ${c.at(g.t, today ? {} : { weekday: 'long' })}. ${pair}`;
    const when = m.over ? `by ${c.at(m.stop)}` : 'now', kept = Math.round(m.left * 100);
    const stepU = usd && usd.filter((p) => p.t < m.t).map((p, i, a) => (i ? p.v - a[i - 1].v : 0)), sdU = usd ? Math.sqrt(stepU.reduce((s, v) => s + v * v, 0) / Math.max(1, stepU.length - 1)) : 0, wide = (v, sd) => (Math.abs(v) > 1.28 * sd * Math.sqrt(Math.max(1, m.mins / 5)) ? 'More than a normal move' : 'Inside a normal move');
    html('imTiles', `<div class="tile"><div>${big(dU, usd ? Math.abs(uNow) / 0.3 : 0, USD)}</div><p><span>US dollar ${when}</span><b>${usd ? pct(+uNow.toFixed(2)) : 'No price'}</b><small>since the news. ${usd ? wide(uNow, sdU) : ''}</small></p></div>
      <div class="tile"><div>${big(dG, Math.abs(gp) / 1, GOLD)}</div><p><span>Gold ${when}</span><b>${m.net < 0 ? '-' : '+'}${D0(m.net)}</b><small>${pct(+gp.toFixed(2))} since the news. ${wide(m.net, m.sd)}</small></p></div>`);
    const word = { forming: 'The first move is still forming', quiet: 'No clear news move', further: 'The news move went further', holding: 'The news move is holding', back: 'Back to normal', turned: 'The news move reversed' }[m.state];
    const say = { forming: 'Wait for the first 30 minutes to finish before reading it.', quiet: `In the first 30 minutes gold moved ${D0(m.far0)} at most, no more than a normal half hour.`, further: `Gold is ${D0(m.net - m.far0)} beyond its first 30-minute reaction.`, holding: `About ${kept}% of the first reaction is left.`, back: 'Gold is close to the price it had before the news.', turned: `Gold is now ${D0(m.net)} on the other side of its pre-news price.` }[m.state];
    const calm = m.recent <= 1.4 * m.normal, pace = m.state === 'forming' ? '' : m.over ? '' : calm ? 'The speed of the candles is back to normal.' : 'The candles are still faster than normal.';
    const pos = (v) => Math.max(2, Math.min(98, 25 + v * 45));
    html('imState', `<h3>${word}${m.over ? `, ${c.at(m.stop)}` : ''}</h3><p>${say} ${(m.state === 'further' || m.state === 'holding') && Math.abs(m.net) <= 1.28 * m.sd * Math.sqrt(Math.max(1, m.mins / 5)) ? 'By now, a gap this size also happens on days without news.' : ''} ${pace}</p>${m.state === 'forming' || m.state === 'quiet' ? '' : `<div class="gauge" role="img" aria-label="${kept}% of the first reaction is left"><i style="left:${pos(Math.min(0, m.left))}%;width:${pos(Math.max(0, m.left)) - pos(Math.min(0, m.left))}%"></i><u style="left:25%"></u><u style="left:70%"></u><b style="left:${pos(m.left)}%"></b></div><div class="g-l"><span style="left:25%">Before news<br>${M(m.B)}</span><span style="left:70%">First reaction<br>${M(m.B + m.far0)}</span></div>`}`);
    const top = Math.max(m.first, m.recent, m.normal), bar = (n, v, k) => `<div><span>${n}</span><i><u class="${k}" style="width:${(v / top * 100).toFixed(1)}%"></u></i><b>${D0(v)}</b></div>`;
    html('imPace', `<h3>Gold's speed, high to low in 30 minutes</h3>${bar('Normal', m.normal, 'n')}${bar(m.state === 'forming' ? 'So far' : 'After the news', m.first, 'f')}${m.state === 'forming' ? '' : bar(m.over ? 'At the end' : 'Last 30 min', m.recent, 'l')}`);
    both(c, m, g, usd);
    // what may come next
    const N = $('nextMap'), A = c.after && c.after.first, where = (m.p - m.B) / (m.extreme - m.B), spot = where < 1 / 3 ? 'near' : where < 2 / 3 ? 'mid' : 'far';
    if (m.over || !c.open) {
      $('nextT').textContent = 'What comes next'; const v = next && c.usual(next);
      html('nextS', next ? `<p>This release is finished. The next one is <b>${c.esc(c.name(next))}</b>, ${c.at(next.ts / 1000, { weekday: 'short' })}.</p>${v ? `<p>Gold usually travels about <b>${D0(v)}</b>, high to low, in the 30 minutes after it.</p>` : ''}<ul class="ways"><li><i class="dn">▼</i><span><b>Stronger than forecast</b> usually lifts the dollar and weighs on gold.</span></li><li><i class="up">▲</i><span><b>Weaker than forecast</b> usually lowers the dollar and helps gold.</span></li></ul>` : '<p>This release is finished, and nothing more is on this week\'s calendar. A new map appears after the next US release.</p>'); N.replaceChildren(); return;
    }
    if (m.state === 'forming') { $('nextT').textContent = 'What can happen next'; html('nextS', `<p>The map appears at ${c.at(m.t + 1800)}, when the first 30 minutes are finished.</p>`); N.replaceChildren(); return; }
    $('nextT').textContent = 'What can happen next'; const live = m.state === 'further' || m.state === 'holding', w = m.s > 0 ? 'high' : 'low';
    if (live) {
      const k = A && A[spot], n = k && k[0] + k[1] + k[2]; map(c, m, [{ p: m.extreme, name: `News ${w}` }, { p: m.B, name: 'Price before the news', dash: '6 4' }]);
      const cs = (s) => (s > 0 ? 'up' : 'dn');
      html('nextS', `<ul class="ways"><li><i class="${cs(m.s)}">${arrow(m.s)}</i><span><b>The impact goes on</b> if gold passes the news ${w}, ${M(m.extreme)}.${n >= 20 ? ` That came first in ${k[0]} of ${n} past cases.` : ''}</span></li><li><i class="${cs(-m.s)}">${arrow(-m.s)}</i><span><b>Back to normal</b> if gold returns to ${M(m.B)}.${n >= 20 ? ` That came first in ${k[1]} of ${n}.` : ''}</span></li></ul><p class="hint">${n >= 20 ? `Past year, after US news, when gold stood ${{ near: 'closer to the pre-news price', mid: 'about halfway between the two', far: `closer to the news ${w}` }[spot]}. Counted over the next 4 hours. In the other ${k[2]}, neither price was reached. The nearer price is usually reached first, so this is not a signal.` : 'Too few past cases at this point to count.'}</p>`);
    } else {
      map(c, m, [{ p: c.up.p, name: 'Break up level' }, { p: c.down.p, name: 'Break down level' }]);
      html('nextS', `<ul class="ways"><li><i class="up">▲</i><span><b>Up</b> if gold breaks ${M(c.up.p)}.</span></li><li><i class="dn">▼</i><span><b>Down</b> if gold breaks ${M(c.down.p)}.</span></li></ul><p class="hint">The news is no longer steering gold, so the levels of the main map decide.</p>`);
    }
  }
  $('imPick').onclick = (e) => { const b = e.target.closest('button'); if (b && last) { picked = +b.dataset.t; render(last); const n = $('imPick').querySelector(`[data-t="${picked}"]`); if (n) n.focus({ preventScroll: true }); } };
  let rz; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => last && render(last), 150); });
  load(); setInterval(load, 45000); document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
  return { render, summary: () => told + '\n' + (cur ? ['imT', 'imS', 'imState', 'nextS'].map((i) => $(i).innerText.replace(/\n+/g, ' ')).join('\n') : $('imT').textContent + '. ' + $('imS').textContent) };
};
