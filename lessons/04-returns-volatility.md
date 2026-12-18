# Lesson 04: Returns, Volatility & Position Sizing (Day 3)

## 1. Returns
- Daily return = close / previous close - 1 (in %). Use % to compare periods; use $ for trade P/L (firm rule 4).
- Mean return = average daily return. On our Sep-Dec 2026 sample: **-0.21%/day** (gold fell $4,400 -> $3,707). A trend of one period, not a rule.

## 2. Volatility (sigma)
- Standard deviation of daily returns = how much gold normally moves. Sample: **1.64%/day (~$61)**.
- 68/95 rule: ~68% of days within 1 sigma, ~95% within 2 sigma. Our data: **69% / 94%** (6% beyond 2 sigma = fat tails, news days).
- Worked example: sigma 1.2%, price $4,000 -> 1-sigma move $48 -> at 0.10 lot (10 oz) = **$480**.

## 3. ATR (Average True Range)
- True Range = max(high-low, |high-prev close|, |low-prev close|); the gap terms catch overnight jumps.
- ATR14 = 14-period average of True Range, in $. Sample: D1 ATR **$102**, H1 ATR **~$15**.
- Volatility regimes change: October D1 ATR ~$67, Nov-Dec ~$127. A fixed stop that worked in October gets hit by noise in November.
- Rolling window trade-off: short window (10) reacts fast but is noisy; long window (30) is smooth but lags.

## 4. Position sizing
1. Fix the $ risk first: **1% of account** ($2,000 -> $20). At 1%, a normal 9-loss streak costs ~9%.
2. Stop = **1.5 x ATR** (outside normal noise).
3. **Lot = Risk $ / (Stop $ x 100)**, always rounded DOWN. If below 0.01, skip or use a lower timeframe.

| Timeframe | ATR | Stop | Loss at 0.01 lot | On $2,000 |
|---|---|---|---|---|
| D1 | $102 | $153 | $153 | 7.6% - too big |
| H1 | $15 | $22 | $22 | 1.1% - OK |
| M15 | $8 | $12 | $12 | 0.6% - spread weighs more |

Key insight: with $2,000, daily-chart swing trades are not possible at 1% risk. H1 is our working timeframe.

## Bot rules added
- Stop = 1.5 x ATR(14) on the entry timeframe.
- Lot from the formula, rounded down; skip trade if < 0.01.
- Higher volatility -> wider stop -> smaller lot, constant $ risk.

## Code
[research/day03_returns_volatility.py](../research/day03_returns_volatility.py): loads the MT5 M1 export, resamples to daily, computes returns, sigma, ATR14, rolling volatility and the chart below.

![Day 3 chart](../assets/day03-returns-volatility.png)
