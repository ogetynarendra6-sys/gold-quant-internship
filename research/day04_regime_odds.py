"""
Day 4 follow-up: how often does each picture actually 'work' in gold?
Data: MT5 M5 export -> H1 candles (Jul 2025 to Dec 2026).

For every H1 candle we know the regime (UPTREND / DOWNTREND / RANGE).
We then ask a simple, fair question with the Day 3 ATR idea:
  From this candle's close, does price move +1 ATR UP before it moves 1 ATR DOWN
  (looking up to 24 hours ahead)?
  50% would mean "coin flip". Above 50% means the trend label gives an edge.
Crossovers: after EMA20 crosses EMA50, does price go +1 ATR in the cross direction
before 1 ATR against it? And how many crossovers reversed within 10 hours (whipsaw)?

Usage: python research/day04_regime_odds.py path/to/XAUUSD_M5.csv
"""
import sys
import numpy as np
import pandas as pd
TF = sys.argv[2] if len(sys.argv) > 2 else "1h"

df = pd.read_csv(sys.argv[1], sep="\t")
df.columns = [c.strip("<>").lower() for c in df.columns]
df["t"] = pd.to_datetime(df["date"] + " " + df["time"], format="%Y.%m.%d %H:%M:%S")
h = df.set_index("t").resample(TF).agg({"open": "first", "high": "max", "low": "min", "close": "last"}).dropna()

h["e20"] = h["close"].ewm(span=20, adjust=False).mean()
h["e50"] = h["close"].ewm(span=50, adjust=False).mean()
tr = pd.concat([h["high"] - h["low"], (h["high"] - h["close"].shift()).abs(), (h["low"] - h["close"].shift()).abs()], axis=1).max(axis=1)
h["atr"] = tr.rolling(14).mean()
up = (h["close"] > h["e20"]) & (h["e20"] > h["e50"])
dn = (h["close"] < h["e20"]) & (h["e20"] < h["e50"])
h["regime"] = np.where(up, "UPTREND", np.where(dn, "DOWNTREND", "RANGE"))
h = h.iloc[60:].copy()

LOOK = {"5min": 48, "15min": 32, "1h": 24}.get(TF, 24)
H, L, C, A = h["high"].values, h["low"].values, h["close"].values, h["atr"].values

def first_hit(i, look=LOOK):
    """+1 if price reaches close+ATR first, -1 if close-ATR first, 0 if neither in `look` hours.
    If both happen inside the same candle we count it as 0 (unknown order)."""
    upl, dnl = C[i] + A[i], C[i] - A[i]
    for j in range(i + 1, min(i + 1 + look, len(C))):
        hu, hd = H[j] >= upl, L[j] <= dnl
        if hu and hd:
            return 0
        if hu:
            return 1
        if hd:
            return -1
    return 0

h["hit"] = [first_hit(i) for i in range(len(h))]
print(f"{TF} candles: {len(h)}  from {h.index[0].date()} to {h.index[-1].date()}   median ATR ${h['atr'].median():.1f}")
print("\nRegime     share   up-first  down-first  (of candles where one side was hit)")
for r in ["UPTREND", "DOWNTREND", "RANGE"]:
    z = h[h["regime"] == r]
    d = z[z["hit"] != 0]
    print(f"{r:10s} {len(z)/len(h)*100:5.1f}%   {(d['hit']==1).mean()*100:5.1f}%    {(d['hit']==-1).mean()*100:5.1f}%   n={len(d)}")

side = (h["e20"] > h["e50"]).astype(int).values
cr = [i for i in range(1, len(side)) if side[i] != side[i - 1]]
ws = sum(1 for a, b in zip(cr, cr[1:]) if b - a <= 10)
res = []
for i in cr:
    d = 1 if side[i] == 1 else -1
    hit = first_hit(i)
    if hit != 0:
        res.append(hit == d)
print(f"\nCrossovers: {len(cr)}   whipsaws (re-cross within 10 candles): {ws} ({ws/len(cr)*100:.0f}%)")
print(f"After a crossover, price went 1 ATR in the cross direction first: {np.mean(res)*100:.1f}% (n={len(res)})")

# Pullback idea from the pictures: uptrend + candle low touches EMA20 + closes above it
pb_up = (h["regime"] == "UPTREND") & (h["low"] <= h["e20"]) & (h["close"] > h["e20"])
pb_dn = (h["regime"] == "DOWNTREND") & (h["high"] >= h["e20"]) & (h["close"] < h["e20"])
for name, m, d in [("Uptrend pullback to EMA20 (buy)", pb_up, 1), ("Downtrend rally to EMA20 (sell)", pb_dn, -1)]:
    z = h[m]
    hit = z["hit"][z["hit"] != 0]
    print(f"{name}: works {((hit==d).mean())*100:.1f}%  n={len(hit)}")
