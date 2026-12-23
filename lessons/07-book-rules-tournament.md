# Day 7: I tested 128 textbook trading rules on 8 years of gold

**Question:** do the classic rules from the best-known trading books make money on gold (XAUUSD) after costs?

## What I tested
- **Books and rules:** Murphy (moving average crossovers, MACD), *Way of the Turtle* (Donchian breakout), Connors and Alvarez (RSI pullbacks with a 200 SMA filter), Bollinger (band reversion and breakout), Larry Williams (volatility breakout), Toby Crabel (NR7 and inside bar breakouts), Steve Nison (engulfing candles). 128 rules in total, many with and without a 200 SMA trend filter.
- **Timeframes:** 5 minute, 15 minute, 1 hour.
- **Exits:** stop 1, 1.5 or 2 x ATR(14); target 1, 2 or 3 times the stop; max 24 hours. One trade at a time.
- **Cost:** $0.30 spread per trade.
- **Total:** 3,420 settings. Data: XAUUSD 5 minute bars, Dec 2018 to Dec 2026.
- **Method:** pick on 2019 to 2022, then look at 2023 to 2026. Settings with fewer than 100 trades ignored.
- **Luck check (from Aronson, *Evidence-Based Technical Analysis*):** each rule was also run with the same entry times but a random buy or sell. If random entries can produce a best result as good as the real best, the real best is not proof.

![results](../assets/day07-book-rules-tournament.png)

## Results
| Timeframe | Avg R per trade, all rules (2019 to 2022) | Best setting | Profitable in both periods |
|---|---|---|---|
| 5 minute | -0.25R | -0.03R | 0 of 1,143 |
| 15 minute | -0.15R | +0.04R | 2 of 1,143 |
| 1 hour | -0.08R | +0.13R | 85 of 1,134 |

- **Best setting:** Larry Williams volatility breakout on 1H (k = 0.7), stop 2 x ATR, target 3R: +0.13R (425 trades) in 2019 to 2022, +0.10R in 2023 to 2026.
- **Luck check:** the best random-direction setting reached +0.18R. So the top real result is inside what luck alone can produce.
- **Pattern in the better settings:** 1 hour bars, wide stops, 3R targets (trend and breakout style).

## What I learned
1. On gold, short timeframes lose to the spread. A $0.30 cost is small on a $20 stop and large on a $3 stop.
2. Textbook rules alone do not show a proven edge here. The best of thousands of tests will always look good; a luck check is needed before believing it.
3. The honest next step is forward testing: trade one fixed rule set on demo and judge it on new data, not on more backtests.

Code: [research/day07_book_rules_tournament.py](../research/day07_book_rules_tournament.py), all results: [research/day07_book_rules_tournament.csv](../research/day07_book_rules_tournament.csv)
