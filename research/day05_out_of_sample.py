"""Day 5 follow-up: run System v1 UNCHANGED on 8 years of M5 gold (Dec 2018 to Dec 2026).
Periods the rules were chosen on ("seen"): Jan to Dec 2024 and Jul 10 2025 to Dec 2026.
Everything else is "unseen" = true out-of-sample test. Same rules, same costs as day05_backtest_v1.py.
Usage: python research/day05_out_of_sample.py <8-year M5 file>
"""
import sys, pandas as pd
sys.path.insert(0, 'research')
from day05_backtest_v1 import load, run, account, stats
t = account(run(load(sys.argv[1])))
d = pd.to_datetime(t.entry_time)
seen = ((d >= '2024-01-01') & (d < '2025-01-01')) | (d >= '2025-07-10')
t['set'] = seen.map({True: 'SEEN (used to pick rules)', False: 'UNSEEN (out-of-sample)'})
t['year'] = d.dt.year
rows = [stats(t[t.set == s].reset_index(drop=True), s) for s in t.set.unique()]
rows += [stats(g.reset_index(drop=True), str(y)) for y, g in t.groupby('year')]
rows.append(stats(t, 'ALL 8 years'))
print(pd.DataFrame(rows).drop(columns=['net_usd', 'max_drawdown_usd', 'avg_risk_usd']).to_string(index=False))
t.to_csv('research/day05_out_of_sample_trades.csv', index=False)
