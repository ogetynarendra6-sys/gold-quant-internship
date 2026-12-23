// Live side of the Main map: feeds the rule in maprule.js and puts its answer into plain words.
// Real buying and selling comes from the gold futures on Gate (XAU_USDT), the dollar from Kraken's euro price.
window.MainMap = function (onChange) {
  const E = window.GoldEngine, R = window.MapRule, GATE = 'https://api.gateio.ws/api/v4/futures/usdt/contract_stats?contract=XAU_USDT&interval=15m', KRAKEN = 'https://api.kraken.com/0/public/OHLC?pair=EURUSD&interval=5';
  const flow = new Map(), nowS = () => Date.now() / 1000, M1 = (x) => '$' + x.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const LATE = 0.25, NEWS = 900; // how far, in stops, an entry may be missed, and the quiet time around big news
  let m5 = [], h1 = [], out = null, euro = null, busy = false;
  const S = { get: () => out, dollar: () => euro, flowOk: () => flow.has(lastClosed()) };

  const lastClosed = () => (m5.length ? Math.floor((m5[m5.length - 1].t + 300) / 900) * 900 - 900 : 0);
  const json = async (u) => { const c = new AbortController(), to = setTimeout(() => c.abort(), 10000); try { const r = await fetch(u, { signal: c.signal }); if (!r.ok) throw new Error(r.status); return await r.json(); } finally { clearTimeout(to); } };
  const take = (a) => { for (const x of a) if (x.time + 900 <= nowS()) flow.set(x.time, [+x.long_taker_size || 0, +x.short_taker_size || 0]); };
  async function loadFlow() {
    if (busy) return; busy = true;
    try { const t = Math.floor(nowS() / 900) * 900; if (flow.size < 600) (await Promise.all([12, 6].map((d) => json(`${GATE}&limit=1000&from=${t - d * 86400}`)))).forEach(take); take(await json(`${GATE}&limit=20`)); solve(); } catch (e) {} finally { busy = false; }
  }
  async function loadEuro() {
    try { const r = await json(KRAKEN), a = Object.values(r.result || {}).find(Array.isArray); if (!a || a.length < 14) return; const z = a[a.length - 1]; if (nowS() - z[0] > 1800) { euro = null; return; } euro = -(Math.log(+z[4]) - Math.log(+a[a.length - 13][4])) * 100; onChange(); } catch (e) {}
  }
  function solve() {
    if (m5.length < 1000 || h1.length < 210) return; const o = R.reads(m5, h1, flow, E.goldDay), T = R.trades(m5, o.at); out = { now: o.at[m5.length - 1], last: m5[m5.length - 1], known: o.known, trades: T, B: o.B }; onChange();
  }
  // closed 5m and 1h candles, after every close
  S.update = (a, b) => { m5 = a; h1 = b; solve(); if (!S.flowOk()) loadFlow(); };

  // The answer right now. bar: the candle still forming. news: the nearest big release {t, name} or null
  S.answer = (bar, news) => {
    if (!out) return null; const s = out.now, c = bar.c, T = out.trades, last = T[T.length - 1], four = s.four || [0, 0, 0, 0], n = (d) => four.filter((x) => x === d).length, word = (d) => (d > 0 ? 'up' : 'down');
    const lead = n(1) === n(-1) ? 0 : n(1) > n(-1) ? 1 : -1, a = { state: 'wait', side: 0, h1: s.h1, line: s.line, four, lead, count: Math.max(n(1), n(-1)), ready: s.m15 && s.m15 === s.h1 ? s.m15 : 0, done: T.filter((x) => !x.open) };
    if (last && last.open) { // the trade the rule is in
      const d = last.side, since = bar.t >= last.t, hit = since && (d > 0 ? bar.l <= last.stop : bar.h >= last.stop) ? 'stop' : since && (d > 0 ? bar.h >= last.target : bar.l <= last.target) ? 'target' : null, gone = (c - last.entry) * d / last.risk;
      if (!hit) { a.trade = last; a.side = d; a.state = nowS() - last.t <= 900 && Math.abs(gone) <= LATE ? 'enter' : 'running'; } else a.just = hit;
    }
    if (!a.trade && a.ready) { a.state = 'ready'; a.side = a.ready; a.trigger = a.side > 0 ? out.last.h : out.last.l; }
    if (news && Math.abs(news.t - nowS()) <= NEWS && a.state !== 'running') { a.state = 'news'; a.news = news; }
    a.noFlow = !S.flowOk();
    a.next = a.state === 'news' ? `${news.name} is due or just came out. Wait until 15 minutes after it.`
      : a.state === 'enter' ? `Entry near ${M1(last.entry)}. Stop ${M1(last.stop)}. Target ${M1(last.target)}.`
      : a.state === 'running' ? `A ${a.side > 0 ? 'buy' : 'sell'} started at ${M1(last.entry)}. It is late now, so do not chase. Wait for the next one.`
      : a.state === 'ready' ? `${a.side > 0 ? 'Buy' : 'Sell'} only if a 5m candle closes ${a.side > 0 ? 'above' : 'below'} ${M1(a.trigger)}.`
      : a.noFlow ? 'The buying and selling feed is not answering, so there is no signal right now.'
      : s.m15 ? `15m points ${word(s.m15)}, but 1H points ${word(s.h1)}. Wait until they agree.`
      : `1H points ${word(s.h1)}. Wait until all four 15m checks point ${word(s.h1)} too.`;
    return a;
  };
  S.start = () => { loadFlow(); loadEuro(); setInterval(loadEuro, 60000); setInterval(() => { if (!document.hidden && m5.length && !S.flowOk()) loadFlow(); }, 4000); };
  return S;
};
