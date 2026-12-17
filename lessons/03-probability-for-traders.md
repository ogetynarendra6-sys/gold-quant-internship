# Lesson 3: Probability for Traders

## 1. Spread: the cost of every trade
| Price | Meaning |
|---|---|
| **Bid** | Price you SELL at |
| **Ask** | Price you BUY at |
| **Spread** | Ask − Bid (broker's fee) |

Buying at Ask and closing at Bid loses `spread × lot × 100` instantly.
Example: $0.30 × 0.04 lot × 100 = $1.20 (matches the $1.26 lost on an accidental demo trade).
200 trades × $1 = $200 = 10% of a $2,000 account. Costs must be in every backtest.

## 2. Probability
Probability P is a number from 0 to 1. Coin heads = 0.5; a six on a die ≈ 0.17.
For a strategy, two numbers matter:
- **Win rate p**: share of winning trades.
- **Payoff (R multiple)**: average win ÷ average loss. Win $40 vs lose $20 = 2R.

## 3. Expectancy
```
E = p × avg_win − (1 − p) × avg_loss − cost
```
Average profit per trade. A strategy has an **edge** only if E > 0.

| Strategy | Win rate | Win / Loss | E (−$1 cost) |
|---|---|---|---|
| A | 60% | $10 / $20 | **−$3** |
| B (coin flip) | 50% | $20 / $20 | **−$1** |
| C | 40% | $40 / $20 | **+$3** |

A high win rate does not mean a profitable strategy.

## 4. Simulation: luck vs edge
[`research/day02_expectancy_sim.py`](../research/day02_expectancy_sim.py) runs each strategy 30 times for 200 trades.

![Expectancy simulation](../assets/day02-expectancy-sim.png)

| Strategy | Avg final | Best run | Worst run |
|---|---|---|---|
| A | $1,452 | $1,820 | $1,010 |
| B | $1,751 | $2,320 | $1,160 |
| C | $2,546 | $3,200 | $1,640 |

One coin-flip run finished at $2,320 despite negative expectancy. **Small samples lie**;
judge strategies on hundreds of trades (law of large numbers), which is why we backtest.
