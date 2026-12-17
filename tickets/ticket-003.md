# Ticket #003: Expectancy (closed, 3 / 3)

## A. Expectancy (spread cost $1): 3/3 correct
| # | Win rate | Win / Loss | E |
|---|---|---|---|
| 1 | 70% | $15 / $30 | 10.5 − 9 − 1 = **+$0.50** (fragile: a $1.50 cost makes it a loser) |
| 2 | 35% | $60 / $20 | 21 − 13 − 1 = **+$7.00** (best edge) |
| 3 | 50% | $25 / $20 | 12.5 − 10 − 1 = **+$1.50** |

## B. Losing streaks
Answer: yes, 5 losses in a row will happen; do not abandon the strategy, judge it on 100+ trades. Correct.
Fix: the profit comes from the 2R payoff, not from the 40% win rate itself.

Simulation (40% win rate, 200 trades, 20,000 runs):
- P(5+ consecutive losses) = 99.9%
- P(8+ consecutive losses) = 75%
- Median longest losing streak = 9 → about −$180 drawdown at $20 risk, even with a positive edge.

Takeaway: define stop-trading rules from data before going live, not from emotions.

## C. Spread from MT5 (live, 16 Dec 2026, quiet session)
XAUUSD Bid 3680.78, Ask 3680.93 → **spread $0.15** (15 points; tick size 0.01).
Cost: 0.01 lot $0.15 · 0.02 lot $0.30 · 0.04 lot $0.60. Spread widens around news.
Bot rule idea: skip trades when spread > $0.40.
