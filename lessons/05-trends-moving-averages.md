# Day 4: Trends vs ranges, moving averages

Aurum Quant Desk intern course. Script: [`research/day04_trends_mas.py`](../research/day04_trends_mas.py)

## 1. Two kinds of market

| Market state | What price does | What works |
|---|---|---|
| **Trend** | Makes higher highs and higher lows (up) or lower lows and lower highs (down) | Buy pullbacks in the trend direction, hold winners |
| **Range** | Bounces between a floor and a ceiling, no clear direction | Fade the edges (buy floor, sell ceiling), take profit fast |

The same rule makes money in one state and loses in the other. So the first job of a bot is not "buy or sell", it is **"which state are we in?"**

## 2. Moving averages (MA)

A moving average is the average of the last N closing prices, recalculated every candle.

- **SMA 20** = plain average of the last 20 closes. Each close counts equally.
- **EMA 20** = exponential average. Recent closes count more, so it turns faster.

Worked example (SMA 3): closes 100, 102, 104, then 106.
- After 104: (100 + 102 + 104) / 3 = **102**
- After 106: drop 100, add 106: (102 + 104 + 106) / 3 = **104**

The MA "moves" one candle at a time. That is all it is: a smoothed line that hides the noise.

**Fast vs slow:** EMA 20 follows price closely, EMA 50 is smoother and slower. When the fast line is above the slow line, recent prices are higher than older prices, so the market is leaning up.

**Lag:** every MA is late, because it is built from past prices. A bigger N means smoother but later.

## 3. A simple, testable trend rule

On H1 candles:

- **Uptrend** = close above EMA 20 **and** EMA 20 above EMA 50
- **Downtrend** = close below EMA 20 **and** EMA 20 below EMA 50
- **Range** = anything else (price is tangled with the lines)

A **crossover** happens when EMA 20 crosses EMA 50. A crossover that reverses again within about 10 hours is a **whipsaw**: a false signal, and it usually happens in a range.

Each rule on real gold H1 data ([`research/day04_rule_pictures.py`](../research/day04_rule_pictures.py)):

![Day 4 rules in pictures](../assets/day04-rule-pictures.png)

## 4. Real result on our data

Gold H1, Sep 4 to Dec 17 2026 (1,635 hours, from the MT5 M1 export):

| Measure | Value |
|---|---|
| Price | $4,436 to $3,707 (a big fall) |
| Downtrend hours | 44.6% |
| Range hours | 33.9% |
| Uptrend hours | 21.5% |
| EMA 20/50 crossovers | 30 |
| Whipsaws (reversed within 10 h) | 6 (20%) |

![Gold H1 trend vs range](../assets/day04-trends-mas.png)

How to read the chart:
- Green background = uptrend hours, red = downtrend, grey = range.
- Dec 2 to Dec 9: clean uptrend, both lines rising, price pulls back to EMA 20 and bounces.
- Nov 23 to 24: two crossovers within hours. That is a whipsaw in a range.
- Dec 10 onward: EMA 20 under EMA 50, price keeps failing near the lines, so this is a downtrend.

## 5. What this means for our bot

1. **Trade with the trend:** only take buys when the regime is UPTREND, only sells in DOWNTREND.
2. **About a third of the time it is a range.** A trend bot should sit out, or use a different range rule.
3. **Crossovers alone are not a strategy.** One in five was a whipsaw, and each costs spread plus a stop. Day 5 backtests whether a crossover rule actually has positive expectancy after costs.
4. Combine with earlier lessons: ATR stop sizing (Day 3) + news filter + only active hours (Gold Hours research).

## Key words

Trend, range, moving average, SMA, EMA, lag, crossover, whipsaw, regime.
