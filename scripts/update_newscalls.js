// Before every US high-impact release: collects dated facts for and against gold, and writes one final call. After it: judges the call,
// says why it was right or wrong, and updates what the signs have learned. Runs with the news refresh, writes big-moves/news/news-calls.json.
// A call may be refreshed until one hour before the release. After that it is never touched, except to add the result.
//   calls: t release time, names, fam, d 1 up / -1 down / 0 no answer, p how likely (percent), signs with votes and weights,
//          facts {d, text, src, url, at}, saved when written, late = worked out after the news (shown, never counted), out result and review
const fs = require('fs'), path = require('path'), E = require('../big-moves/engine.js'), N = require('../big-moves/newscall.js');
const DIR = path.join(__dirname, '../big-moves'), FILE = path.join(DIR, 'news/news-calls.json');
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')); } catch (e) { return d; } };
const FAM = [['ADP', 'ADP '], ['NFP', 'Non-Farm Employment Change'], ['NFP', 'Unemployment Rate'], ['NFP', 'Average Hourly Earnings'], ['CPI', 'CPI'], ['PPI', 'PPI'], ['Retail Sales', 'Retail Sales'], ['ISM Manufacturing', 'ISM Manufacturing'], ['ISM Services', 'ISM Services'], ['JOLTS', 'JOLTS'], ['Jobless Claims', 'Unemployment Claims'], ['GDP', 'GDP'], ['PCE', 'PCE'], ['FOMC', 'Federal Funds Rate'], ['FOMC', 'FOMC'], ['UoM Sentiment', 'UoM'], ['Flash PMI', 'Flash'], ['Philly Fed', 'Philly'], ['Empire State', 'Empire'], ['Durable Goods', 'Durable'], ['Consumer Confidence', 'CB Consumer'], ['Home Sales', 'Home Sales'], ['Employment Cost', 'Employment Cost'], ['Richmond Fed', 'Richmond']];
const fam = (t) => (/Speaks|Testifies|Speech/.test(t) ? 'Fed speech' : (FAM.find(([, k]) => t.includes(k)) || [t])[0]);
const HL = 'https://app.hyperliquid.xyz/trade/xyz:GOLD', FF = 'https://www.forexfactory.com/calendar';

