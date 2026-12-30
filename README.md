# Gold Quant Internship (XAUUSD)

A 14-week, hands-on training program to become a **Systematic / Quant Trader** for gold (XAUUSD),
run like a real trading firm internship: daily lessons, tickets (tasks), reviews and a live track record.

> Firm (role-play): **Aurum Quant Desk** · Role: **Quant Trader Intern** · Start: 16 Dec 2026

## The system we are building

```
DATA ──▶ RESEARCH ──▶ BACKTEST ──▶ RISK ──▶ EXECUTION ──▶ MONITORING
 OHLC     hypothesis    test rules   position    MT5 Expert      live vs
 prices   → rules       on history   sizing      Advisor (bot)   backtest
   ▲                                                               │
   └──────────────────────── feedback loop ◀───────────────────────┘
```

## Roadmap

| Phase | Weeks | Focus |
|---|---|---|
| 1. Foundations | 1-3 | Gold market, probability, statistics, returns, volatility, demo journal |
| 2. Quant research | 4-7 | Hypotheses, backtesting, overfitting traps, metrics, walk-forward |
| 3. Risk + execution | 8-10 | Position sizing, MT5 EA architecture, bot on demo |
| 4. Live | 11-14 | Small-risk live trading, monitoring, analyst portfolio |

## Progress log

