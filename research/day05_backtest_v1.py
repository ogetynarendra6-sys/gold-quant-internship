"""Day 5: first full backtest of Naren's system v1 on gold (XAUUSD).

System v1
  Filter : 1H and 15m close both above EMA200 -> buys only (both below -> sells only)
  Setup  : 1H SMA20 crosses SMA50 in the filter direction
  Entry  : within 2 hours, a 5m SMA15 / EMA25 cross in the same direction (no cross -> skip)
  Stop   : 1 x ATR(14) of 1H.  Target: 2 x stop.  Max hold 24 h.
  Account: $2,000, risk 1% = $20 per trade. 1 oz = 0.01 lot, minimum 0.01 lot.
  Costs  : $0.30 per oz spread on every trade.
Stop and target hit in the same 5m candle = counted as a loss (worst case).

Usage: python research/day05_backtest_v1.py <M5 file 1> <M5 file 2> ...
"""
import sys, numpy as np, pandas as pd
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt

START, RISK, SPREAD, HOLD = 2000.0, 0.01, 0.30, 288

def load(p):
    d = pd.read_csv(p, sep='\t')
    d.index = pd.to_datetime(d['<DATE>'] + ' ' + d['<TIME>'])
    return d[['<OPEN>', '<HIGH>', '<LOW>', '<CLOSE>']].set_axis(['o', 'h', 'l', 'c'], axis=1)

def bars(m5, rule):                      # time stamp = candle CLOSE time, so no peeking ahead
    b = m5.resample(rule).agg({'o': 'first', 'h': 'max', 'l': 'min', 'c': 'last'}).dropna()
    b.index = b.index + pd.Timedelta(rule)
    return b

def atr(b, n=14):
    pc = b.c.shift()
    tr = pd.concat([b.h - b.l, (b.h - pc).abs(), (b.l - pc).abs()], axis=1).max(axis=1)
    return tr.rolling(n).mean()

def run(m5):
    m, h1, m15 = bars(m5, '5min'), bars(m5, '1h'), bars(m5, '15min')
    f1 = np.sign(h1.c - h1.c.ewm(span=200, adjust=False).mean())
    f15 = np.sign(m15.c - m15.c.ewm(span=200, adjust=False).mean())
    f15 = pd.merge_asof(h1[[]], f15.rename('x').to_frame(), left_index=True, right_index=True)['x']
    cross = np.sign(h1.c.rolling(20).mean() - h1.c.rolling(50).mean())
    setup = (cross != cross.shift()) & (cross == f1) & (cross == f15) & (h1.c.rolling(200).count() == 200)
    a1 = atr(h1)
    x5 = np.sign(m.c.rolling(15).mean() - m.c.ewm(span=25, adjust=False).mean()).values
    C, H, L, T = m.c.values, m.h.values, m.l.values, m.index
    trades, free_at = [], pd.Timestamp.min
    for t in h1.index[setup.values]:
        if t < free_at: continue                       # one trade at a time
        side = int(cross[t]); i0 = T.searchsorted(t)
        j = next((k for k in range(i0 + 1, min(i0 + 25, len(m))) if x5[k] == side and x5[k - 1] != side), None)
        if j is None or j + HOLD >= len(m): continue
        e, stop = C[j], a1[t]
        res, k_exit = None, j + HOLD
        for k in range(j + 1, j + HOLD + 1):
            hit_s = L[k] <= e - stop if side == 1 else H[k] >= e + stop
            hit_t = H[k] >= e + 2 * stop if side == 1 else L[k] <= e - 2 * stop
            if hit_s: res, k_exit = -stop, k; break
            if hit_t: res, k_exit = 2 * stop, k; break
        if res is None: res = side * (C[k_exit] - e)
        trades.append(dict(entry_time=T[j], side='BUY' if side == 1 else 'SELL', entry=round(e, 2),
                           stop_dist=round(stop, 2), exit_time=T[k_exit], move=round(res, 2),
                           R=round((res - SPREAD) / stop, 2)))
        free_at = T[k_exit]
    return pd.DataFrame(trades)

def account(tr):
    bal, rows = START, []
    for _, r in tr.iterrows():
        oz = max(1, int(bal * RISK // r.stop_dist))     # 0.01 lot = 1 oz, round down, min 1 oz
        pnl = oz * (r.move - SPREAD)
        bal += pnl
        rows.append(dict(oz=oz, lot=oz / 100, risk_usd=round(oz * r.stop_dist, 2), pnl=round(pnl, 2), balance=round(bal, 2)))
    return pd.concat([tr.reset_index(drop=True), pd.DataFrame(rows)], axis=1)

def stats(t, name):
    w, l = t.pnl[t.pnl > 0], t.pnl[t.pnl <= 0]
    eq = START + t.pnl.cumsum(); dd = (eq - eq.cummax()).min()
    streak = max((len(list(g)) for k, g in __import__('itertools').groupby(t.pnl <= 0) if k), default=0)
    return dict(period=name, trades=len(t), win_pct=round(100 * len(w) / len(t), 1),
                avg_R=round(t.R.mean(), 2), profit_factor=round(w.sum() / -l.sum(), 2),
                net_usd=round(t.pnl.sum()), max_drawdown_usd=round(dd), worst_losing_streak=streak,
                avg_risk_usd=round(t.risk_usd.mean(), 1), months=round((t.entry_time.iloc[-1] - t.entry_time.iloc[0]).days / 30.4, 1))

if __name__ == '__main__':
    parts = []
    for p in sys.argv[1:]:
        t = run(load(p)); t['period'] = f"{t.entry_time.iloc[0]:%b %Y} to {t.entry_time.iloc[-1]:%b %Y}"; parts.append(t)
    allt = account(pd.concat(parts, ignore_index=True))
    S = [stats(allt[allt.period == p], p) for p in allt.period.unique()] + [stats(allt, 'ALL')]
    print(pd.DataFrame(S).to_string(index=False))
    allt.to_csv('research/day05_backtest_v1_trades.csv', index=False)

    fig, ax = plt.subplots(2, 1, figsize=(11, 7), sharex=True, gridspec_kw={'height_ratios': [3, 1.3]})
    x = np.arange(1, len(allt) + 1)
    ax[0].plot(x, allt.balance, color='#1f6f43', lw=2)
    ax[0].axhline(START, color='grey', ls='--', lw=1); ax[0].set_ylabel('Account balance ($)')
    ax[0].set_title(r'System v1 backtest on gold: \$2,000 account, 1% risk, \$0.30 spread', fontsize=12)
    b = (allt.period != allt.period.shift()).values.nonzero()[0][1:]
    for i in b: ax[0].axvline(i + 0.5, color='#999', ls=':'); ax[0].text(i + 1, ax[0].get_ylim()[1] * 0.995, 'data gap', fontsize=8, va='top', color='#666')
    eq = allt.balance; ax[1].fill_between(x, eq - eq.cummax(), 0, color='#c0392b', alpha=.5)
    ax[1].set_ylabel('Drawdown ($)'); ax[1].set_xlabel('Trade number')
    for a in ax: a.grid(alpha=.3)
    plt.tight_layout(); plt.savefig('assets/day05-backtest-v1.png', dpi=130)