const get = async (u, o) => { const r = await fetch(u, { signal: AbortSignal.timeout(30000), ...o }); if (!r.ok) throw new Error(u.slice(0, 60) + ' HTTP ' + r.status); return r.json(); };
const candles = async (coin, interval, days) => (await get('https://api.hyperliquid.xyz/info', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'candleSnapshot', req: { coin, interval, startTime: Date.now() - days * 864e5, endTime: Date.now() } }) })).map((x) => ({ t: x.t / 1000, c: +x.c })).filter((b) => E.isOpen(b.t));
const yahoo = async (s, interval, range) => { const r = (await get(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s)}?interval=${interval}&range=${range}`, { headers: { 'User-Agent': 'Mozilla/5.0' } })).chart.result[0], c = r.indicators.quote[0].close; return r.timestamp.map((t, i) => ({ t: interval === '1h' ? t - (t % 3600) : t, c: c[i] })).filter((x) => x.c); };

// Headlines whose own words say which way the dollar or rates are going. Unclear or mixed ones are left out.
const DOWN = /rate[- ]hikes?|hike bets|hotter|sticky|hawkish|yields? (rise|climb|jump|edge (up|higher)|surge)|dollar('s)? (strength|gains|rises|climbs|firms|extends)|firm dollar/i;
const UP = /rate cuts?|cooler|cools|softer|dovish|yields? (fall|drop|slip|ease|decline)|dollar('s)? (weak|falls|slips|drops|slides)|weaker dollar|safe[- ]haven|recession|shutdown/i;
const SKIP = /\b(no|not|despite|unlikely|without|if|could|may|might|will|\w+n't)\b|\?|\b(UK|Euro\w*|ECB|German\w*|Japan\w*|BOJ|India\w*|Austral\w*|RBA|Canad\w*|China|Chinese|Malaysia\w*|ETFs?|mortgages?|Bitcoin|crypto|silver)\b/i;
function headlineFacts(items, t) {
  const out = []; for (const d of [1, -1]) out.push(...items.filter((h) => h.t < t && h.t > t - 86400 && !SKIP.test(h.title) && UP.test(h.title) === (d > 0) && DOWN.test(h.title) === (d < 0)).slice(0, 2).map((h) => ({ d, text: h.title, src: h.src, url: h.link, at: h.t })));
  return out;
}
function factsOf(S, now, t, X) {
  const F = S.map((s) => ({ d: s.v, k: s.k, text: s.text, src: { habit: 'Our price records', streak: 'US Bureau of Labor Statistics', guess: 'Forex Factory', day: 'Hyperliquid gold', run: 'Hyperliquid gold', usd: X.usdSrc }[s.k], url: { streak: 'https://www.bls.gov/', guess: FF, day: HL, run: HL, usd: X.usdUrl }[s.k], at: Math.min(now, t) }));
  const y = (X.tnx || []).filter((b) => b.t < (now < t ? t : t - 43200)); /* a daily bar keeps moving after the news, so a late call skips that day */ if (y.length > 5) { const a = y[y.length - 1], b = y[y.length - 6], c = a.c - b.c; F.push({ d: Math.abs(c) >= 0.05 ? -Math.sign(c) : 0, text: `The 10-year US Treasury yield is ${a.c.toFixed(2)}%, ${Math.abs(c) < 0.005 ? 'unchanged' : `${c > 0 ? 'up' : 'down'} ${Math.abs(c).toFixed(2)} points`} in five trading days. ${c > 0 ? 'Higher yields make gold less attractive.' : 'Lower yields help gold.'}`, src: 'Yahoo Finance', url: 'https://finance.yahoo.com/quote/%5ETNX/', at: a.t }); }
  return F.concat(headlineFacts(X.heads || [], t));
}
function update(S, week, X, now) {
  const G = new Map(), size = (f) => (X.impact[f] ? X.impact[f].x : 0); for (const e of week) { const t = Date.parse(e.date) / 1000; if (!G.has(t)) G.set(t, []); G.get(t).push({ ...e, fam: fam(e.title) }); }
  for (const [t, L] of [...G].sort((a, b) => a[0] - b[0])) {
    const red = L.filter((e) => e.impact === 'High'), use = red.length ? red : L, x = use.reduce((a, b) => (size(b.fam) > size(a.fam) ? b : a)), i = S.calls.findIndex((k) => k.t === t), old = S.calls[i];
    if (S.done.includes(t) || t > now + 40 * 3600) continue;
    const s = N.signs({ t, fam: x.fam, items: use.filter((e) => e.fam === x.fam) }, X.gold, X.usd, S.mem), c = N.decide(s, S.learn);
    if (red.length && (!old || now < t - 3600)) { // write or refresh the call
      const k = { t, fam: x.fam, names: [...new Set(red.map((e) => e.fam))], d: c.d, p: c.p, signs: c.signs.map(({ k, v, w }) => ({ k, v, w })), facts: factsOf(s, now, t, X), saved: now, ...(now >= t ? { late: true } : {}) };
      if (old) S.calls[i] = k; else S.calls.push(k);
    }
    const B = X.m5.filter((b) => b.t < t).pop(), Z = X.m5.find((b) => b.t === t + N.JUDGE - 300); if (now < t + N.JUDGE + 60 || !B || !Z || t - B.t > 900) continue;
    // the result: judge, explain, learn
    const move = +(Z.c - B.c).toFixed(1), k = S.calls.find((q) => q.t === t), votes = k ? k.signs : c.signs, own = L.filter((e) => e.fam === x.fam), score = own.every((e) => e.actual) ? Math.sign(own.reduce((a, e) => a + (e.abw === 1 ? 1 : e.abw === 2 ? -1 : 0), 0)) : null;
    if (score == null && ['NFP', 'CPI', 'PPI', 'JOLTS'].includes(x.fam) && now < t + 86400) continue; // the official number is on its way
    const e0 = X.eur.filter((b) => b.t < t).pop(), e1 = X.eur.filter((b) => b.t < t + N.JUDGE).pop(), usd = e0 && e1 ? +((e0.c / e1.c - 1) * 100).toFixed(3) : null;
    N.learnFrom(votes, move, S.learn); for (const f of new Set(L.map((e) => e.fam))) N.remember(S.mem, f, t, move, f === x.fam ? score : null);
    if (k) k.out = { move, score, usd, at: now, ...N.review(k, { move, score, usd, normal: X.normal / 100 * B.c }, S.learn) };
    S.done.push(t); S.done = S.done.slice(-80);
  }
  S.calls.sort((a, b) => a.t - b.t); S.calls = S.calls.slice(-200); return S;
}
module.exports = { update, headlineFacts };
if (require.main === module) (async () => {
  const S = read('news/news-calls.json', null); if (!S) throw new Error('no starting memory: run research/day13_news_call_test.js --seed');
  const old = JSON.stringify(S), soft = (p) => p.catch((e) => { console.log('skipped:', e.message); return null; });
  const [m5, gold, eur, eurH, dxy, tnx] = await Promise.all([candles('xyz:GOLD', '5m', 10), candles('xyz:GOLD', '1h', 15), soft(candles('xyz:EUR', '5m', 10)), soft(candles('xyz:EUR', '1h', 15)), soft(yahoo('DX-Y.NYB', '1h', '1mo')), soft(yahoo('^TNX', '1d', '1mo'))]);
  const J = read('live-stats.json', {}), X = { m5, gold, eur: eur || [], usd: dxy || (eurH || []).map((b) => ({ t: b.t, c: 1 / b.c })), usdSrc: dxy ? 'Dollar index, Yahoo Finance' : 'Euro price, Hyperliquid', usdUrl: dxy ? 'https://finance.yahoo.com/quote/DX-Y.NYB/' : 'https://app.hyperliquid.xyz/trade/xyz:EUR', tnx, heads: read('news/headlines.json', { items: [] }).items, impact: J.impact || {}, normal: (J.after && J.after.normal) || 0.162 };
  update(S, read('news/week.json', { events: [] }).events, X, Math.floor(Date.now() / 1000));
  if (JSON.stringify(S) !== old) { const { calls, ...rest } = S; fs.writeFileSync(FILE, JSON.stringify(rest).slice(0, -1) + ',"calls":[\n' + calls.map((k) => JSON.stringify(k)).join(',\n') + '\n]}\n'); }
  console.log('news calls', S.calls.length, S.calls.slice(-1));
})().catch((e) => { console.error(e); process.exit(1); });
