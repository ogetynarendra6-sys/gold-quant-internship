"""Day 9: how far does gold move? Two tables for the live page, added to big-moves/live-stats.json.

range:  high-to-low size of a gold day (6 PM to 5 PM New York). Fitted on 2019-2024, checked on days the fit never saw.
        Uses yesterday's range, the 5- and 22-day averages and the weekday, then updates every hour with the move so far.
impact: median and 8-of-10 high-to-low move in the 30 minutes after each US release, in percent of price,
        against the same clock time on days without a release.
calls:  the three-calls-a-day test from research/day09_session_calls.js
Usage: python research/day09_range_and_impact.py <5m csv> <calls.json> [<day08 part.json> ...]
"""
import json, sys
import numpy as np, pandas as pd
from scipy.optimize import linprog

def quantreg(B, t, a):
    n, k = B.shape
    r = linprog(np.r_[np.zeros(2 * k), np.full(n, a), np.full(n, 1 - a)], A_eq=np.c_[B, -B, np.eye(n), -np.eye(n)], b_eq=t, method='highs')
    return r.x[:k] - r.x[k:2 * k]

F, CALLS, PARTS = sys.argv[1], sys.argv[2], sys.argv[3:]
h = pd.read_csv('data/XAUUSD_H1_2019-2026.csv', parse_dates=['time'])          # Chicago time
g = h.time + pd.Timedelta(hours=7)                                             # 6 PM New York becomes midnight
h['day'], h['k'] = g.dt.normalize(), g.dt.hour
h = h[h.groupby('day').k.transform('size') >= 18]
h['hh'], h['ll'] = h.groupby('day').high.cummax(), h.groupby('day').low.cummin()
D = h.groupby('day').agg(o=('open', 'first'), h=('high', 'max'), l=('low', 'min'))
L = np.log((D.h - D.l) / D.o * 100)
X = pd.DataFrame({'y1': L.shift(1), 'y5': L.rolling(5).mean().shift(1), 'y22': L.rolling(22).mean().shift(1)})
for w in range(1, 5): X[f'w{w}'] = (X.index.weekday == w) * 1.0
X = X.dropna(); y = L[X.index]; tr = X.index < '2025-01-01'; te = ~tr
A = np.c_[np.ones(len(X)), X.values]
b = np.linalg.lstsq(A[tr], y[tr], rcond=None)[0]; p = pd.Series(A @ b, X.index)
q = np.percentile((y - p)[tr], [10, 90]); base_cover = float(((y >= p + q[0]) & (y <= p + q[1]))[te].mean())
r2 = float(1 - ((y - p)[te] ** 2).sum() / ((y[te] - y[te].mean()) ** 2).sum())
hours, cover = {}, []
h['used'] = np.log((h.hh - h.ll) / h.day.map(D.o) * 100)
for k, x in h.groupby('k'):                                                    # k = the hour that just finished
    if k > 20: continue
    u = x.set_index('day').used.reindex(X.index).replace(-np.inf, np.nan); m = u.notna()
    # What is left to add: log(final / used so far), from how the day so far compares with the forecast. Never below zero.
    # Three straight-line quantile fits: the low end (10%), the middle and the high end (90%).
    z = (p - u)[m]; t = (y - u)[m]; B = np.c_[np.ones(len(z)), z, np.maximum(z, 0)]; T = tr[m.values]
    f = [quantreg(B[T], t.values[T], a) for a in (.1, .5, .9)]; e = [np.maximum(B @ c, 0) for c in f]
    cover.append(((t.values >= e[0] - 1e-9) & (t.values <= e[2] + 1e-9))[~T].mean())
    hours[int(k)] = [[round(float(v), 4) for v in c] for c in f]
print('range: out-of-sample R2 %.2f, 80%% band held %.3f of %d days; by hour min %.3f mean %.3f' % (r2, base_cover, te.sum(), min(cover), np.mean(cover)), np.round(cover, 2))
big = {pd.Timestamp(r[0], unit='s').normalize() for r in json.load(open('big-moves/news/stats.json'))['recent'] if r[1] in ('FOMC', 'NFP', 'CPI')}
e = (y - p)[te]; isb = e.index.isin(list(big)); uplift = float(np.exp(e[isb].median() - e[~isb].median())); print('forecast miss on Fed/jobs/CPI days x%.2f (%d), other x%.2f' % (np.exp(e[isb].median()), isb.sum(), np.exp(e[~isb].median())))
hol = [(d.month == 12 and d.day >= 21) for d in y.index]; print('Dec 21-31 miss x%.2f (%d)' % (np.exp((y - p)[hol].median()), sum(hol)))

