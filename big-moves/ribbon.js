// The hero picture: the last day of real gold prices as a folded band that turns into one big arrow.
window.GoldRibbon = function (cv) {
  const g = cv.getContext('2d'), still = matchMedia('(prefers-reduced-motion:reduce)').matches, N = 44;
  let W = 0, H = 0, P = null, dir = 0, born = 0, seen = true;
  const poly = (pts, fill) => { g.fillStyle = g.strokeStyle = fill; g.lineWidth = 0.7; g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1])); g.closePath(); g.fill(); g.stroke(); };
  function frame(now) {
    g.clearRect(0, 0, W, H); if (!P) return;
    const age = still ? 9 : (now - born) / 1000, grow = 1 - (1 - Math.min(1, age / 1.5)) ** 3, shot = 1 - (1 - Math.max(0, Math.min(1, (age - 1.25) / 0.7))) ** 3, sm = W < 760;
    const y0 = H * (sm ? 0.86 : 0.87), amp = H * (sm ? 0.13 : 0.17), x1 = W * (sm ? 0.56 : 0.62), dx = sm ? 26 : 54, dy = sm ? -34 : -70, th = sm ? 12 : 20, mn = Math.min(...P), span = Math.max(...P) - mn || 1;
    const k = Math.max(1, Math.floor(grow * (N - 1))), pts = Array.from({ length: k + 1 }, (_, i) => [-dx - 10 + (x1 + dx + 10) * i / (N - 1), y0 - ((P[i] - mn) / span - 0.5) * amp + (still ? 0 : Math.sin(now / 1400 + i * 0.22) * 4)]), shine = (now / 38) % (W * 1.7) - W * 0.2;
    for (let i = 0; i < k; i++) { // lit top face, then the darker front edge
      const a = pts[i], b = pts[i + 1], slope = (b[1] - a[1]) / (b[0] - a[0]), l = Math.max(0, 1 - Math.abs((a[0] + b[0]) / 2 - shine) / 150), v = Math.max(178, Math.min(255, Math.round(232 - slope * 30 + l * 30)));
      poly([a, b, [b[0] + dx, b[1] + dy], [a[0] + dx, a[1] + dy]], `rgb(${Math.min(255, v + 22)},${Math.min(255, v + 12)},${v - 28})`); poly([a, b, [b[0], b[1] + th], [a[0], a[1] + th]], '#b98200');
    }
    if (shot <= 0 || !dir) return; // no side, no arrow
    const e = pts[pts.length - 1], a = [e[0] + dx / 2 - 4, e[1] + dy / 2], L = (W * 0.93 - a[0]) * shot, floor = H - (sm ? 46 : 84) - a[1], h = (dir > 0 ? -H * (sm ? 0.34 : 0.52) : dir < 0 ? floor : 0) * shot;
    // a falling arrow starts higher, so it has room to fall
    if (dir < 0) a[1] -= H * (sm ? 0.2 : 0.36) * shot;
    const hh = dir < 0 ? h + H * (sm ? 0.2 : 0.36) * shot : h, q = Math.atan2(hh, L), n = Math.hypot(L, hh), u = [Math.cos(q), Math.sin(q)], f = sm ? 0.55 : 1, s = 24 * f, hw = 66 * f, hl = 104 * f, at = (x, y) => [a[0] + u[0] * x - u[1] * y, a[1] + u[1] * x + u[0] * y];
    if (n <= hl) return;
    const S = [at(0, -s), at(n - hl, -s), at(n - hl, -hw), at(n, 0), at(n - hl, hw), at(n - hl, s), at(0, s)], C = dir > 0 ? ['#0c8a45', '#07522a'] : dir < 0 ? ['#dd2a2a', '#861010'] : ['#0b1b33', '#000a1c'];
    for (let z = th; z >= 0; z--) { g.fillStyle = z ? C[1] : C[0]; g.beginPath(); S.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0] + z * 0.35, p[1] + z)); g.closePath(); g.fill(); }
  }
  const loop = (now) => { if (seen && !document.hidden) frame(now); if (!still) requestAnimationFrame(loop); };
  const size = () => { const q = Math.min(2, devicePixelRatio); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * q; cv.height = H * q; g.setTransform(q, 0, 0, q, 0, 0); frame(performance.now()); };
  new ResizeObserver(size).observe(cv); new IntersectionObserver((e) => { seen = e[0].isIntersecting; }).observe(cv); requestAnimationFrame(loop);
  return (bars, d) => { // bars: closed 5-minute candles. d: 1 up, -1 down, 0 sideways
    const raw = bars.slice(-264); if (raw.length < N) return;
    if (!P) born = performance.now(); else if (d !== dir) born = performance.now() - 1250; // only the arrow moves again
    P = Array.from({ length: N }, (_, i) => { const z = raw.slice(Math.floor(i * raw.length / N), Math.ceil((i + 1) * raw.length / N)); return z.reduce((s, b) => s + b.c, 0) / z.length; }); dir = d; if (still) frame(0);
  };
};
