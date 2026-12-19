"""Day 4 pictures: one annotated real-data panel per rule (uptrend, downtrend, range, crossover/whipsaw).
Usage: python research/day04_rule_pictures.py path/to/XAUUSD_M1.csv"""
import sys
import pandas as pd
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

df = pd.read_csv(sys.argv[1], sep="\t")
df.columns = [c.strip("<>").lower() for c in df.columns]
df["t"] = pd.to_datetime(df["date"] + " " + df["time"], format="%Y.%m.%d %H:%M:%S")
h1 = df.set_index("t").resample("1h").agg({"close": "last"}).dropna()
h1["e20"] = h1["close"].ewm(span=20, adjust=False).mean()
h1["e50"] = h1["close"].ewm(span=50, adjust=False).mean()

def panel(ax, a, b, title, color, notes):
    z = h1.loc[a:b]
    x = range(len(z))
    ax.set_facecolor(color)
    ax.plot(x, z["close"], color="#222", lw=1.2, label="Price")
    ax.plot(x, z["e20"], color="#e8831f", lw=2.4, label="EMA 20 (fast)")
    ax.plot(x, z["e50"], color="#2f6fd6", lw=2.4, label="EMA 50 (slow)")
    s = (z["e20"] > z["e50"]).astype(int)
    for i in range(1, len(s)):
        if s.iloc[i] != s.iloc[i - 1]:
            ax.plot(i, z["e20"].iloc[i], "o", ms=11, mfc="white", mec="#c00", mew=2.5, zorder=5)
    crosses = [i for i in range(1, len(s)) if s.iloc[i] != s.iloc[i - 1]]
    for (spec, ser, txt, dx, dy) in notes:
        i = crosses[spec[1]] if isinstance(spec, tuple) else int(spec * (len(z) - 1))
        y = z[ser].iloc[i]
        ax.annotate(txt, xy=(i, y), xytext=(i + dx, y + dy), fontsize=10.5, ha="center",
                    arrowprops=dict(arrowstyle="->", lw=1.6, color="#111"),
                    bbox=dict(boxstyle="round,pad=0.3", fc="white", ec="#999"))
    ax.set_title(title, fontsize=13, loc="left", fontweight="bold", pad=10)
    ax.margins(y=0.18)
    t = list(range(0, len(z), max(1, len(z) // 5)))
    ax.set_xticks(t)
    ax.set_xticklabels([z.index[i].strftime("%b %d %Hh") for i in t], fontsize=9)
    ax.grid(alpha=0.25)
    ax.legend(loc="lower right" if ("UP" in title or "RANGE" in title) else "upper right", fontsize=8.5)

fig, axs = plt.subplots(2, 2, figsize=(15, 10), dpi=140)
panel(axs[0, 0], "2026-12-02 00:00", "2026-12-09 20:00",
      "1. UPTREND: price > EMA 20 > EMA 50", "#eef8f0",
      [(("c", 0), "e20", "Orange crosses above blue\n= uptrend starts", 18, 70),
       (0.42, "e20", "Price dips to the lines,\nthen bounces up", 10, -45),
       (0.93, "close", "Order from top:\nprice, orange, blue", -8, 30)])
panel(axs[0, 1], "2026-12-09 12:00", "2026-12-16 20:00",
      "2. DOWNTREND: price < EMA 20 < EMA 50", "#fcefed",
      [(("c", 0), "e20", "Orange crosses below blue\n= downtrend starts", -12, 85),
       (0.38, "close", "Price rallies up to the lines,\nfails, falls again", 10, 75),
       (0.97, "close", "Order from top:\nblue, orange, price", -14, 40)])
panel(axs[1, 0], "2026-11-29 22:00", "2026-12-01 23:00",
      "3. RANGE: price tangled with the lines", "#f3f3f3",
      [(0.3, "close", "Price above the lines...", 0, 25),
       (0.6, "close", "...then below...", 0, -35),
       (0.85, "e20", "...then crosses again.\nNo clear order = stay out", -14, 40)])
panel(axs[1, 1], "2026-11-22 22:00", "2026-11-25 06:00",
      "4. CROSSOVER and WHIPSAW", "#fff8e8",
      [(("c", 0), "e20", "Cross 1: orange goes ABOVE blue\n(looks like a buy signal)", -14, 30),
       (("c", 1), "e20", "Cross 2, about 9 hours later:\nback BELOW = fake signal (whipsaw)", 6, -55)])
fig.suptitle("Day 4 rules on real gold H1 data (red circle = EMA 20 / EMA 50 crossover)", fontsize=15, fontweight="bold")
plt.tight_layout(rect=(0, 0, 1, 0.96))
plt.savefig("assets/day04-rule-pictures.png")
print("ok")
