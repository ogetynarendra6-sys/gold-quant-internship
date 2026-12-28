// Live gold data, straight from free public feeds to the visitor's browser. No key, no server of ours.
// Main:   gold perpetual (xyz:GOLD) on Hyperliquid: candles, every trade with its aggressive side, and the order book.
// Backup: PAX Gold token candles on Binance's public market-data host, if the main feed is down.
// Spot:   gold-api.com, shown only to compare. Candles outside gold market hours are dropped, so weekends do not bend the levels.
window.GoldFeed = function (on, h1Days = 45, wide = false) { // wide: also the order book in $10 steps, as S.far
  const E = window.GoldEngine, COIN = 'xyz:GOLD', REST = 'https://api.hyperliquid.xyz/info', WS = 'wss://api.hyperliquid.xyz/ws';
  const S = { m5: [], h1: [], book: null, far: null, spot: null, source: 'main', at: 0, ok: false };
  let ws = null, tries = 0, last = 0, flowFrom = Infinity, loading = false;
  const flow = new Map(), seen = new Set();           // real trades per 5-minute candle
  const get = async (url, body) => {
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 15000);
    try { const r = await fetch(url, { signal: ctl.signal, ...(body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } finally { clearTimeout(to); }
  };
  const open = (b) => E.isOpen(b.t);
  const bar = (x) => ({ t: x.t / 1000, o: +x.o, h: +x.h, l: +x.l, c: +x.c, v: +x.v });
  const main = async (interval, days) => (await get(REST, { type: 'candleSnapshot', req: { coin: COIN, interval, startTime: Date.now() - days * 864e5, endTime: Date.now() } })).map(bar).filter(open);
  const spare = async (interval, pages, ms) => {
    let end = Date.now(), out = [];
    for (let i = 0; i < pages; i++) { const k = await get(`https://data-api.binance.vision/api/v3/klines?symbol=PAXGUSDT&interval=${interval}&limit=1000&endTime=${end}`); if (!k.length) break; out = k.concat(out); end = k[0][0] - 1; }
    return out.map((x) => ({ t: x[0] / 1000, o: +x[1], h: +x[2], l: +x[3], c: +x[4], v: +x[5], d: 2 * x[9] - x[5], real: true })).filter(open);
  };
  async function load() {
    if (loading) return; loading = true;
    try {
      let m5, h1;
      try { [m5, h1] = await Promise.all([main('5m', 17), main('1h', h1Days)]); if (m5.length < 1000 || h1.length < 210) throw new Error('short history'); S.source = 'main'; }
      catch (e) { [m5, h1] = await Promise.all([spare('5m', 4), spare('1h', 1)]); S.source = 'backup'; S.book = S.far = null; }
      S.m5 = m5; S.h1 = h1; S.ok = m5.length > 0; S.at = Date.now(); applyFlow(); on('history', S);
    } catch (e) { S.ok = S.m5.length > 0; on('error', S); } finally { loading = false; }
  }
  function applyFlow() {
    if (S.source !== 'main') return;
    for (const b of S.m5.slice(-200)) { const f = flow.get(b.t); if (f && b.t >= flowFrom) { b.d = f.b - f.s; b.real = true; } }
  }
  function trades(list) {
    for (const x of list) {
      if (seen.has(x.tid) || x.time < S.connected) continue; seen.add(x.tid); if (seen.size > 20000) seen.clear();
      const t = Math.floor(x.time / 300000) * 300, f = flow.get(t) || { b: 0, s: 0 }; f[x.side === 'B' ? 'b' : 's'] += +x.sz; flow.set(t, f);
    }
  }
  function candle(x) {
    const b = bar(x), n = S.m5.length; if (!open(b) || !n) return;
    const p = S.m5[n - 1], f = flow.get(b.t); if (f && b.t >= flowFrom) { b.d = f.b - f.s; b.real = true; }
    if (b.t === p.t) S.m5[n - 1] = b; else if (b.t > p.t) { if (b.t - p.t > 600 && E.isOpen(b.t - 600)) load(); S.m5.push(b); applyFlow(); } else return;
    S.at = Date.now(); on('tick', S);
  }
  function connect() {
    ws = new WebSocket(WS); const me = ws;
    ws.onopen = () => {
      tries = 0; last = S.connected = Date.now(); flowFrom = Math.ceil(last / 300000) * 300; // only candles we watch from their first second count as real
      for (const s of [{ type: 'candle', coin: COIN, interval: '5m' }, { type: 'trades', coin: COIN }, { type: 'l2Book', coin: COIN, nSigFigs: 4 }, ...(wide ? [{ type: 'l2Book', coin: COIN, nSigFigs: 3 }] : [])]) me.send(JSON.stringify({ method: 'subscribe', subscription: s }));
    };
    ws.onmessage = (e) => {
      last = Date.now(); let m; try { m = JSON.parse(e.data); } catch (x) { return; }
      if (S.source !== 'main') return;
      if (m.channel === 'candle') [].concat(m.data).forEach(candle);
      else if (m.channel === 'trades') trades(m.data);
      else if (m.channel === 'l2Book' && m.data.levels) { const L = (a) => a.map((x) => ({ p: +x.px, s: +x.sz })); const k = { bids: L(m.data.levels[0]), asks: L(m.data.levels[1]), at: last }, gap = Math.min(...k.bids.slice(1).map((x, i) => k.bids[i].p - x.p)); if (wide && gap > 5) S.far = k; else { S.book = k; on('book', S); } }
    };
    ws.onclose = () => { if (ws === me) { S.book = S.far = null; on('status', S); setTimeout(connect, Math.min(30000, 1000 * 2 ** tries++)); } };
    ws.onerror = () => me.close();
  }
  const spot = () => get('https://api.gold-api.com/price/XAU').then((r) => { S.spot = { p: r.price, at: Date.parse(r.updatedAt) }; on('status', S); }).catch(() => {});
  S.fresh = () => S.source === 'main' ? Date.now() - last < 45000 : Date.now() - S.at < 90000;
  S.start = () => {
    load().then(connect); spot(); setInterval(spot, 60000);
    setInterval(() => { if (ws && ws.readyState === 1) { if (Date.now() - last > 60000) ws.close(); else ws.send('{"method":"ping"}'); } }, 25000);
    setInterval(() => { if (S.source === 'backup' || !S.ok || !S.fresh()) load(); }, 60000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - S.at > 60000) load(); });
  };
  return S;
};
