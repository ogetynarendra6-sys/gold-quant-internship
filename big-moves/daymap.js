// Live side of the Main map: feeds the rules in sessionrule.js and puts the answer for this part of the day into plain words.
// The dollar comes from Kraken's euro price.
window.DayMap = function (tzOf, onChange) {
  const E = window.GoldEngine, R = window.DayRule, KRAKEN = 'https://api.kraken.com/0/public/OHLC?pair=EURUSD&interval=5', LATE = 0.25; // how far, in stops, an entry may be missed
  const nowS = () => Date.now() / 1000, M1 = (x) => '$' + x.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }), at = (t, o) => new Date(t * 1000).toLocaleString('en-US', { timeZone: tzOf(), hour: 'numeric', minute: '2-digit', ...o });
  let m5 = [], line = null, E5 = [], euro = null;
  const S = { dollar: () => euro };
  async function loadEuro() {
    const c = new AbortController(), to = setTimeout(() => c.abort(), 10000);
    try { const r = await (await fetch(KRAKEN, { signal: c.signal })).json(), a = Object.values(r.result || {}).find(Array.isArray); if (!a || a.length < 14) return; const z = a[a.length - 1]; if (nowS() - z[0] > 1800) { euro = null; return; } euro = -(Math.log(+z[4]) - Math.log(+a[a.length - 13][4])) * 100; onChange(); } catch (e) {} finally { clearTimeout(to); }
  }
  // closed 5m and 1h candles, after every close
  S.update = (a, h1) => { m5 = a; const L = E.ema(h1, 200); line = h1.length < 210 ? null : L[L.length - 1]; E5 = R.evenings(m5, E); };
  S.trend = () => (line == null || !m5.length ? 0 : Math.sign(m5[m5.length - 1].c - line));
  S.line = () => line;
  // London: 3 hours from 8:00 in London. No entry rule held up there, so it is only for watching
  const LON = 3 * 3600, london = (d) => E.sessions(d).london[0];
  // the first start of a window after t on a day that trades
  S.next = (k, t) => { for (let d = E.goldDay(t), i = 0; i < 14; d++, i++) { const x = k === 'london' ? london(d) : R.times(d, E)[k]; if (x > t && E.isOpen(x) && !(k === 'asia' && E.goldWeekday(x) === 1)) return x; } return null; };

  // every open from three days ago to tomorrow, for the dotted lines on the chart
  S.opens = () => { const d = E.goldDay(nowS()), L = []; for (let i = d - 4; i <= d + 1; i++) { const T = R.times(i, E); L.push({ t: T.asia, text: 'Asia' }, { t: london(i), text: 'London' }, { t: T.us, text: 'US' }); } return L.filter((x) => E.isOpen(x.t)); };

  const word = (d) => (d > 0 ? 'buy' : 'sell');
  // The answer right now. bar: the candle still forming
  S.answer = (bar) => {
    const t = nowS(), w = R.mode(t, E), c = bar.c, eve = E5.find((x) => x.day === w.day) || { box: null, drift: 0 }, a = { mode: w.k, w, eve, state: 'wait', side: 0, done: E5.filter((x) => x.day !== w.day || t >= w.asia + R.WINDOW) };
    w.london = london(w.day); w.inLondon = t >= w.london && t < w.london + LON;
    if (w.inLondon) { const L = m5.filter((b) => b.t >= w.london).concat(bar.t >= w.london ? bar : []); if (L.length) a.lon = { hi: Math.max(...L.map((b) => b.h)), lo: Math.min(...L.map((b) => b.l)) }; }
    const z = eve.trade; let just = null;
    if (z && z.open) { // the trade of this evening, also after the Asia hours end
      const d = z.side, hit = bar.t >= z.t && ((d > 0 ? bar.l <= z.stop : bar.h >= z.stop) ? 'stop' : (d > 0 ? bar.h >= z.target : bar.l <= z.target) ? 'target' : null);
      if (hit) just = hit; else {
        a.trade = z; a.side = d; a.state = t - z.t <= 900 && Math.abs(c - z.entry) <= LATE * z.risk ? 'enter' : 'running'; a.title = `${d > 0 ? 'Buy' : 'Sell'} ${a.state === 'enter' ? 'setup now' : 'already started'}`;
        a.text = a.state === 'enter' ? `Place the stop with the entry. Get out at the stop, at the target, or at ${at(z.t + R.HOLD)}, whichever comes first.` : `This ${word(d)} began at ${at(z.t)} at ${M1(z.entry)}. It is too late to enter now. If you are in it, get out at the stop, at the target, or at ${at(z.t + R.HOLD)}.`;
        return a;
      }
    }
    const nextAsia = S.next('asia', t), later = nextAsia ? `Next chance: ${at(nextAsia, { weekday: 'long' })}.` : '', over = (x) => ({ target: 'reached the target', stop: 'hit the stop', time: 'ran out of time' }[x]);
    if (w.k === 'asia') {
      const b = eve.box, want = -eve.drift;
      if (E.goldWeekday(w.asia) === 1) { a.title = 'No trade this session'; a.text = `The first Asia session of the week was weaker in the tests, so it is skipped. ${later}`; }
      else if (z) { a.title = 'Done for this session'; a.text = `This session's ${word(z.side)} ${over(just || z.hit)}. One trade a session only. ${later}`; }
      else if (eve.broke) { a.title = 'No trade this session'; a.text = `Price left the box ${eve.broke > 0 ? 'upward' : 'downward'}, the same way it was already going. That did not work in the tests. ${later}`; }
      else if (!b || !eve.drift || t < w.asia + R.BOX) { a.state = 'box'; a.title = 'Drawing the box'; a.text = `Do nothing until ${at(w.asia + R.BOX)}. The box is the high and low of these first 30 minutes.`; }
      else { a.state = 'ready'; a.side = want; a.trigger = want > 0 ? b.hi : b.lo; a.title = `Get ready to ${word(want)}`; a.text = `${want > 0 ? 'Buy' : 'Sell'} only if a 5m candle closes ${want > 0 ? 'above' : 'below'} ${M1(a.trigger)} before ${at(w.asia + R.WINDOW)}. If one closes ${want > 0 ? `below ${M1(b.lo)}` : `above ${M1(b.hi)}`} first, there is no trade this session.`; }
    } else if (w.k === 'us') {
      const u = R.usLook(m5, S.trend(), t, E); a.state = 'watch'; a.us = u; a.side = u ? u.side : 0; a.title = 'Watch, do not enter';
      a.text = a.side ? `Gold leans ${a.side > 0 ? 'up' : 'down'} in this US session. That lean was right 57 of 100 times in past tests, too weak for an entry.` : 'No lean in this US session. Gold moves fastest in these hours, so stay out.';
    } else if (w.inLondon) {
      a.state = 'watch'; a.mode = 'london'; a.title = 'London is open, only watch';
      a.text = `Do not enter before ${at(w.london + LON)}. In past tests no entry with a $6 stop and a $12 target held up in the London hours. ${later}`;
    } else {
      a.title = 'Wait, no entry now'; a.text = `${just || (z && z.end > t - 6 * 3600) ? `The Asia ${word(z.side)} ${over(just || z.hit)}. ` : ''}No entry rule has been solid enough in these hours yet. ${later}`;
    }
    return a;
  };
  S.start = () => { loadEuro(); setInterval(loadEuro, 60000); };
  return S;
};
