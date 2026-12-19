"""
Day 4 check across years and timeframes (M5, M15, H1).
Same test as day04_regime_odds.py: from each candle close, does price move 1 ATR up first or 1 ATR down first
(look-ahead: 48 M5 / 32 M15 / 24 H1 candles)? 50% = coin flip.

Usage: python research/day04_regime_odds_by_year.py file1.csv [file2.csv ...]
Each MT5 M5 export is treated as its own continuous block (gaps between files are not bridged).
"""
import sys
import numpy as np
import pandas as pd

LOOK = {"5min": 48, "15min": 32, "1h": 24}

def load(path):
    df = pd.read_csv(path, sep="\t")
    df.columns = [c.strip("<>").lower() for c in df.columns]
    df["t"] = pd.to_datetime(df["date"] + " " + df["time"], format="%Y.%m.%d %H:%M:%S")
    return df.set_index("t")[["open", "high", "low", "close"]]

def analyse(m5, tf):
    h = m5.resample(tf).agg({"open": "first", "high": "max", "low": "min", "close": "last"}).dropna()
    h["e20"] = h["close"].ewm(span=20, adjust=False).mean()
    h["e50"] = h["close"].ewm(span=50, adjust=False).mean()
    tr = pd.concat([h["high"] - h["low"], (h["high"] - h["close"].shift()).abs(), (h["low"] - h["close"].shift()).abs()], axis=1).max(axis=1)
    h["atr"] = tr.rolling(14).mean()
    up = (h["close"] > h["e20"]) & (h["e20"] > h["e50"])
    dn = (h["close"] < h["e20"]) & (h["e20"] < h["e50"])
    h["regime"] = np.where(up, "UP", np.where(dn, "DOWN", "RANGE"))
    h = h.iloc[60:].copy()
    H, L, C, A = h["high"].values, h["low"].values, h["close"].values, h["atr"].values
    look = LOOK[tf]
    hit = np.zeros(len(h), dtype=int)
    for i in range(len(h)):
        u, d = C[i] + A[i], C[i] - A[i]
        for j in range(i + 1, min(i + 1 + look, len(h))):
            hu, hd = H[j] >= u, L[j] <= d
            if hu and hd:
                break
            if hu:
                hit[i] = 1; break
            if hd:
                hit[i] = -1; break
    h["hit"] = hit
    side = (h["e20"] > h["e50"]).astype(int).values
    h["cross"] = 0
    h.iloc[1:, h.columns.get_loc("cross")] = np.where(side[1:] != side[:-1], np.where(side[1:] == 1, 1, -1), 0)
    # whipsaw: crossover followed by another crossover within 10 candles
    idx = np.flatnonzero(h["cross"].values)
    ws = np.zeros(len(h), dtype=bool)
    for a, b in zip(idx, idx[1:]):
        if b - a <= 10:
            ws[a] = True
    h["whipsaw"] = ws
    h["pb_buy"] = (h["regime"] == "UP") & (h["low"] <= h["e20"]) & (h["close"] > h["e20"])
    h["pb_sell"] = (h["regime"] == "DOWN") & (h["high"] >= h["e20"]) & (h["close"] < h["e20"])
    return h

def pct(s, val):
    s = s[s != 0]
    return (s == val).mean() * 100 if len(s) else np.nan, len(s)

blocks = [load(p) for p in sys.argv[1:]]
rows = []
for tf in ["5min", "15min", "1h"]:
    res = pd.concat([analyse(b, tf) for b in blocks])
    for yr, z in res.groupby(res.index.year):
        cr = z[z["cross"] != 0]
        crs = (cr["hit"] * cr["cross"])
        rows.append({
            "tf": tf, "year": yr, "candles": len(z),
            "atr": round(z["atr"].median(), 1),
            "up->up%": round(pct(z[z.regime == "UP"]["hit"], 1)[0], 1),
            "down->down%": round(pct(z[z.regime == "DOWN"]["hit"], -1)[0], 1),
            "cross_follow%": round(pct(crs, 1)[0], 1),
            "crosses": len(cr),
            "whipsaw%": round(cr["whipsaw"].mean() * 100, 0),
            "pb_buy%": round(pct(z[z.pb_buy]["hit"], 1)[0], 1),
            "pb_sell%": round(pct(z[z.pb_sell]["hit"], -1)[0], 1),
            "price": f"{z['close'].iloc[0]:.0f}->{z['close'].iloc[-1]:.0f}",
            "from": z.index[0].date(), "to": z.index[-1].date(),
        })
out = pd.DataFrame(rows)
pd.set_option("display.width", 250)
print(out.to_string(index=False))
out.to_csv("research/day04_regime_odds_by_year.csv", index=False)
