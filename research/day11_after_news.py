"""Day 11: after US news moves gold, does the move go on, hold, or fade? Adds "after" to big-moves/live-stats.json.

Impact = the farthest close from the pre-news price in the first 30 minutes. Four hours later:
further = beyond that point, holding = 25% to 100% of it left, back = under 25% left (or turned the other way).
Only releases whose impact was at least a normal 30-minute move are counted. Same rule as big-moves/impact.js.
Usage: python research/day11_after_news.py <5m csv: time_utc,open,high,low,close,...>
"""
import json, sys
import numpy as np, pandas as pd

d = pd.read_csv(sys.argv[1], parse_dates=['time_utc']).set_index('time_utc')
c = d.close
def impact(t):
    a = c[t - pd.Timedelta('10min'):t - pd.Timedelta('5min')]; x = c[t:t + pd.Timedelta('25min')]
    if a.empty or len(x) < 5: return None
    dev = x - a.iloc[-1]; return a.iloc[-1], dev.iloc[int(np.argmax(np.abs(dev.values)))]
normal = np.median([abs(v[1]) / v[0] for t in d.index[::37] if (v := impact(t))])
T = sorted({pd.Timestamp(r[0], unit='s') for r in json.load(open('big-moves/news/stats.json'))['recent']}); R = []
for t in T:
    v = impact(t) if d.index[0] < t < d.index[-1] else None
    if not v or abs(v[1]) / v[0] < normal: continue
    z = c[t + pd.Timedelta('225min'):t + pd.Timedelta('235min')]
    if len(z): R.append((z.iloc[-1] - v[0]) / v[1])
R = np.array(R); out = dict(n=len(R), further=int((R > 1).sum()), holding=int(((R > .25) & (R <= 1)).sum()), back=int((R <= .25).sum()), normal=round(normal * 100, 3))
# What comes first in the next 4 hours: a new farthest point, or the pre-news price? Split by where price stands between the two
# (near = in the third next to the pre-news price, mid, far = in the third next to the farthest point). Each release counts once per group,
# at the first of the checks 30, 60, 120 or 180 minutes after the news that finds it there.
first = {k: [0, 0, 0] for k in ('near', 'mid', 'far')}   # new farthest, pre-news price, neither
for t in T:
    v = impact(t) if d.index[0] < t < d.index[-1] else None
    if not v or abs(v[1]) / v[0] < normal: continue
    s, seen = np.sign(v[1]), set()
    for m in (30, 60, 120, 180):
        past = d[t:t + pd.Timedelta(minutes=m - 5)]; nxt = d[t + pd.Timedelta(minutes=m):t + pd.Timedelta(minutes=m + 235)]
        if len(past) < m / 5 - 1 or len(nxt) < 40: continue
        far = past.high.max() if s > 0 else past.low.min(); f = (past.close.iloc[-1] - v[0]) / (far - v[0])
        k = 'near' if f < 1 / 3 else 'mid' if f < 2 / 3 else 'far'
        if f <= 0 or k in seen: continue
        seen.add(k); a = (nxt.high > far) if s > 0 else (nxt.low < far); b = (nxt.low <= v[0]) if s > 0 else (nxt.high >= v[0])
        ia = int(np.argmax(a.values)) if a.any() else 999; ib = int(np.argmax(b.values)) if b.any() else 999
        first[k][2 if ia == ib == 999 else 0 if ia < ib else 1] += 1
out['first'] = first
print(out, 'median left %.2f' % np.median(R))
S = json.load(open('big-moves/live-stats.json')); S['after'] = out; json.dump(S, open('big-moves/live-stats.json', 'w'), separators=(',', ':'))
