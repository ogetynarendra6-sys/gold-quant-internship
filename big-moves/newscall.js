// The call before a US release: signs for and against gold, one final answer, and what is learned after the result.
// Pure functions, shared by the page, the recorder (scripts/update_newscalls.js) and the past test (research/day13_news_call_test.js).
// Each sign votes gold up (1), down (-1) or stays out (0). A sign's weight comes only from its own record on earlier releases:
// right more often than wrong = it counts, a coin flip or worse = it is shown but counts for nothing. After every release the records are updated.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.NewsCall = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const PRIOR = 20, KEEP = 12, JUDGE = 1800;   // a sign starts as if it had 20 right and 20 wrong; a call is judged 30 minutes after the release
  const NAMES = { habit: 'What gold did after this news before', streak: 'The last surprise', guess: 'What forecasters expect', day: 'Gold over the last 24 hours', run: 'Gold in the last 4 hours', usd: 'The dollar over the last 24 hours' };
  const num = (s) => { const m = String(s == null ? '' : s).replace(/,/g, '').match(/-?\d+(\.\d+)?/); return m ? +m[0] : null; };
  const good = (title) => (/Unemployment|Claims|Jobless/i.test(title) ? -1 : 1);   // is a higher number good for the dollar?
  const change = (H, t, n) => { let i = H.length - 1; while (i >= 0 && H[i].t + 3600 > t) i--; return i < n || t - H[i].t > 4 * 86400 ? null : (H[i].c / H[i - n].c - 1) * 100; };
  const word = (x) => `${x > 0 ? 'up' : 'down'} ${Math.abs(x).toFixed(2)}%`;
  // ev: {t, fam, items: [{title, forecast, previous}]}; gold and usd: hourly bars {t, c}, usd rises when the dollar is stronger; mem: what was seen after each kind of news
  function signs(ev, gold, usd, mem) {
    const m = (mem && mem[ev.fam]) || { g: [] }, up = m.g.filter((x) => x > 0).length, n = m.g.length, out = [], add = (k, v, text) => out.push({ k, v, text });
    if (n >= 6) add('habit', up / n >= 0.6 ? 1 : up / n <= 0.4 ? -1 : 0, `Gold rose in the 30 minutes after ${up} of the last ${n}.`);
    if (m.s && ev.t - m.st < 50 * 86400) add('streak', -m.s, `Last time the number was ${m.s > 0 ? 'stronger' : 'weaker'} for the dollar than forecast.`);
    const it = (ev.items || []).find((x) => num(x.forecast) != null && num(x.previous) != null);
    if (it) { const f = num(it.forecast), p = num(it.previous), d = Math.sign(f - p) * good(it.title); add('guess', -d, `${it.title}: forecast ${it.forecast}, last ${it.previous}. ${d ? `That is ${d > 0 ? 'good' : 'bad'} for the dollar.` : 'No change expected.'}`); }
    const a = change(gold, ev.t, 24), b = change(gold, ev.t, 4), u = change(usd || [], ev.t, 24);
    if (a != null) add('day', Math.abs(a) >= 0.3 ? Math.sign(a) : 0, `Gold is ${word(a)}.`);
    if (b != null) add('run', Math.abs(b) >= 0.15 ? Math.sign(b) : 0, `Gold is ${word(b)}.`);
    if (u != null) add('usd', Math.abs(u) >= 0.15 ? -Math.sign(u) : 0, `The dollar is ${word(u)}.`);
    return out;
  }
  const weight = (r) => Math.max(0, Math.log(((r ? r[0] : 0) + PRIOR) / ((r ? r[1] - r[0] : 0) + PRIOR)));
  function decide(S, learn) { // the final answer, and how likely it is by the signs' own records
    const L = S.map((s) => ({ ...s, w: +weight(learn[s.k]).toFixed(3) })), x = L.reduce((a, s) => a + s.v * s.w, 0);
    return { d: Math.abs(x) < 0.02 ? 0 : Math.sign(x), p: Math.round(100 / (1 + Math.exp(-Math.abs(x)))), signs: L };
  }
  function learnFrom(S, move, learn) { const d = Math.sign(move); if (d) for (const s of S) if (s.v) { const r = learn[s.k] || (learn[s.k] = [0, 0]); r[1]++; if (s.v === d) r[0]++; } }
  function remember(mem, fam, t, move, score) { const m = mem[fam] || (mem[fam] = { g: [] }); if (move) { m.g.push(Math.sign(move)); if (m.g.length > KEEP) m.g.shift(); } if (score != null) { m.s = Math.sign(score); m.st = t; } }
  // Why a finished call was right or wrong. x: {move: gold in 30 minutes, normal: a normal half hour (net), score: +1 number good for the dollar, usd: dollar % in 30 minutes}
  function review(call, x, learn) {
    const D = (v) => '$' + Math.abs(v).toFixed(Math.abs(v) < 10 ? 1 : 0), m = Math.sign(x.move), ok = call.d ? call.d === m : null, why = [], votes = call.signs.filter((s) => s.v), names = (L) => L.map((s) => NAMES[s.k].toLowerCase()).join(', '), hit = votes.filter((s) => s.v === m), miss = votes.filter((s) => s.v !== m);
    why.push(`Gold went ${m > 0 ? 'up' : 'down'} ${D(x.move)} in the 30 minutes after the news.`);
    if (x.score) why.push(`The number came out ${x.score > 0 ? 'stronger' : 'weaker'} for the dollar than forecast, which nobody could know before.`);
    if (x.usd != null && Math.abs(x.usd) >= 0.03) why.push(`The dollar ${x.usd > 0 ? 'rose' : 'fell'} ${Math.abs(x.usd).toFixed(2)}%${Math.sign(x.usd) === -m ? ', and gold went the other way' : ', and gold went the same way, so something else also moved gold'}.`);
    if (Math.abs(x.move) < x.normal) why.push('That is no bigger than a normal half hour, so luck decided most of it.');
    const rec = (L) => L.map((s) => `${NAMES[s.k].toLowerCase()} (now ${learn[s.k][0]} right of ${learn[s.k][1]})`).join(', ');
    return { ok, why: why.join(' '), learned: [hit.length ? `Pointed the right way, so they count a little more: ${rec(hit)}.` : '', miss.length ? `Pointed the wrong way, so they count a little less: ${rec(miss)}.` : ''].filter(Boolean).join(' ') || 'No sign took a side, so nothing changed.' };
  }
  return { review, signs, decide, learnFrom, remember, weight, num, good, NAMES, JUDGE };
});
