"""Day 16: will the next 4 hours move more than usual? Spot gold 1H, 2019 to 2026 (the file's clock is Chicago).

Usual = the median high-to-low distance of the same 4 hours on the last 20 days. Each year is predicted by a model fitted
only on the years before it. The last line prints the numbers used in big-moves/size.js, fitted on 2019 to 2025.
Usage: python research/day16_move_size.py   (needs pandas and scikit-learn)
"""
import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression

d = pd.read_csv('data/XAUUSD_H1_2019-2026.csv', parse_dates=['time']).set_index('time')
d.index = d.index.tz_localize('America/Chicago', ambiguous='NaT', nonexistent='NaT')
d = d[d.index.notna()]
t = d.index.tz_convert('America/New_York').tz_localize(None) + pd.Timedelta(hours=6)  # the gold day starts at 6 PM New York
d = d.assign(day=t.normalize(), hour=t.hour)
d = d[d.hour < 23]
d['k'] = d.hour // 4
g = d.groupby(['day', 'k']).agg(o=('open', 'first'), h=('high', 'max'), l=('low', 'min'), n=('close', 'size')).reset_index()
g = g[g.n >= np.where(g.k == 5, 3, 4)].copy()
g['r'] = (g.h - g.l) / g.o
g['usual'] = g.groupby('k').r.transform(lambda s: s.shift(1).rolling(20, min_periods=15).median())
g['q'] = np.log(g.r / g.usual)
g['last'], g['yesterday'] = g.q.shift(1), g.groupby('k').q.shift(1)
g['six'], g['thirty'] = g.q.shift(1).rolling(6).mean(), g.q.shift(1).rolling(30).mean()
g = g.dropna()
X, big, year = g[['last', 'yesterday', 'six', 'thirty']], (g.q > 0).astype(int), g.day.dt.year

rows = []
for y in range(2021, 2027):
    p = LogisticRegression().fit(X[year < y], big[year < y]).predict_proba(X[year == y])[:, 1]
    rows.append(pd.DataFrame({'year': y, 'p': p, 'big': big[year == y].values}))
r = pd.concat(rows)
r['right'] = (r.p > 0.5) == (r.big == 1)
r['sure'] = (r.p >= 0.6) | (r.p <= 0.4)
print('All blocks, right:', f'{r.right.mean():.1%} of {len(r)}')
print('Calls (60% sure or more), right:', f'{r[r.sure].right.mean():.1%} of {r.sure.sum()}')
print(r[r.sure].groupby('year').right.agg(['mean', 'size']).round(3))
m = LogisticRegression().fit(X[year < 2026], big[year < 2026])
print('size.js:', m.coef_.round(4).tolist(), m.intercept_.round(4).tolist())
