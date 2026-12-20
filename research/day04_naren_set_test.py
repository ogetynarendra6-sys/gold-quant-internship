"""Naren's set: EMA 200 filter + SMA 15 / EMA 25 crossover entry. Same rules as day04_cross_entry_sweep.py
(filter on 1H + 15m, stop 1 ATR, target 2 ATR, max 48 bars, $0.30 spread). Compared with SMA200 filter
and with SMA 20/50 entry."""
import sys, numpy as np, pandas as pd
src = open('research/day04_cross_entry_sweep.py').read().split('blocks = {')[0]
sys.argv = sys.argv[:3]; exec(src)
blocks = {'2024': load(sys.argv[1]), '2025-26': load(sys.argv[2])}
sets = [('EMA200', ('SMA', 15), ('EMA', 25)), ('SMA200', ('SMA', 15), ('EMA', 25)),
        ('EMA200', ('EMA', 15), ('EMA', 25)), ('EMA200', ('SMA', 20), ('SMA', 50)), ('SMA200', ('SMA', 20), ('SMA', 50))]
rows = []
for name, m5 in blocks.items():
    h1, m15 = bars(m5, '1h'), bars(m5, '15min')
    for tf, rule in [('5m', '5min'), ('15m', '15min'), ('1h', '1h')]:
        b = bars(m5, rule); res = outcomes(b)
        for fl, (kf, f), (ks, s) in sets:
            k = fl[:3]
            f1 = np.sign(h1.c - ma(h1.c, 200, k)).where(h1.c.rolling(200).count() == 200)
            f15 = np.sign(m15.c - ma(m15.c, 200, k)).where(m15.c.rolling(200).count() == 200)
            a = pd.merge_asof(b[[]], f1.rename('a').to_frame(), left_index=True, right_index=True)['a'].values
            c = pd.merge_asof(b[[]], f15.rename('b').to_frame(), left_index=True, right_index=True)['b'].values
            allow = np.where((a == c) & ~np.isnan(a), a, 0).astype(int)
            d = np.sign(ma(b.c, f, kf) - ma(b.c, s, ks)).values
            ok = np.where((np.r_[0, np.diff(d)] != 0) & (d == allow) & (allow != 0))[0]
            p = take(ok, allow, res)
            rows.append(dict(set=f'{fl} filter + {kf}{f}/{ks}{s}', tf=tf, block=name, trades=len(p),
                             win=round((p > 0).mean()*100, 1), avg=round(p.mean(), 2), total=round(p.sum())))
df = pd.DataFrame(rows)
print(df.pivot_table(index=['tf', 'set'], columns='block', values=['avg', 'win', 'trades', 'total']).to_string())
