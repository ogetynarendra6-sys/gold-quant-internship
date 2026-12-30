// The chart: candles from Lightweight Charts plus one drawing layer for zones, profile, order heatmap and the predicted path.
window.GoldChart = function (box, tzOf, solid) { // solid: filled candles and stronger marks, for the home page
  const L = window.LightweightCharts, UP = '#15803d', DN = '#c81e1e', INK = '#0b1b33';
  const T = solid ? { up: '#1f9d69', dn: '#e0454a', upFill: '#1f9d69', vline: '#53617a' } : { up: UP, dn: DN, upFill: '#fff', vline: '#a9b4c2' };
  const fmt = (o) => (t) => new Date((t - off) * 1000).toLocaleString('en-US', { timeZone: tzOf(), ...o });
  // The chart library thinks in UTC, so candles are shifted by today's offset to put day breaks at local midnight.
  let off = 0; const setOff = () => { const d = new Date(); d.setSeconds(0, 0); off = Math.round((Date.parse(d.toLocaleString('en-US', { timeZone: tzOf() }) + ' UTC') - d) / 1000); }; setOff();
  const hm = fmt({ hour: 'numeric', minute: '2-digit' }), md = fmt({ month: 'short', day: 'numeric' }), full = fmt({ weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const chart = L.createChart(box, {
    autoSize: true, layout: { background: { color: '#ffffff' }, textColor: '#5a6779', fontFamily: '"Schibsted Grotesk", system-ui, sans-serif', fontSize: 12, panes: { separatorColor: '#e3e8ee' } },
    grid: { vertLines: { color: '#f1f4f8' }, horzLines: { color: '#f1f4f8' } }, crosshair: { mode: 0 },
    rightPriceScale: { borderColor: '#e3e8ee', scaleMargins: { top: 0.08, bottom: 0.08 } },
    timeScale: { borderColor: '#e3e8ee', timeVisible: true, secondsVisible: false, tickMarkFormatter: (t, type) => (type < 3 ? md(t) : hm(t)) },
    localization: { timeFormatter: full, priceFormatter: (p) => p.toFixed(1) },
    handleScroll: { vertTouchDrag: false },
  });
  const pale = { true: { color: '#c3e8d6', borderColor: '#4fb387', wickColor: '#4fb387' }, false: { color: '#f8cfd0', borderColor: '#e67f83', wickColor: '#e67f83' } }; // g: a candle that is imagined, not real
  const candles = chart.addSeries(L.CandlestickSeries, { upColor: T.upFill, borderUpColor: T.up, wickUpColor: T.up, downColor: T.dn, borderDownColor: T.dn, wickDownColor: T.dn, priceLineColor: INK, autoscaleInfoProvider: (orig) => { const r = orig(); if (r && r.priceRange && fit) { r.priceRange.minValue = Math.min(r.priceRange.minValue, fit[0]); r.priceRange.maxValue = Math.max(r.priceRange.maxValue, fit[1]); } return r; } });
  let shapes = [], back = [], fit = null, times = [], sec = 900, extra = [], redraw = () => {};

  const X = (t) => { // any time to a pixel: snaps to its candle, clamps to the left edge
    if (t == null || !times.length) return null; const k = Math.floor(t / sec) * sec; let i = lower(times, k); if (i >= times.length) i = times.length - 1;
    return chart.timeScale().logicalToCoordinate(i);
  };
  function lower(a, v) { let l = 0, h = a.length; while (l < h) { const m = (l + h) >> 1; if (a[m] < v) l = m + 1; else h = m; } return l; }
  const Y = (p) => candles.priceToCoordinate(p);
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

  function draw(target, layer) {
    target.useMediaCoordinateSpace(({ context: g, mediaSize: { width: W, height: H } }) => {
      g.font = '600 12px "Schibsted Grotesk", system-ui, sans-serif'; g.textBaseline = 'middle'; const used = [[0, H - 14, 52], [0, H - 32, 52]]; // the chart maker's logo sits in the bottom left corner
      const label = (text, x, y, color, align = 'left') => {
        const w = g.measureText(text).width + 10; if (align === 'right') x -= w; x = Math.max(2, Math.min(W - w - 2, x)); y = Math.max(9, Math.min(H - 9, y));
        const hit = () => used.some((u) => x < u[0] + u[2] && x + w > u[0] && Math.abs(y - u[1]) < 17), y0 = y; if (hit()) { y = y0 + 18; if (hit()) { y = y0 - 17; if (hit()) return; } } // a label far from its line would mislead, so it is left out
        used.push([x, y, w]); g.fillStyle = 'rgba(255,255,255,.93)'; g.fillRect(x, y - 8, w, 16); g.fillStyle = color; g.fillText(text, x + 5, y + 0.5);
      };
      const pills = [], label1 = (text, x, y, align, bg) => { if (y > -4 && y < H + 4) pill(text, x, y, bg || INK, align); };
      const pill = (text, x, y, bg, align) => pills.push({ text, x, y, bg, align, at: y }); 
      if (layer) for (const s of shapes) if (s.k === 'zone' && s.text) label1(s.text, s.right ? W - 4 : 4, (Y(s.hi) + Y(s.lo)) / 2, s.right ? 'right' : 'left', s.color);
      for (const s of layer ? shapes : back.concat(shapes)) {
        if ((s.back ? 0 : 1) !== layer) continue;
        if (s.k === 'zone') { const a = Y(s.hi), b = Y(s.lo); if (a == null) continue; const x = Math.max(0, X(s.t) || 0); g.fillStyle = rgba(s.color, solid ? 0.2 : 0.13); const w = (s.t1 ? Math.min(W, X(s.t1) ?? W) : W) - x, h = Math.max(s.line ? 8 : 3, b - a), y = a - (h - (b - a)) / 2; g.fillRect(x, y, w, h); if (s.line) { g.strokeStyle = s.color; g.lineWidth = 1.5; g.strokeRect(x, y, w + 4, h); } }
        else if (s.k === 'line') { const y = Y(s.p); if (y == null) continue; const x = s.t == null ? 0 : Math.max(0, X(s.t) || 0); g.strokeStyle = s.color; g.lineWidth = s.w || 1.5; g.setLineDash(s.dash || []); g.beginPath(); g.moveTo(x, y); g.lineTo(W, y); g.stroke(); g.setLineDash([]); if (s.text) label1(s.text, s.right ? W - 4 : 4, y, s.right ? 'right' : 'left', s.color); }
        else if (s.k === 'seg') { const x0 = X(s.t0), x1 = X(s.t1), y0 = Y(s.p0), y1 = Y(s.p1); if (x0 == null || y0 == null || y1 == null) continue; g.strokeStyle = s.color; g.lineWidth = s.w || 1.5; g.setLineDash(s.dash || []); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.setLineDash([]); }
        else if (s.k === 'vline') { const x = X(s.t); if (x == null || x < 0 || x > W) continue; g.strokeStyle = T.vline; g.lineWidth = solid ? 1.5 : 1; g.setLineDash([3, 4]); g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); g.setLineDash([]); label(s.text, x + 3, solid ? (x < 58 ? H - 50 : H - 12) : 12, solid ? INK : '#5a6779'); }
        else if (s.k === 'mark') { const x = X(s.t), y = Y(s.p); if (x == null || y == null || (s.clip && (x < 0 || x > W))) continue; const d = s.up ? 1 : -1, y0 = y + d * (s.plain ? -5 : 7); g.fillStyle = s.color; g.beginPath(); g.moveTo(x, y0); if (s.plain); else if (s.big) { const z = s.big; g.lineTo(x - 8 * z, y0 + d * 10 * z); g.lineTo(x - 3 * z, y0 + d * 10 * z); g.lineTo(x - 3 * z, y0 + d * 20 * z); g.lineTo(x + 3 * z, y0 + d * 20 * z); g.lineTo(x + 3 * z, y0 + d * 10 * z); g.lineTo(x + 8 * z, y0 + d * 10 * z); } else { g.lineTo(x - 5, y0 + d * 8); g.lineTo(x + 5, y0 + d * 8); } g.fill(); if (s.text) label(s.text, x - g.measureText(s.text).width / 2 - 5, y0 + d * 18, solid ? s.color : INK); }
        else if (s.k === 'bars') { const top = Math.max(...s.rows.map((r) => r.v)) || 1, x = s.left ? 0 : Math.max(0, X(s.t) || 0), w = s.width * W; for (const r of s.rows) { const a = Y(r.p + s.step / 2), b = Y(r.p - s.step / 2); if (a == null || b == null) continue; g.fillStyle = r.color; g.fillRect(x, a, Math.max(1, r.v / top * w), Math.max(1, b - a - 1)); } }
        else if (s.k === 'heat') { const x = X(s.t) || 0; for (const r of s.rows) { const a = Y(r.p + s.step / 2), b = Y(r.p - s.step / 2); if (a == null || b == null) continue; g.fillStyle = rgba(r.color, 0.06 + 0.8 * r.v); g.fillRect(x, a, W - x, Math.max(2, b - a - 1)); } }
        else if (s.k === 'heatmap') { // cols: [{ t, rows: [middle price, height, 0 to 1] }], the last one runs on to the right edge
          const w = chart.timeScale().options().barSpacing; s.cols.forEach((c, n) => { if (!times.length || c.t < times[0]) return; const last = s.live && n === s.cols.length - 1, x = Math.max(0, X(c.t) - w / 2), r = last ? W : X(c.t) + w / 2; if (r <= 0 || x >= W) return; for (const [p, h, v] of c.rows) { const a = Y(p + h / 2), b = Y(p - h / 2); if (a == null || b == null || b < 0 || a > H) continue; g.fillStyle = `hsla(${46 - 30 * v},96%,${64 - 22 * v}%,${0.02 + 0.76 * v})`; g.fillRect(x, a, r - x + 0.3, Math.max(1, b - a + 0.3)); } });
        }
        else if (s.k === 'day') { // one day's volume profile from its first candle on, its three lines, and a dotted line where the day starts
          let x0 = X(s.t); const x1 = X(s.t1); if (x0 == null || x1 == null || x1 <= 0 || x0 >= W) continue; const long = x0 < 0 && x1 > W * 0.6, full = long ? W * 0.55 : (x1 - x0) * 0.85; if (long) x0 = 0; // a day that fills the view keeps its bars at the left edge
          const top = Math.max(...s.rows.map((r) => r.v)) || 1; g.fillStyle = rgba(s.color, 0.42); for (const r of s.rows) { const a = Y(r.p + s.step / 2), b = Y(r.p - s.step / 2); if (a != null && b != null && b > 0 && a < H) g.fillRect(x0, a, r.v / top * full, Math.max(1, b - a + 0.2)); }
          if (!long) { g.strokeStyle = T.vline; g.lineWidth = 1; g.setLineDash([2, 3]); g.beginPath(); g.moveTo(x0, 0); g.lineTo(x0, H); g.stroke(); g.setLineDash([]); }
          const end = s.keep ? W : Math.min(W, x1); for (const [p, name, w] of [[s.high, 'VAH', 1.5], [s.top, 'POC', 3], [s.low, 'VAL', 1.5]]) {
            const y = Y(p); if (y == null || y < -10 || y > H + 10) continue; g.strokeStyle = '#5b6675'; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y); g.lineTo(Math.min(W, x1), y); g.stroke();
            if (s.keep && x1 < W) { g.setLineDash([6, 4]); g.beginPath(); g.moveTo(Math.max(0, x1), y); g.lineTo(W, y); g.stroke(); g.setLineDash([]); }
            if (s.names) { const text = s.names + name, tw = g.measureText(text).width, tx = s.keep ? W - tw - 6 : end - tw - 4; if (tx > 0) { g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(tx - 3, y - 17, tw + 6, 15); g.fillStyle = '#3b4555'; g.fillText(text, tx, y - 9); } }
          }
        }
        else if (s.k === 'cone') { const pts = (q, f) => s.t.map((t, i) => [X(t), Y(s.p0 + f * s.a * q * Math.sqrt(i / (s.t.length - 1)))]); for (const [q, al] of [[s.p80, 0.1], [s.p50, 0.14]]) { const u = pts(q, 1), d = pts(q, -1).reverse(); g.fillStyle = `rgba(224,150,0,${al})`; g.beginPath(); [...u, ...d].forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.fill(); } }
        else if (s.k === 'arrow') { const P = s.pts.map((p) => [X(p[0]), Y(p[1])]); if (P.some((p) => p[0] == null || p[1] == null)) continue; g.strokeStyle = g.fillStyle = s.color; g.lineWidth = s.w; g.lineJoin = 'round'; g.setLineDash(s.dash || []); g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke(); g.setLineDash([]); const [x1, y1] = P[P.length - 1], [x0, y0] = P[P.length - 2], an = Math.atan2(y1 - y0, x1 - x0), z = 8 + s.w * 2.2; g.beginPath(); g.moveTo(x1 + Math.cos(an) * z * 0.6, y1 + Math.sin(an) * z * 0.6); g.lineTo(x1 + Math.cos(an + 2.5) * z, y1 + Math.sin(an + 2.5) * z); g.lineTo(x1 + Math.cos(an - 2.5) * z, y1 + Math.sin(an - 2.5) * z); g.fill(); if (s.text) label(s.text, x1 + 4, y1 + (y1 > y0 ? 16 : -16), INK, 'right'); }
      }
      // names stay in price order: sorted, then pushed apart
      pills.sort((a, b) => a.y - b.y); for (let n = 0; n < 30; n++) for (let i = 1; i < pills.length; i++) { const a = pills[i - 1], b = pills[i], d = 25 - (b.y - a.y); if (d > 0) { a.y -= d / 2; b.y += d / 2; } }
      const sh = pills.length ? Math.max(0, 14 - pills[0].y) : 0; for (const p of pills) { const w = g.measureText(p.text).width + 16, x = p.align === 'right' ? W - w - 4 : p.x, y = p.y + sh; g.strokeStyle = p.bg; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x + w, y); g.lineTo(x + w + 14, p.at); g.stroke(); g.fillStyle = p.bg; g.beginPath(); g.roundRect(x, y - 11, w, 22, 6); g.fill(); g.fillStyle = '#fff'; g.fillText(p.text, x + 8, y + 0.5); }
      if (layer) for (const s of shapes) if (s.k === 'cone' && s.text) label(s.text, X(s.t[s.t.length - 1]) - 4, Y(s.p0 + s.a * s.p80) - 9, '#7a5200', 'right');
    });
  }
  const view = (layer, z) => ({ zOrder: () => z, renderer: () => ({ draw: (t) => draw(t, layer) }) });
  const views = [view(0, 'bottom'), view(1, 'top')];
  candles.attachPrimitive({ attached: (p) => { redraw = p.requestUpdate; }, updateAllViews() {}, paneViews: () => views });

  let onHover = () => {}; chart.subscribeCrosshairMove((p) => onHover(p.seriesData && p.seriesData.get(candles)));
  return {
    // bars: candles to show, a bar with only t is a gap. future: empty times to the right for the predicted path.
    data(bars, future, s) { sec = s; times = bars.map((b) => b.t).concat(future); candles.setData(bars.map((b) => (b.c == null ? { time: b.t + off } : { time: b.t + off, open: b.o, high: b.h, low: b.l, close: b.c, ...(b.g ? pale[b.c >= b.o] : {}) })).concat(future.map((t) => ({ time: t + off })))); },
    tick(b) { if (times.includes(b.t)) candles.update({ time: b.t + off, open: b.o, high: b.h, low: b.l, close: b.c }, true); },
    shapes(list, range) { shapes = list; fit = range; redraw(); },
    under(list) { back = list; redraw(); }, // drawn first, below everything else
    lines(list) { // moving averages and the delta pane
      extra.forEach((s) => chart.removeSeries(s)); extra = [];
      for (const l of list) {
        const s = chart.addSeries(l.bars ? L.HistogramSeries : L.LineSeries, { color: l.color, lineWidth: l.w || 2, title: l.name, priceLineVisible: false, lastValueVisible: !l.bars, crosshairMarkerVisible: false, ...(l.bars ? { priceFormat: { type: 'volume' } } : { autoscaleInfoProvider: () => null }) }, l.pane || 0);
        s.setData(l.data.map((x) => ({ ...x, time: x.time + off }))); extra.push(s);
      }
      const p = chart.panes(); if (p[1]) { p[0].setStretchFactor(3); p[1].setStretchFactor(1); }
    },
    zoom(count) { const n = times.length; chart.timeScale().setVisibleLogicalRange({ from: n - count, to: n + 0.5 }); },
    chart, candles, hover(f) { onHover = f; }, retime() { setOff(); chart.applyOptions({ localization: { timeFormatter: full } }); }, UP, DN, INK,
  };
};
