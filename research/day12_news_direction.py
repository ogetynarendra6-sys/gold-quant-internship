"""Day 12: does US news tell gold's direction? Adds "dir" to big-moves/live-stats.json.

1. The number: a result better for the dollar than forecast should mean gold down, a worse one gold up.
   Right after 5 minutes and 1 hour (one year of 5-minute gold), and after 30 minutes (17 months, news/stats.json).
2. The dollar: when the dollar jumps in the first 5 minutes, is gold on the opposite side then, and still there an hour later?
   Dollar = euro against the dollar, turned around, for the high-impact releases of the year.
A kind of news gets an arrow on the page only if the number was right at least 70% of the time at 5 AND at 30 minutes, with 8 or more cases.
Usage: python research/day12_news_direction.py <gold 5m csv, UTC> <eur.json: {time: [[bar, high, low, close], ...]}>
"""
import json, sys
from collections import defaultdict
import numpy as np, pandas as pd

c = pd.read_csv(sys.argv[1], parse_dates=['time_utc']).set_index('time_utc').close
eur = {int(k): {int(b[0]): b[3] for b in v} for k, v in json.load(open(sys.argv[2])).items()}
S = json.load(open('big-moves/news/stats.json'))

def gold(t):   # 5 minutes and 1 hour after, from the close just before
    T, m = pd.Timestamp(t, unit='s'), pd.Timedelta
    try: b = c[T - m('5min')]; return c[T] - b, c[T + m('55min')] - b
    except KeyError: return None

K = defaultdict(lambda: {'m5': [0, 0], 'm30': [0, 0], 'h1': [0, 0], 'late': [0, 0]})
def add(k, key, move, want):
    if move: K[k][key][1] += 1; K[k][key][0] += int(np.sign(move) == want)
for t, fam, score, g30, _, _ in S['recent']:
    if not score: continue
    w = -np.sign(score); add(fam, 'm30', g30, w); g = gold(t)
    if g: add(fam, 'm5', g[0], w); add(fam, 'h1', g[1], w); add(fam, 'late', g[1] - g[0], w)
fams = {f: {k: v for k, v in x.items()} for f, x in K.items()}
for f, x in fams.items(): x['arrow'] = bool(all(x[k][1] >= 8 and x[k][0] / x[k][1] >= .7 for k in ('m5', 'm30')))
live = {n: {'m5': [0, 0], 'h1': [0, 0], 'late': [0, 0]} for n in ('strong', 'some', 'flat')}; last = 0
for t in sorted(eur):
    if t - last <= 1800: continue
    last = t; g, e = gold(t), eur[t]
    if not g or -1 not in e or 0 not in e: continue
    u = -(e[0] / e[-1] - 1) * 100; x = live['strong' if abs(u) >= .1 else 'some' if abs(u) >= .03 else 'flat']
    for k, m in (('m5', g[0]), ('h1', g[1]), ('late', g[1] - g[0])):
        if m and u: x[k][1] += 1; x[k][0] += int(np.sign(m) == -np.sign(u))
for f, x in sorted(fams.items(), key=lambda z: -z[1]['m30'][1]): print(f'{f:20s}', x)
A = [x for x in fams.values() if x['arrow']]; B = [x for x in fams.values() if not x['arrow']]
for n, L in (('arrow kinds', A), ('all others', B)): print(n, {k: [sum(x[k][i] for x in L) for i in (0, 1)] for k in ('m5', 'm30', 'h1', 'late')})
print('by the dollar', live)
J = json.load(open('big-moves/live-stats.json')); J['dir'] = {'fam': fams, 'usd': live}; json.dump(J, open('big-moves/live-stats.json', 'w'), separators=(',', ':'))
