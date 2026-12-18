"""Day 3: Returns & Volatility on real XAUUSD data (MT5 export).

Input : MT5 Bars export (tab-separated, M1 or D1).
Output: daily stats printed + chart in assets/day03-returns-volatility.png
Usage : python research/day03_returns_volatility.py path/to/XAUUSD.csv
"""
import sys
import pandas as pd
import matplotlib.pyplot as plt

# 1. Load the MT5 file (tab-separated, columns like <DATE> <TIME> <OPEN> ...)
path = sys.argv[1] if len(sys.argv) > 1 else "data/XAUUSD.csv"
df = pd.read_csv(path, sep="\t")
df.columns = [c.strip("<>").lower() for c in df.columns]          # "<CLOSE>" -> "close"
df["time"] = pd.to_datetime(df["date"] + " " + df["time"])       # one datetime column
df = df.set_index("time")

# 2. Turn minute bars into daily bars (broker server day)
daily = df.resample("1D").agg({"open": "first", "high": "max",
                               "low": "min", "close": "last"}).dropna()
daily = daily[daily.index.dayofweek < 5]                          # drop tiny weekend stubs

# 3. Daily % return = today's close / yesterday's close - 1
daily["ret"] = daily["close"].pct_change() * 100

# 4. Core stats
mean = daily["ret"].mean()
std = daily["ret"].std()                                          # = daily volatility (sigma)
inside_1s = (daily["ret"].abs() <= std).mean() * 100
outside_2s = (daily["ret"].abs() > 2 * std).mean() * 100

# 5. ATR(14): average daily range in $, including overnight gaps
prev_close = daily["close"].shift(1)
true_range = pd.concat([daily["high"] - daily["low"],
                        (daily["high"] - prev_close).abs(),
                        (daily["low"] - prev_close).abs()], axis=1).max(axis=1)
daily["atr14"] = true_range.rolling(14).mean()

# 6. Rolling 10-day volatility: is the market calm or wild right now?
daily["vol10"] = daily["ret"].rolling(10).std()

print(f"Days: {len(daily)}  ({daily.index[0].date()} to {daily.index[-1].date()})")
print(f"Mean daily return : {mean:+.3f}%")
print(f"Daily volatility  : {std:.2f}%  (~${std/100*daily['close'].iloc[-1]:.0f} per day at last price)")
print(f"Days within 1 sigma: {inside_1s:.0f}%  (normal curve says 68%)")
print(f"Days beyond 2 sigma: {outside_2s:.0f}%  (normal curve says 5%)")
print(f"Biggest up day    : {daily['ret'].max():+.2f}% on {daily['ret'].idxmax().date()}")
print(f"Biggest down day  : {daily['ret'].min():+.2f}% on {daily['ret'].idxmin().date()}")
print(f"Last close ${daily['close'].iloc[-1]:.2f}, ATR14 ${daily['atr14'].iloc[-1]:.2f}")

# 7. Charts: price, return histogram, rolling vol + ATR
fig, ax = plt.subplots(3, 1, figsize=(10, 11))
ax[0].plot(daily.index, daily["close"], color="#b8860b")
ax[0].set_title("XAUUSD daily close ($)")
ax[1].hist(daily["ret"].dropna(), bins=25, color="#4682b4", edgecolor="white")
for k, c in [(1, "green"), (2, "red")]:
    for s in (-1, 1):
        ax[1].axvline(mean + s * k * std, color=c, ls="--", lw=1)
ax[1].set_title(f"Daily returns (%): mean {mean:+.2f}%, sigma {std:.2f}%  (green = 1 sigma, red = 2 sigma)")
ax[2].plot(daily.index, daily["vol10"], label="10-day volatility (%)", color="purple")
ax2 = ax[2].twinx()
ax2.plot(daily.index, daily["atr14"], label="ATR14 ($)", color="orange")
ax[2].set_title("Is the market calm or wild? (purple = %, orange = ATR $)")
ax[2].legend(loc="upper left"); ax2.legend(loc="upper right")
plt.tight_layout()
plt.savefig("assets/day03-returns-volatility.png", dpi=120)
print("Chart saved: assets/day03-returns-volatility.png")
