# Lesson 2: Gold Market 101

## 1. What we trade
Through MT5 we trade a **CFD** on gold: we never own metal, we gain or lose the price difference.
Market participants, largest first: central banks, banks / hedge funds / quant firms, gold ETFs,
jewellery and industry, retail traders. Retail does not move the market; we follow the flows.

## 2. What moves gold
| Driver | Usual effect |
|---|---|
| US dollar up | Gold down (gold costs more in other currencies → less demand) |
| Real yields up | Gold down (bonds pay interest, gold does not) |
| Fed rate cuts | Gold up |
| War / fear | Gold up (safe haven) |
| Central-bank buying | Gold up |

Quant view: we do not predict news, but we know **volatility spikes around it** and cut risk.
Key US events (CPI, NFP, FOMC) are usually released 8:30 AM New York time (FOMC 2 PM).

## 3. Candlesticks = 4 numbers (OHLC)
Each candle stores **Open, High, Low, Close** for one period. Green: Close > Open. Red: Close < Open.
Timeframes (M1, M5, M15, H1, H4, D1...) are the same market at different zoom levels.

**Resampling:** a D1 candle is built from smaller candles.
D1 Open = first Open, D1 High = max of Highs, D1 Low = min of Lows, D1 Close = last Close.
Verified by hand: 15 Dec 2026 D1 High = 3726.60 = High of the M15 candle at 20:00 server time.

## 4. Sessions
| Session | Character |
|---|---|
| Asia | Quiet, small ranges |
| London open | Moves begin |
| London + New York overlap | Largest moves and US news |

Observed on 15-16 Dec 2026: volume bars tall during the overlap, small during Asia.

## 5. Traps learned today
1. **Data source**: specs differ by broker; always know where data comes from.
2. **Timezone**: MT5 chart time is **server time** (here UTC+2), not local time.
3. **Incomplete candle**: the right-most candle is still forming; analyse closed candles only.
4. **Candle colours**: some MT5 themes draw up-candles hollow and down-candles white; set Bull = green, Bear = red.

## 6. Volatility and position size
Gold's daily range in Dec 2026 was $70-125. Even 0.01 lot swings $70-125 a day (3.5-6% of $2,000).
So the stop must fit the market's noise, and the **lot size** keeps dollar risk fixed:

```
lot = risk $ / (stop distance $ × 100)
quiet market: $20 / ($5 × 100)  = 0.04 lot
busy market:  $20 / ($20 × 100) = 0.01 lot   → same $20 risk
```
![MT5 tour](../assets/mt5-tour-annotated.png)
