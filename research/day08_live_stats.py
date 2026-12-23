"""Builds big-moves/live-stats.json for the live page: weekday history and the engine's own test results.

Weekday history: every full gold day (6 PM to 5 PM New York) in data/XAUUSD_H1_2019-2026.csv (times are Denver).
Engine test:     output of research/day08_live_read_test.js, passed as arguments.
Usage: python research/day08_live_stats.py part0.json part1.json ...
"""
import json, sys
import numpy as np, pandas as pd

d = pd.read_csv('data/XAUUSD_H1_2019-2026.csv', parse_dates=['time'])
t = d.time.dt.tz_localize('America/Denver', ambiguous='NaT', nonexistent='NaT').dt.tz_convert('America/New_York')
d, t = d[t.notna()].copy(), t.dropna()
g = t.dt.tz_localize(None) + pd.Timedelta(hours=6)                 # shifts the 6 PM open to midnight
d['day'], d['k'] = g.dt.normalize(), g.dt.hour
full = d.groupby('day').k.transform('size') >= 18
d = d[full]
D = d.groupby('day').agg(o=('open', 'first'), c=('close', 'last'), h=('high', 'max'), l=('low', 'min'))
D['wd'], D['up'], D['rng'] = D.index.weekday + 1, D.c > D.o, (D.h - D.l) / D.o * 100
d = d.join(D[['c', 'wd']].rename(columns={'c': 'dayclose'}), on='day')
d['up_from'] = d.dayclose > d.open                                 # closes higher than the start of this hour?
d['part'] = np.where(d.k < 9, 'asia', np.where(d.k < 14, 'london', 'us'))
recent = D[D.index >= D.index.max() - pd.Timedelta(days=365)]
week = {}
for wd, x in D.groupby('wd'):
    h = d[d.wd == wd]
    r = h.groupby(['day', 'part']).agg(h=('high', 'max'), l=('low', 'min'), o=('open', 'first'))
    r = ((r.h - r.l) / r.o * 100).unstack().median()
    week[int(wd)] = dict(n=len(x), up=int(x.up.sum()), rng=round(float(recent[recent.wd == wd].rng.median()), 2),
                         last=[round(float(v), 2) for v in ((x.c / x.o - 1) * 100).tail(8)],
                         parts={k: round(float(v), 2) for k, v in r.items()},
                         hours={int(k): [int(v.up_from.sum()), len(v)] for k, v in h.groupby('k')})

rows = sum((json.load(open(f)) for f in sys.argv[1:]), [])
q = pd.DataFrame([r for r in rows if r['on15']])
q['day'] = pd.to_datetime(q.t, unit='s').dt.date
z = q[(q.s.abs() >= .15) & q.f4.notna()]
hit = np.sign(z.s) == np.sign(z.f4)
blk = hit.groupby(z.day).agg(['sum', 'size']).values
rng = np.random.default_rng(0)                                      # reads overlap, so resample whole days
boot = [(lambda b: b[:, 0].sum() / b[:, 1].sum())(blk[rng.integers(0, len(blk), len(blk))]) for _ in range(4000)]
layers = {}
for k in ('h1', 'm15', 'm5'):
    for w in ('pa', 'sr', 'liq', 'lev', 'vol', 'delta'):
        s = q.L.apply(lambda x: x[k][w]); m = (s.abs() > .05) & q.f4.notna()
        layers.setdefault(w, {})[k] = round(float((np.sign(s[m]) == np.sign(q.f4[m])).mean() * 100), 1)
S, end = [], 0
for r in sorted((r for r in rows if r.get('setup')), key=lambda r: r['t']):
    if r['t'] >= end: S.append(r['setup']['R']); end = r['setup']['exit'] + 300
S = np.array(S); mv = (q.f4.abs() / q.a).dropna()
test = dict(start=str(q.day.min()), end=str(q.day.max()), reads=len(z), hit=round(float(hit.mean() * 100), 1),
            lo=round(float(np.percentile(boot, 2.5) * 100), 1), hi=round(float(np.percentile(boot, 97.5) * 100), 1),
            layers=layers, move=dict(p50=round(float(mv.quantile(.5)), 2), p80=round(float(mv.quantile(.8)), 2)),
            setup=dict(n=len(S), win=round(float((S > 0).mean() * 100), 1), avgR=round(float(S.mean()), 3),
                       err=round(float(1.96 * S.std() / len(S) ** .5), 3)))
json.dump(dict(from_=str(D.index.min().date()), to=str(D.index.max().date()), week=week, test=test), open('big-moves/live-stats.json', 'w'), separators=(',', ':'))
print(json.dumps(test, indent=1)); print({k: (v['n'], v['up'], v['rng'], v['parts'], v['hours'].get(14)) for k, v in week.items()})
