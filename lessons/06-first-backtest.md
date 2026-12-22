# Day 5: First full backtest of System v1

## What a backtest is
A backtest replays history candle by candle and asks: if I had followed my rules exactly, with real costs,
what would have happened? It is a **simulation, not a promise**. Its job is to kill bad ideas cheaply.

## The rules tested (System v1)
| Part | Rule |
|---|---|
| Filter | 1H and 15m close both above EMA 200: buys only. Both below: sells only |
| Setup | 1H SMA 20 crosses SMA 50 in the filter direction |
| Entry | Within 2 hours, a 5m SMA 15 / EMA 25 cross in the same direction. No cross: skip |
| Stop / target | Stop = 1 x 1H ATR(14), target = 2 x stop, max hold 24 h |
| Money | $2,000 account, 1% risk ($20). Lot = risk / (stop x 100), rounded down, minimum 0.01 |
| Costs | $0.30 per oz spread on every trade. Stop and target in the same 5m candle counts as a loss |

Data: MT5 5-minute XAUUSD, Jan 2024 to Dec 2024 and Jul 2025 to Dec 2026 (Jan to Jul 2025 is missing).
Script: `research/day05_backtest_v1.py`. Every trade: `research/day05_backtest_v1_trades.csv`.

## One real trade, step by step
![One System v1 trade](../assets/day05-one-trade.png)

Sell setup on Sun Jan 7 2024 (Mountain time). Stop distance $7.14 (1H ATR), risk $20 allows 2 oz (0.02 lot, $14.28 risk).
Target hit about 6 hours later: +$14.27 per oz, +$27.94 after spread. Note the 5m lines crossed back once after entry: real charts are messy, the rules decide, not feelings.

## Results
| Period | Trades | Win % | Avg R | Profit factor | Net $ | Max drawdown $ | Worst losing streak |
|---|---|---|---|---|---|---|---|
| Jan 2024 to Dec 2024 | 24 | 50.0 | 0.34 | 1.50 | +116 | -86 | 4 |
| Jul 2025 to Dec 2026 | 43 | 46.5 | 0.33 | 1.46 | +232 | -127 | 6 |
| All | 67 | 47.8 | 0.33 | 1.47 | +348 | -127 | 6 |

![System v1 equity curve](../assets/day05-backtest-v1.png)

## How to read each number
- **Avg R**: average result in units of risk. +0.33R means each trade made one third of what it risked, on average.
  With $20 risk that is about $6.60 per trade.
- **Profit factor**: total won / total lost. Above 1 makes money; 1.47 is decent, not spectacular.
- **Max drawdown**: the deepest fall from a high point. Here -$127, about 6% of the account.
- **Losing streak**: 6 losses in a row happened. Expect it again, so size so that it does not hurt you.
- **Both periods look alike** (0.34R and 0.33R). Consistency matters more than a big total.

## The honest warnings
1. **This is in-sample.** We chose the moving average numbers by testing them on this same data.
   Good results on the data used to pick the rules are expected, even for a weak idea.
2. **The true test is data the rules have never seen**: the missing Jan to Jul 2025 file, and
   forward testing on the demo account.
3. **Few trades.** 67 trades is a small sample; one bad month can change the picture.
4. **Minimum lot**: when the stop is wider than $20, 0.01 lot already risks more than 1%.
   About 10% of trades risked over $25.
5. Spread and slippage on a live account can be worse than $0.30 around news.

## Next steps
- Export Jan to Jul 2025 M5 from MT5 and run the same script once, without changing any rule (out-of-sample test).
- Forward test on demo: take every v1 signal for 20 trades and journal each one.

## Update: the out-of-sample test (same night)
An 8-year M5 export (Dec 2018 to Dec 2026) let us run v1 **unchanged** on data the rules never saw.
Script: `research/day05_out_of_sample.py`.

| Data | Trades | Win % | Avg R | Profit factor |
|---|---|---|---|---|
| SEEN (rules picked here: 2024, Jul 2025 to Dec 2026) | 67 | 47.8 | +0.33 | 1.56 |
| **UNSEEN (2019 to 2023, Jan to Jul 2025)** | **124** | **40.3** | **+0.11** | **1.11** |
| All 8 years | 191 | 42.9 | +0.19 | 1.27 |

By year (avg R): 2019 +0.07, 2020 -0.07, 2021 +0.05, 2022 +0.32, 2023 +0.37, 2024 +0.34, 2025 +0.01, 2026 +0.33.
Jan to Jul 2025 alone: 12 trades, -0.28R.

![System v1 over 8 years](../assets/day05-out-of-sample.png)

**What it means.** The edge shrank by two thirds on unseen data, exactly the in-sample warning above.
+0.11R over 124 trades is not statistically different from zero (t about 0.8). The system was flat
from 2019 to 2021 and only worked in 2022 to 2024 and 2026. v1 is **not proven**. This is a normal,
useful result: we learned it cheaply, without real money.

## Walk-forward check, and a correction
`research/day05_walk_forward.py` picked settings on 2019-2023 only (120 configs) and tested them on 2024-2026.
Only 18 of 120 were positive on 2019-2023. The best one there (SMA200 + H1 EMA 10/20 + M5 SMA 20/50) scored
+0.23R on 2019-2023 and -0.01R on 2024-2026: the overfitting trap in action.

**Correction.** v1 also scored well on 2024-2026 (+0.24R), but that is **not** independent proof: v1's MA lengths
were first chosen on 2024 and Jul 2025 to Dec 2026 data, which is most of that window. The clean evidence for v1
is still the unseen result above: **+0.11R over 124 trades, not significant.**
The same contamination applies to the Gold Hours time findings (built on Jul 2025 to Dec 2026 data), so a time
filter must be tested on **2019 to 2023**, which neither v1 nor Gold Hours has seen.

## Pre-registered time-filter test (2019 to 2023)
Rule written and committed before running (`research/day05_time_filter_test.py`, commit f8b084b):
v1 entries between 6 and 10 AM Mountain time vs all other hours.

| Window | Trades | Avg R | Win % |
|---|---|---|---|
| 6 to 10 AM MT | 18 | +0.25 | 44 |
| Other hours | 94 | +0.13 | 41 |

It passes the written rule, but 18 trades in 5 years is far too few: the difference is well inside luck
(standard error about 0.34R for 18 trades). Hour-by-hour results jump around randomly.
**Verdict: not adopted.** Lesson learned: a pre-registered test should also fix a minimum number of trades.
