"""Which MA lengths work best as a trend filter on gold? (Day 4 follow-up)
Always-in test: long when fast MA > slow MA (or price > MA), short when below.
Position taken on the NEXT bar. Cost = $0.30 per position flip (spread).
Result in $ per 1 oz. Two separate data blocks: Dec 2023-Dec 2024 and Jul 2025-Dec 2026.
"""
import sys, itertools, pandas as pd, numpy as np
COST = 0.30
def load(p):
    d = pd.read_csv(p, sep='\t')
    d.index = pd.to_datetime(d['<DATE>'] + ' ' + d['<TIME>'])
    return d['<CLOSE>'].rename('c')
def ma(s, n, kind):
    return s.rolling(n).mean() if kind == 'SMA' else s.ewm(span=n, adjust=False).mean()
def run(c, sig):
    pos = sig.shift(1)                       # act on next bar
    pnl = (pos * c.diff()).fillna(0)
    flips = pos.diff().abs().fillna(0) / 2  # 1 flip = long->short
    return pnl.sum() - COST * flips.sum() * 2 / 2 * 1, int(flips.sum())
blocks = {'2024': load(sys.argv[1]), '2025-26': load(sys.argv[2])}
rows = []
for tf, rule in [('5min','5min'), ('15min','15min'), ('1h','1h'), ('D1','1D')]:
    bars = {k: v.resample(rule).last().dropna() for k, v in blocks.items()}
    cfgs = []
    for kind in ['SMA', 'EMA']:
        for n in [20, 50, 100, 200]:
            cfgs.append((kind, 'price', n))
        if tf != 'D1':
            for f, s in [(9,21),(10,50),(20,50),(21,55),(50,100),(50,200),(20,200),(48,240)]:
                cfgs.append((kind, f, s))
    for kind, f, s in cfgs:
        r = {'tf': tf, 'type': kind, 'rule': f'price>{s}' if f == 'price' else f'{f}/{s}'}
        for k, c in bars.items():
            slow = ma(c, s, kind)
            fast = c if f == 'price' else ma(c, f, kind)
            sig = np.sign(fast - slow).where(slow.notna(), 0)
            net, fl = run(c, sig)
            r[f'{k}_net$'] = round(net, 0); r[f'{k}_flips'] = fl
        r['total$'] = r['2024_net$'] + r['2025-26_net$']
        r['both_positive'] = r['2024_net$'] > 0 and r['2025-26_net$'] > 0
        rows.append(r)
out = pd.DataFrame(rows)
for k, c in blocks.items():
    print(k, 'buy&hold $', round(c.iloc[-1] - c.iloc[0]), f'({c.iloc[0]:.0f} -> {c.iloc[-1]:.0f})')
pd.set_option('display.width', 200)
for tf in ['5min', '15min', '1h', 'D1']:
    print('\n==', tf); print(out[out.tf == tf].sort_values('total$', ascending=False).to_string(index=False))
out.to_csv(sys.argv[3], index=False)
