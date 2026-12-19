"""
Day 4: Trends vs ranges, moving averages (Aurum Quant Desk intern course)

What it does
  1. Reads an MT5 M1 export of XAUUSD and builds H1 (1-hour) candles.
  2. Adds two moving averages: EMA 20 (fast) and EMA 50 (slow).
  3. Labels every hour as UPTREND, DOWNTREND or RANGE with a simple rule.
  4. Counts EMA 20/50 crossovers and how many were "whipsaws"
     (crossed back again within 10 hours = a false signal in a range).
  5. Saves a chart: assets/day04-trends-mas.png

Usage : python research/day04_trends_mas.py path/to/XAUUSD_M1.csv
"""
import sys
import pandas as pd
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

path = sys.argv[1] if len(sys.argv) > 1 else "data/XAUUSD_M1.csv"

# 1. Read M1 bars and build H1 candles -------------------------------------
df = pd.read_csv(path, sep="\t")
df.columns = [c.strip("<>").lower() for c in df.columns]
df["time"] = pd.to_datetime(df["date"] + " " + df["time"], format="%Y.%m.%d %H:%M:%S")
df = df.set_index("time")
h1 = df.resample("1h").agg({"open": "first", "high": "max", "low": "min", "close": "last"}).dropna()

# 2. Moving averages ---------------------------------------------------------
# SMA = plain average of the last N closes. EMA = average that gives more
# weight to recent closes, so it reacts faster. We use EMA (most common).
h1["sma20"] = h1["close"].rolling(20).mean()
h1["ema20"] = h1["close"].ewm(span=20, adjust=False).mean()
h1["ema50"] = h1["close"].ewm(span=50, adjust=False).mean()

# 3. Trend / range label -----------------------------------------------------
# UPTREND   : close above both EMAs AND fast EMA above slow EMA
# DOWNTREND : close below both EMAs AND fast EMA below slow EMA
# RANGE     : anything else (price is tangled with the averages)
up = (h1["close"] > h1["ema20"]) & (h1["ema20"] > h1["ema50"])
dn = (h1["close"] < h1["ema20"]) & (h1["ema20"] < h1["ema50"])
h1["regime"] = "RANGE"
h1.loc[up, "regime"] = "UPTREND"
h1.loc[dn, "regime"] = "DOWNTREND"
h1 = h1.iloc[50:]  # drop warm-up hours where EMA 50 is not ready

# 4. Crossovers and whipsaws -------------------------------------------------
side = (h1["ema20"] > h1["ema50"]).astype(int)
cross_idx = [i for i in range(1, len(side)) if side.iloc[i] != side.iloc[i - 1]]
whipsaw = sum(1 for a, b in zip(cross_idx, cross_idx[1:]) if b - a <= 10)

share = h1["regime"].value_counts(normalize=True).mul(100).round(1)
print("Hours analysed :", len(h1), "from", h1.index[0].date(), "to", h1.index[-1].date())
print("Regime share % :", share.to_dict())
print("EMA 20/50 crossovers:", len(cross_idx), " whipsaws (reversed within 10 h):", whipsaw)
print("Price start/end:", round(h1['close'].iloc[0], 2), "->", round(h1['close'].iloc[-1], 2))

# 5. Chart: last 400 hours ---------------------------------------------------
z = h1.iloc[-400:]
fig, ax = plt.subplots(figsize=(13, 6.2), dpi=150)
colors = {"UPTREND": "#d7f0dc", "DOWNTREND": "#f8d9d4", "RANGE": "#efefef"}
x = range(len(z))
for i, r in enumerate(z["regime"]):
    ax.axvspan(i - 0.5, i + 0.5, color=colors[r], lw=0)
ax.plot(x, z["close"], color="#222", lw=1.1, label="Gold close (H1)")
ax.plot(x, z["ema20"], color="#e8831f", lw=1.8, label="EMA 20 (fast)")
ax.plot(x, z["ema50"], color="#2f6fd6", lw=1.8, label="EMA 50 (slow)")
zs = (z["ema20"] > z["ema50"]).astype(int)
for i in range(1, len(zs)):
    if zs.iloc[i] != zs.iloc[i - 1]:
        ax.plot(i, z["ema20"].iloc[i], "o", ms=6, mfc="white", mec="#111", mew=1.4)
ticks = list(range(0, len(z), 48))
ax.set_xticks(ticks)
ax.set_xticklabels([z.index[i].strftime("%b %d") for i in ticks])
ax.set_ylabel("XAUUSD price ($)")
ax.set_title("Gold H1: trend vs range with EMA 20 / EMA 50 (last 400 hours, MT5 server time)", fontsize=12, loc="left")
from matplotlib.patches import Patch
from matplotlib.lines import Line2D
h = [Line2D([], [], color="#222"), Line2D([], [], color="#e8831f", lw=2), Line2D([], [], color="#2f6fd6", lw=2),
     Line2D([], [], marker="o", ls="", mfc="white", mec="#111"),
     Patch(color=colors["UPTREND"]), Patch(color=colors["DOWNTREND"]), Patch(color=colors["RANGE"])]
ax.legend(h, ["Gold close", "EMA 20 (fast)", "EMA 50 (slow)", "Crossover", "Uptrend", "Downtrend", "Range"],
          loc="upper right", ncol=4, fontsize=8.5, frameon=True)
ax.grid(alpha=0.25)
ax.margins(x=0.005)
plt.tight_layout()
out = "assets/day04-trends-mas.png"
plt.savefig(out)
print("Saved", out)
