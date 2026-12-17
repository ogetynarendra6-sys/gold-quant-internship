"""Day 2: Why win rate alone means nothing.

Simulates 200 trades for three strategies on a $2,000 account risking $20 (1%) per trade.
Each strategy is run 30 times (30 parallel 'universes') to show luck vs edge.
Expectancy E = win_rate * avg_win - loss_rate * avg_loss - cost
"""
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
plt.rcParams["text.parse_math"] = False  # show $ signs literally

START, RISK, N_TRADES, N_RUNS = 2000, 20, 200, 30
SPREAD_COST = 1.0  # $ per trade at 0.01-0.02 lot, a realistic gold spread cost

strategies = {
    "A: 60% wins, win $10 / lose $20": (0.60, 10, 20, "#d62728"),
    "B: 50% wins, win $20 / lose $20 (coin flip)": (0.50, 20, 20, "#7f7f7f"),
    "C: 40% wins, win $40 / lose $20": (0.40, 40, 20, "#2ca02c"),
}

rng = np.random.default_rng(42)
fig, ax = plt.subplots(figsize=(11, 6))
for name, (p, win, loss, color) in strategies.items():
    e = p * win - (1 - p) * loss - SPREAD_COST
    wins = rng.random((N_RUNS, N_TRADES)) < p
    pnl = np.where(wins, win, -loss) - SPREAD_COST
    equity = START + np.cumsum(pnl, axis=1)
    equity = np.hstack([np.full((N_RUNS, 1), START), equity])
    for run in equity:
        ax.plot(run, color=color, alpha=0.12, lw=1)
    ax.plot(equity.mean(axis=0), color=color, lw=3,
            label=f"{name}  ->  E = ${e:+.2f}/trade")
    print(f"{name}: E={e:+.2f}/trade, avg final ${equity[:, -1].mean():,.0f}, "
          f"best ${equity[:, -1].max():,.0f}, worst ${equity[:, -1].min():,.0f}")

ax.axhline(START, color="black", lw=1, ls="--")
ax.set_title("200 gold trades, $20 risk each, $1 spread cost: 30 random runs per strategy\n"
             "Thin lines = luck. Thick line = average = EXPECTANCY.", fontsize=12)
ax.set_xlabel("Trade number")
ax.set_ylabel("Account equity ($)")
ax.legend(loc="upper left", fontsize=10)
ax.grid(alpha=0.3)
plt.tight_layout()
plt.savefig("assets/day02-expectancy-sim.png", dpi=110)
