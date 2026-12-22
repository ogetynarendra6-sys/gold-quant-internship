"""PRE-REGISTERED TEST (written before running, 2026-12-22 12:20 AM MT):
Hypothesis (from Gold Hours research, built on Jul 2025 to Dec 2026 data): System v1 works better when the
M5 entry happens between 6:00 and 10:00 AM Mountain time (US data + New York open, the most active hours).
Test data: 2019-01-01 to 2023-12-31 only (never seen by v1 or by Gold Hours). Run once, no changes.
Pass rule: in-window trades avg R > out-of-window avg R AND in-window avg R > 0.
Note: filtering only removes trades; it does not add new ones (v1's one-trade-at-a-time order is kept).
"""
import sys, pandas as pd
sys.path.insert(0, 'research')
from day05_backtest_v1 import load, run
t = run(load(sys.argv[1]))
t['entry_time'] = pd.to_datetime(t.entry_time)
t = t[(t.entry_time >= '2019-01-01') & (t.entry_time < '2024-01-01')].copy()
mt = (t.entry_time - pd.Timedelta('5min')).dt.tz_localize('Europe/Athens', ambiguous='NaT', nonexistent='shift_forward').dt.tz_convert('America/Denver')
t['mt_hour'] = mt.dt.hour
t['window'] = t.mt_hour.between(6, 9).map({True: '6-10 AM MT', False: 'other hours'})
g = t.groupby('window').R.agg(['count', 'mean', lambda r: (r > 0).mean() * 100]).round(3)
g.columns = ['trades', 'avg_R', 'win_pct']; print(g)
print('\nby MT hour:'); print(t.groupby('mt_hour').R.agg(['count', 'mean']).round(2).T.to_string())
t.to_csv('research/day05_time_filter_trades.csv', index=False)