d = pd.read_csv(F, parse_dates=['time_utc']).set_index('time_utc')
def rng(t, m):
    x = d[t:t + pd.Timedelta(minutes=m - 5)]
    return (x.high.max() - x.low.min()) / x.open.iloc[0] * 100 if len(x) >= max(1, m // 5 - 1) else np.nan
ev = {}
for r in json.load(open('big-moves/news/stats.json'))['recent']: ev.setdefault(r[1], set()).add(pd.Timestamp(r[0], unit='s'))
busy = {t.date() for T in ev.values() for t in T}
quiet = [x for x in pd.bdate_range(d.index[0].date(), d.index[-1].date()) if x.date() not in busy]
impact = {}
for f, T in ev.items():
    T = sorted(t for t in T if d.index[0] < t < d.index[-1])
    if len(T) < 5: continue
    a = np.array([(rng(t, 5), rng(t, 30)) for t in T]); a = a[~np.isnan(a[:, 1])]
    t0 = T[-1].tz_localize('UTC').tz_convert('America/New_York')
    base = np.nanmedian([rng(pd.Timestamp(x.date()).tz_localize('America/New_York').replace(hour=t0.hour, minute=t0.minute).tz_convert('UTC').tz_localize(None), 30) for x in quiet])
    m = np.nanmedian(a, axis=0); impact[f] = dict(n=len(a), m5=round(float(m[0]), 3), m30=round(float(m[1]), 3), p80=round(float(np.percentile(a[:, 1], 80)), 3), x=round(float(m[1] / base), 1))
impact = dict(sorted(impact.items(), key=lambda v: -v[1]['m30']))
for f, v in impact.items(): print(f, v)

C = pd.DataFrame(json.load(open(CALLS))); C['up'] = np.sign(C.end - C.c)
z = C[(C.dir != 0) & C.end.notna() & (C.up != 0)]; ok = z.dir == z.up; w = 1.96 * (ok.mean() * (1 - ok.mean()) / len(z)) ** .5 * 100
calls = dict(n=len(z), ok=int(ok.sum()), hit=round(float(ok.mean() * 100), 1), lo=round(float(ok.mean() * 100 - w), 1), hi=round(float(ok.mean() * 100 + w), 1),
             buy=int((z.up > 0).sum()), sell=int((z.up < 0).sum()), start=str(pd.to_datetime(z.t.min(), unit='s').date()), end=str(pd.to_datetime(z.t.max(), unit='s').date()),
             cut=round(float(z.cut.notna().mean() * 100)))
rows = sorted((x for x in sum((json.load(open(f)) for f in PARTS), []) if x.get('setup')), key=lambda x: x['t'])
if rows:                                                                       # the five checks, only on the side of the day's call
    C = C.sort_values('t'); T = C.t.values; end, R = 0, []
    for x in rows:
        i = np.searchsorted(T, x['t'], side='right') - 1
        if x['t'] < end or i < 0 or x['t'] - T[i] > 12 * 3600: continue
        k = C.iloc[i]
        if k.dir == x['setup']['dir'] and not k.cut < x['t']: R.append(x['setup']['R']); end = x['setup']['exit'] + 300
    R = np.array(R); calls['setup'] = dict(n=len(R), win=round(float((R > 0).mean() * 100), 1), avgR=round(float(R.mean()), 3), err=round(float(1.96 * R.std() / len(R) ** .5), 3))
print(calls)
S = json.load(open('big-moves/live-stats.json'))
S['range'] = dict(b=[round(float(v), 4) for v in b], q=[round(float(v), 4) for v in q], hours=hours, big=round(uplift, 2), bigDays=int(isb.sum()), days=int(te.sum()), held=round(base_cover * 100), heldHours=round(float(np.mean(cover)) * 100))
S['impact'], S['calls'] = impact, calls
json.dump(S, open('big-moves/live-stats.json', 'w'), separators=(',', ':'))
