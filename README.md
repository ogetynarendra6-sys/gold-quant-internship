# Gold Quant Internship (XAUUSD)

A 14-week, hands-on training program to become a **Systematic / Quant Trader** for gold (XAUUSD),
run like a real trading firm internship: daily lessons, tickets (tasks), reviews and a live track record.

> Firm (role-play): **Aurum Quant Desk** · Role: **Quant Trader Intern** · Start: 16 Dec 2026

## The system we are building

```
DATA ──▶ RESEARCH ──▶ BACKTEST ──▶ RISK ──▶ EXECUTION ──▶ MONITORING
 OHLC     hypothesis    test rules   position    MT5 Expert      live vs
 prices   → rules       on history   sizing      Advisor (bot)   backtest
   ▲                                                               │
   └──────────────────────── feedback loop ◀───────────────────────┘
```

## Roadmap

| Phase | Weeks | Focus |
|---|---|---|
| 1. Foundations | 1-3 | Gold market, probability, statistics, returns, volatility, demo journal |
| 2. Quant research | 4-7 | Hypotheses, backtesting, overfitting traps, metrics, walk-forward |
| 3. Risk + execution | 8-10 | Position sizing, MT5 EA architecture, bot on demo |
| 4. Live | 11-14 | Small-risk live trading, monitoring, analyst portfolio |

## Progress log

| Day | Lesson | Ticket | Score |
|---|---|---|---|
| 1 | [Onboarding + system architecture](lessons/01-onboarding.md) | [#001 MT5 recon](tickets/ticket-001.md) | in progress |
| 1 | [Gold Market 101](lessons/02-gold-market-101.md) | [#002 Reading the market](tickets/ticket-002.md) | 4.5 / 5 |
| 2 | [Probability for traders](lessons/03-probability-for-traders.md) | [#003 Expectancy](tickets/ticket-003.md) | 3 / 3 |
| 3 | [Returns, volatility & position sizing](lessons/04-returns-volatility.md) | [#004 ATR sizing](tickets/ticket-004.md) | in progress |
| 4 | [Trends vs ranges, moving averages](lessons/05-trends-moving-averages.md) | - | done |
| 5 | [First full backtest of System v1](lessons/06-first-backtest.md) | - | done |
| 6-7 | [Hands-on Class 1-2 notebook (Colab)](handson/Gold_MA_Backtest_Class1-2.ipynb) | - | done |
| 7 | [128 textbook rules tested on 8 years of gold](lessons/07-book-rules-tournament.md) | - | done |

## Firm rules
1. No live trade without risk sign-off.
2. Every trade journaled, win or loss.
3. No strategy goes live without a backtest.
4. Risk is measured in dollars, not in stop distance.
