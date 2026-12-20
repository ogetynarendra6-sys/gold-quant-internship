"""Which MA crossover gives the best ENTRY on gold, inside the SMA 200 filter?
Filter: buys only if 1H close > 1H SMA200 AND 15m close > 15m SMA200 (sells: both below).
Entry: fast MA crosses slow MA on the signal chart (5m or 15m), in the filter direction.
Exit: stop 1 ATR(14), target 2 ATR, max 48 bars. Stop and target in same bar = loss.
Cost: $0.30 spread per trade. One trade at a time. Result in $ per 1 oz.
Baseline: enter on EVERY bar allowed by the filter (no crossover) - does the cross beat it?
"""
import sys, numpy as np, pandas as pd
SPREAD, H = float(sys.argv[4]) if len(sys.argv) > 4 else 0.30, 48
def load(p):
    d = pd.read_csv(p, sep='\t')
    d.index = pd.to_datetime(d['<DATE>'] + ' ' + d['<TIME>'])
    return d[['<OPEN>','<HIGH>','<LOW>','<CLOSE>']].set_axis(['o','h','l','c'], axis=1)
def bars(m5, rule):
    b = m5.resample(rule).agg({'o':'first','h':'max','l':'min','c':'last'}).dropna()
    b.index = b.index + pd.Timedelta(rule)          # stamp = close time (no look-ahead)
    return b
def ma(s, n, k):
    if k == 'SMA': return s.rolling(n).mean()
    if k == 'EMA': return s.ewm(span=n, adjust=False).mean()
    return s.ewm(alpha=1/n, adjust=False).mean()    # SMMA (smoothed / RMA)
def outcomes(b):
    c, h, l = b.c.values, b.h.values, b.l.values
    tr = np.maximum(h - l, np.maximum(abs(h - np.roll(c, 1)), abs(l - np.roll(c, 1))))
    atr = pd.Series(tr).rolling(14).mean().values
    n = len(c); res = {}
    for side in (1, -1):
        out = np.full(n, np.nan); ex = np.full(n, n - 1)
        done = np.zeros(n, bool)
        for k in range(1, H + 1):
            idx = np.arange(n - k)
            hh, ll = h[idx + k], l[idx + k]
            if side == 1: stop = ll <= c[idx] - atr[idx]; tgt = hh >= c[idx] + 2 * atr[idx]
            else:         stop = hh >= c[idx] + atr[idx]; tgt = ll <= c[idx] - 2 * atr[idx]
            new = ~done[idx] & (stop | tgt)
            out[idx[new]] = np.where(stop[new], -atr[idx[new]], 2 * atr[idx[new]])
            ex[idx[new]] = idx[new] + k; done[idx[new]] = True
            if k == H:   # time exit
                left = idx[~done[idx]]
                out[left] = side * (c[left + k] - c[left]); ex[left] = left + k
        res[side] = (out - SPREAD, ex)
    return res
def take(sig_idx, side_arr, res):
    pnl = []; busy = -1
    for i in sig_idx:
        if i <= busy: continue
        o, ex = res[side_arr[i]]
        if np.isnan(o[i]): continue
        pnl.append(o[i]); busy = ex[i]
    return np.array(pnl)
blocks = {'2024': load(sys.argv[1]), '2025-26': load(sys.argv[2])}
rows = []
fasts = [5, 8, 9, 10, 12, 13, 15, 20, 21]
slows = [20, 21, 25, 26, 30, 34, 50, 55, 100]
for name, m5 in blocks.items():
    h1, m15 = bars(m5, '1h'), bars(m5, '15min')
    f1 = np.sign(h1.c - h1.c.rolling(200).mean()); f15 = np.sign(m15.c - m15.c.rolling(200).mean())
    for tf, rule in [('5m', '5min'), ('15m', '15min'), ('1h', '1h')]:
        b = bars(m5, rule)
        flt = (pd.merge_asof(b[[]], f1.rename('a').to_frame(), left_index=True, right_index=True)['a'].values,
               pd.merge_asof(b[[]], f15.rename('b').to_frame(), left_index=True, right_index=True)['b'].values)
        allow = np.where((flt[0] == flt[1]) & ~np.isnan(flt[0]), flt[0], 0).astype(int)
        res = outcomes(b)
        base = take(np.where(allow != 0)[0], allow, res)
        rows.append(dict(block=name, tf=tf, rule='BASELINE (any bar)', trades=len(base),
                         win=round((base > 0).mean()*100, 1), avg=round(base.mean(), 2), total=round(base.sum())))
        for k in ['SMA', 'EMA', 'SMMA']:
            for f in fasts:
                for s in slows:
                    if f >= s: continue
                    d = np.sign(ma(b.c, f, k) - ma(b.c, s, k)).values
                    cross = np.r_[0, np.diff(d)] != 0
                    ok = np.where(cross & (d == allow) & (allow != 0))[0]
                    p = take(ok, allow, res)
                    if len(p) < 20: continue
                    rows.append(dict(block=name, tf=tf, rule=f'{k} {f}/{s}', trades=len(p),
                                     win=round((p > 0).mean()*100, 1), avg=round(p.mean(), 2), total=round(p.sum())))
df = pd.DataFrame(rows)
w = df.pivot_table(index=['tf', 'rule'], columns='block', values=['avg', 'win', 'trades']).dropna()
w.columns = [f'{a}_{b}' for a, b in w.columns]
w['both_pos'] = (w['avg_2024'] > 0) & (w['avg_2025-26'] > 0)
w['min_avg'] = w[['avg_2024', 'avg_2025-26']].min(axis=1)
w = w.sort_values('min_avg', ascending=False)
pd.set_option('display.width', 220)
for tf in ['5m', '15m', '1h']:
    t = w.loc[tf]
    print(f'\n== {tf}: {int(t.both_pos.sum())} of {len(t)-1} crossovers positive in both periods')
    print(t.head(15).to_string()); print(t.loc[['BASELINE (any bar)']].to_string())
w.to_csv(sys.argv[3])