| Day | Lesson | Ticket | Score |
|---|---|---|---|
| 1 | [Onboarding + system architecture](lessons/01-onboarding.md) | [#001 MT5 recon](tickets/ticket-001.md) | in progress |
| 1 | [Gold Market 101](lessons/02-gold-market-101.md) | [#002 Reading the market](tickets/ticket-002.md) | 4.5 / 5 |
| 2 | [Probability for traders](lessons/03-probability-for-traders.md) | [#003 Expectancy](tickets/ticket-003.md) | 3 / 3 |
| 3 | [Returns, volatility & position sizing](lessons/04-returns-volatility.md) | [#004 ATR sizing](tickets/ticket-004.md) | in progress |
| 4 | [Trends vs ranges, moving averages](lessons/05-trends-moving-averages.md) | - | done |
| 5 | [First full backtest of System v1](lessons/06-first-backtest.md) | - | done |
| 6-7 | [Hands-on Class 1-3 notebook (Colab)](handson/Gold_MA_Backtest_Class1-3.ipynb) | - | done |
| 7 | [128 textbook rules tested on 8 years of gold](lessons/07-book-rules-tournament.md) | - | done |
| 8 | [Live chart with a tested lean](#live-page) | - | done |

## Live page

[big-moves/](https://ogetynarendra6-sys.github.io/gold-quant-internship/big-moves/) is one simple page: the live chart with one arrow, read in the order Mayank Raj (The Trade Room) teaches in his public videos, his ten checks beside it, and a yes or no on today's US news. He did not make or approve it. Everything else (reasons, news impact, calendar, entry checks, scoreboard) is on `big-moves/details.html`. The older hour-by-hour study is on `big-moves/research.html`.

| File | Job |
|---|---|
| `big-moves/feed.js` | Free live data in the visitor's browser: gold perpetual on Hyperliquid, with a PAX Gold backup |
| `big-moves/engine.js` | All the analysis. The page, the recorder and the tests run this same file |
| `big-moves/mayank.js` | His rules: Day and 4H trend, 50 to 61% pullback, zone, stops taken, 15m close past EMA 9 and 15, stop, 1:2 target. `SET` holds the numbers he never gave, chosen by us |
| `big-moves/home.js`, `ribbon.js`, `home.css` | The home page: the map, the ten checks, news answer and the moving picture on top. MA 200 is our own line, shown only |
| `research/day14_mayank_rules.js` | Those rules over the past 50 days of 15 minute candles |
| `big-moves/meter.js` | The Move Meter (not on the home page since the Mayank map): a 0 to 100 score for the chance that gold moves 0.4% up or down in the next hour. Size only, no direction |
| `big-moves/overlay.js` | Chart drawings, used by both pages |
| `big-moves/live.js` | Text of the details page |
| `big-moves/impact.js` | News impact: live dollar (euro, pound and yen from Kraken and Hyperliquid, weighted like the dollar index) against gold |
| `big-moves/newscall.js` | The call before each US release: signs for and against gold, one answer, and what is learned after the result |
| `scripts/update_newscalls.js` | Runs with the news refresh. Collects dated facts before each high-impact release, locks the call one hour before, reviews it after (`big-moves/news/news-calls.json`) |
| `big-moves/predict.html`, `predict.js`, `predict.css` | The Prediction page: the side right now (buy, sell or wait), the main chart, Daily, 4H, 1H and 15m, and a 5m chart with every step, live volume and waiting orders. Also the next big US news, with no entry from 30 minutes before to 60 minutes after it (for safety, it does not add profit). The 50% and 20% entry points are ours and not tested. The page before 27 Dec 2026 is on the branch `backup/prediction-2026-12-27`, and the page with the failed-break signals is on `backup/signal-fakeout-2026-12-28` |
| `big-moves/structure_rule.js`, `big-moves/signal.js` | The rule behind the signals since 28 Dec 2026: the 1H structure breaks, sell the lower high on a strong red 5m candle, buy the higher low on a strong green one, no fixed target, the stop follows each new 1H lower high or higher low. `SET.big` in `signal.js` switches the structure to 15m (900), which lost far more in the test (-771R) |
| `research/day20_structure_test.js` | That rule over five years of a gold token, with the page's own code: 1,842 trades, 15% won, -83R after costs, worst fall 310R, 30 losses in a row. The first three years lost, the last two won. Picked from eight versions after seeing results. It is on the page because the owner wants to follow the course, not because it is proven |
| `big-moves/heat.js` | The order heat map and the volume profile on the Prediction page, only drawn. The heat map records the Hyperliquid gold order book while the page is open and keeps 2 days in the visitor's browser. The profile is an estimate: each candle's volume is spread evenly from its low to its high The volume profile is one per gold day with VAH, POC and VAL, as in his Part 4. It estimates futures volume from each candle's size and hour, it is not live COMEX volume. |
| `big-moves/fakeout.js` | The model behind the signals until 28 Dec 2026, still used for its helpers: a failed break of a 15m level, the 1H and 4H trend, a strong 5m close back, target twice the risk |
| `scripts/make_schedule.py`, `scripts/update_results.py` | The Prediction page's news calendar: official US release dates for 2027 (`news/schedule.json`, typed in by hand, so check it when an agency moves a date) and results from the Bureau of Labor Statistics (`news/results.json`). No Forex Factory data, its terms do not allow copying it |
| `big-moves/structure.js` | Market structure from Part 3 of the course on the Prediction page's main chart: swings, break, confirmation, sideways, equal highs and lows. Only drawn, the signal has its own code |
| `research/day19_fakeout_test.js` | That model over three years: 1,008 trades, 37% won, +0.03R each after costs, so no proven edge. With Dec 2021 to Dec 2023 (529 trades, thin token prices) the five years lost 54R. The last year made +30.1R (341 trades, worst fall 38.3R), the two older years about zero (667 trades). Trading only 05:30 to 10:30 in Denver, or skipping small stops, did not hold up on the older years, so the page does not use them |
| `big-moves/size.js` | Big or quiet: will the next 4 hours move more than usual? Says nothing about up or down |
| `research/day16_move_size.py` | The fit and the yearly test behind it |
| `big-moves/levels.js` | Price levels near gold and the chance to reach each one in the 4 hours |
| `research/day17_price_levels.js` | How often price reaches a level and turns there, against made-up prices |
| `big-moves/marks.js` | EMA 9, EMA 15 and MA 200 for the Prediction page's charts |
| `scripts/predict.js` | Runs when every 4 hours begin and with the news refresh. Saves one prediction for every 4 hours, judges it, and after each close adjusts the box size (`big-moves/predict/`). `--redo` works out the past days again |
| `big-moves/again.js` | When a 4-hour prediction is proved wrong, predicts again from that price |
| `big-moves/checks.js` | The 8 checks before a trade. All yes: buy or sell. The past test is `research/day18_eight_checks.js` |
| `research/day15_direction_test.js` | How often the trends point the right way over the next 4 hours, 2019 to 2026 |
| `big-moves/predict/notes.json` | Reasons for a day's move written by hand, by date, each with its source |
| `big-moves/news/notes.json` | Research notes written by hand after a release, each fact with its source |
| `scripts/update_calls.js` | Runs with the news refresh. Saves each call before its result, then scores it (`big-moves/news/calls.json`) |
| `research/day08_*` | The engine over past 5-minute bars, and the weekday history |
| `research/day09_session_calls.js` | Past-year test of the three calls a day |
| `research/day10_one_side_test.js` | Past-year test of the one side the page shows between opens |
| `research/day11_after_news.py` | Past year: what gold did in the hours after a US release |
| `research/day12_news_direction.py` | Past year: did the number and the first 5 minutes tell gold's direction |
| `research/day13_news_call_test.js` | Past test of the call before the news. `--seed` writes its starting memory |
| `research/day09_range_and_impact.py` | Size of the day, size of each news release. Writes `big-moves/live-stats.json` |

**Test results:**
- Mayank map (Nov 7 to Dec 24 2026, $0.50 cost, news not checked): 10 signals, 4 reached the 1:2 target, 6 hit the stop, +1.8R in total. Far too few to prove anything.
- Buy or sell call at the Asia, London and US open (Dec 2025 to Dec 2026): right 247 of 520 times, 47.5% (95% range 43.2% to 51.8%). No edge.
- One side at a time, all day: right 434 of 919 times after 4 hours, 47.2% (margin 3.2%). It changes about once a day. No edge.
- Call before the news: right 111 of 228 times (48.7%), 64 of 128 on high-impact news. A coin flip, and the page says so.
- After jobs, CPI and PPI: the number against the forecast gave gold's direction 33 of 39 times at 30 minutes and 24 of 30 at one hour. For other releases it was close to a coin flip.
- Entry checks on the side of the call: 335 setups, +0.024R each, margin of error 0.15R. Not proven.
- Size of the day: the forecast made at the open held on 80% of 505 days it had never seen.

**Rule:** after 200 calls saved in advance, the call must be right at least 57% of the time and beat always saying one side. If not, it comes off the page.

## Firm rules
1. No live trade without risk sign-off.
2. Every trade journaled, win or loss.
3. No strategy goes live without a backtest.
4. Risk is measured in dollars, not in stop distance.
