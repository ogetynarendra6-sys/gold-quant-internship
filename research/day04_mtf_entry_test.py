"""Analyse on 1H + 15m, enter on 5m.
Setup: price vs 200 line on 1H and 15m agree, and 1H SMA20 crosses SMA50 in that direction.
Entry options (within 2 hours after the 1H setup candle closes):
  A  enter right at the 1H close (no 5m timing)
  B  5m pullback: a 5m candle touches 5m EMA20, then the next close is back on the trend side
  C  5m SMA15 crosses EMA25 in trend direction (Naren's 15/25 as the 5m trigger)
Stop/target sized on the BIG chart: stop = 1 x ATR(14) of 1H (or 15m), target = 2 x stop.
Checked on 5m highs/lows, max hold 24 h, stop and target in same 5m bar = loss, spread $0.30.
"""
import sys, numpy as np, pandas as pd
src = open('research/day04_cross_entry_sweep.py').read().split('blocks = {')[0]
argv = sys.argv; sys.argv = argv[:3]; exec(src)
def atr(b):
    pc = b.c.shift(); tr = pd.concat([b.h - b.l, (b.h - pc).abs(), (b.l - pc).abs()], axis=1).max(axis=1)
    return tr.rolling(14).mean()
def trade(m, i, side, stop, tgt, hold=288):
    e = m.c.values[i]; H = m.h.values[i+1:i+1+hold]; L = m.l.values[i+1:i+1+hold]
    for hh, ll in zip(H, L):
        s = (ll <= e - stop) if side == 1 else (hh >= e + stop)
        t = (hh >= e + tgt) if side == 1 else (ll <= e - tgt)
        if s: return -stop - SPREAD
        if t: return tgt - SPREAD
    end = m.c.values[min(i + hold, len(m) - 1)]
    return side * (end - e) - SPREAD
rows = []
for name, path in [('2024', argv[1]), ('2025-26', argv[2])]:
    m5 = load(path)
    m = bars(m5, '5min'); h1 = bars(m5, '1h'); m15 = bars(m5, '15min')
    for kind in ['SMA', 'EMA']:
        f1 = np.sign(h1.c - ma(h1.c, 200, kind)); f15 = np.sign(m15.c - ma(m15.c, 200, kind))
        f15h = pd.merge_asof(h1[[]], f15.rename('x').to_frame(), left_index=True, right_index=True)['x']
        d = np.sign(ma(h1.c, 20, 'SMA') - ma(h1.c, 50, 'SMA'))
        setup = (d != d.shift()) & (d == f1) & (d == f15h) & h1.c.rolling(200).count().eq(200)
        a1, a15 = atr(h1), atr(m15)
        e20 = ma(m.c, 20, 'EMA'); x = np.sign(ma(m.c, 15, 'SMA') - ma(m.c, 25, 'EMA'))
        busy = pd.Timestamp.min
        res = {k: [] for k in ['A', 'B', 'C']}
        for t in h1.index[setup.values]:
            if t <= busy: continue
            side = int(d[t]); i0 = m.index.searchsorted(t)        # 5m bar closing at the 1H close
            if i0 >= len(m) - 300: break
            s15 = a15.asof(t)
            for opt in ['A', 'B', 'C']:
                i = None
                if opt == 'A': i = i0
                for j in range(i0 + 1, i0 + 25):
                    if i is not None: break
                    if opt == 'B':
                        touch = m.l.values[j-1] <= e20.values[j-1] if side == 1 else m.h.values[j-1] >= e20.values[j-1]
                        back = m.c.values[j] > e20.values[j] if side == 1 else m.c.values[j] < e20.values[j]
                        if touch and back: i = j
                    if opt == 'C' and x.values[j] == side and x.values[j-1] != side: i = j
                if i is None: continue
                for sz, stop in [('1H ATR', a1[t]), ('15m ATR', s15)]:
                    res[opt].append((sz, trade(m, i, side, stop, 2 * stop)))
            busy = t + pd.Timedelta(hours=6)
        for opt, lst in res.items():
            for sz in ['1H ATR', '15m ATR']:
                p = np.array([v for s, v in lst if s == sz])
                rows.append(dict(filter=f'{kind}200', entry=opt, stop=sz, block=name, n=len(p),
                                 win=round((p > 0).mean()*100), avg=round(p.mean(), 2)))
df = pd.DataFrame(rows)
print(df.pivot_table(index=['filter', 'stop', 'entry'], columns='block', values=['avg', 'win', 'n']).to_string())
