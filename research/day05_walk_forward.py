"""Day 5 follow-up: choose MA types/lengths the RIGHT way.
TRAIN = 2019-01-01 to 2023-12-31 (pick the best settings here only).
TEST  = 2024-01-01 to 2026-12-17 (run the chosen settings once, no changes).
Same trade rules as System v1 (H1+M15 200-line filter, H1 cross setup, M5 entry within 2 h,
stop 1 x H1 ATR, target 2x, $0.30 spread). Score = avg R per trade.
"""
import sys, itertools, numpy as np, pandas as pd
sys.path.insert(0, 'research')
from day05_backtest_v1 import load, bars, atr, SPREAD, HOLD
def ma(s, n, k):
    return s.rolling(n).mean() if k == 'SMA' else s.ewm(span=n, adjust=False).mean() if k == 'EMA' else s.ewm(alpha=1/n, adjust=False).mean()
m5 = load(sys.argv[1]); m, h1, m15 = bars(m5, '5min'), bars(m5, '1h'), bars(m5, '15min')
C, H, L, T = m.c.values, m.h.values, m.l.values, m.index; a1 = atr(h1)
def trades(filt, hk, hf, hs, entry):
    fk = filt[:3]
    f1 = np.sign(h1.c - ma(h1.c, 200, fk)); f15 = np.sign(m15.c - ma(m15.c, 200, fk))
    f15 = pd.merge_asof(h1[[]], f15.rename('x').to_frame(), left_index=True, right_index=True)['x']
    cr = np.sign(ma(h1.c, hf, hk) - ma(h1.c, hs, hk))
    setup = (cr != cr.shift()) & (cr == f1) & (cr == f15) & (h1.c.rolling(200).count() == 200)
    x5 = None if entry is None else np.sign(ma(m.c, entry[1], entry[0]) - ma(m.c, entry[3], entry[2])).values
    out, free = [], pd.Timestamp.min
    for t in h1.index[setup.values]:
        if t < free: continue
        side = int(cr[t]); i0 = T.searchsorted(t)
        if x5 is None: j = i0
        else: j = next((k for k in range(i0 + 1, min(i0 + 25, len(m))) if x5[k] == side and x5[k-1] != side), None)
        if j is None or j + HOLD >= len(m): continue
        e, st = C[j], a1[t]; res, kx = None, j + HOLD
        for k in range(j + 1, j + HOLD + 1):
            if (L[k] <= e - st) if side == 1 else (H[k] >= e + st): res, kx = -st, k; break
            if (H[k] >= e + 2*st) if side == 1 else (L[k] <= e - 2*st): res, kx = 2*st, k; break
        if res is None: res = side * (C[kx] - e)
        out.append((T[j], (res - SPREAD) / st)); free = T[kx]
    return pd.DataFrame(out, columns=['t', 'R'])
grid = list(itertools.product(['EMA200', 'SMA200'], ['SMA', 'EMA', 'SMMA'],
            [(9, 21), (10, 20), (20, 50), (21, 55), (50, 100)],
            [None, ('SMA', 15, 'EMA', 25), ('EMA', 9, 'EMA', 21), ('SMA', 20, 'SMA', 50)]))
rows = []
for filt, hk, (hf, hs), en in grid:
    d = trades(filt, hk, hf, hs, en)
    tr, te = d[d.t < '2024-01-01'], d[d.t >= '2024-01-01']
    rows.append(dict(filter=filt, h1=f'{hk} {hf}/{hs}', m5_entry='1H close' if en is None else f'{en[0]}{en[1]}/{en[2]}{en[3]}',
                     train_n=len(tr), train_R=round(tr.R.mean(), 3), test_n=len(te), test_R=round(te.R.mean(), 3)))
r = pd.DataFrame(rows).sort_values('train_R', ascending=False)
r.to_csv('research/day05_walk_forward.csv', index=False)
pd.set_option('display.width', 200)
print('TOP 10 ON TRAIN (2019-2023):'); print(r.head(10).to_string(index=False))
print('\nSystem v1:'); print(r[(r.filter == 'EMA200') & (r.h1 == 'SMA 20/50') & (r.m5_entry == 'SMA15/EMA25')].to_string(index=False))
print('\nconfigs positive on train:', (r.train_R > 0).sum(), '/', len(r), '| corr train vs test:', round(r.train_R.corr(r.test_R), 2))
print('by H1 type, mean train/test R:'); print(r.assign(t=r.h1.str.split().str[0]).groupby('t')[['train_R', 'test_R']].mean().round(3))
