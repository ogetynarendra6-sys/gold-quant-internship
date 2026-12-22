# Hands-on Class 1: Load gold data and draw a moving average

You type every block yourself in Google Colab (colab.research.google.com, File > New notebook).
One block = one cell. Type it, press Shift+Enter, send a screenshot, then do the small change.

## Block 1: open the toolbox
```python
import pandas as pd
import matplotlib.pyplot as plt
```
- `import` = take a tool off the shelf. `pandas` = Excel inside Python. `matplotlib` = charts.
- `as pd` = a short nickname so we type less.
- Expected: nothing prints. No red error = success.

## Block 2: load 8 years of 1-hour gold candles
```python
url = "https://raw.githubusercontent.com/ogetynarendra6-sys/gold-quant-internship/main/data/XAUUSD_H1_2019-2026.csv"
df = pd.read_csv(url, index_col="time", parse_dates=True)
df.tail()
```
- `url` = a name we give to the file address (a variable).
- `read_csv` = open the file as a table. `index_col="time"` = use the time column as row labels.
- `df.tail()` = show the last 5 rows.
- Expected: 5 rows with open, high, low, close (Mountain time).
- Your change: write `df.head()` instead. What do you see? Then `len(df)` (how many candles?).

## Block 3: make the moving averages
```python
df["sma200"] = df["close"].rolling(200).mean()
df["sma25"]  = df["close"].rolling(25).mean()
df["smma15"] = df["close"].ewm(alpha=1/15, adjust=False).mean()
df.tail()
```
- `rolling(200).mean()` = average of the last 200 closes, moved one candle at a time (SMA).
- `ewm(alpha=1/15)` = smoothed average (SMMA): new candle counts 1/15, old value keeps 14/15.
- Expected: 3 new columns. Compare the last row with ELEFIN at the same hour.

## Block 4: draw the last 300 hours
```python
last = df.tail(300)
plt.figure(figsize=(14,6))
plt.plot(last["close"], color="gray", label="price")
plt.plot(last["sma200"], color="blue", linewidth=3, label="SMA 200")
plt.plot(last["sma25"], color="red", linewidth=2, label="SMA 25")
plt.plot(last["smma15"], color="gold", linewidth=2, label="SMMA 15")
plt.legend(); plt.show()
```
- Expected: the same picture as your ELEFIN chart.
- Your change: make it `tail(1000)`, then change SMA 25 to 50. What happens to the red line?

## Homework check (3 questions)
1. What does `rolling(25)` do in one sentence?
2. Why is the first 199 rows of sma200 empty (NaN)?
3. Which line reacts faster, SMMA 15 or SMA 25? Show it on your chart.

Next class: find the crossovers with code (yellow crosses red), count them per year.
