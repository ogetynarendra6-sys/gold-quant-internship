# Ticket #002: Reading the gold market (closed, 4.5 / 5)

## Hands-on
- **15 Dec 2026 D1:** O 3657.24, H 3726.60, L 3652.72, C 3702.91 → range **$73.88**, +$45.67 (green).
  Upper wick $23.69 (sellers pushed back from the high), lower wick $4.52.
- **11 Dec 2026 D1:** O 3678.60, H 3740.05, L 3641.39, C 3720.38 → range $98.66.
- **M15 peak:** 3726.60 at 15 Dec 20:00 server time (New York session); price ~$70 lower a day later.
- **Big picture (D1):** gold fell from ~4,490 (Sep) to ~3,430 (late Nov), bounced to ~3,800 (8 Dec),
  now ~3,650. Lower highs and lower lows = downtrend until a higher high forms.

## Quiz
| Q | Answer | Review |
|---|---|---|
| Strong dollar → gold? | Down | Correct; reason taught (priced in USD, real yields) |
| Green candle: Open or Close on top? | Close on top; buyers pushed up, sellers took some back | Excellent: read the wick as buyers vs sellers |
| Extra risk if the bot trades the overlap? | High movement → use a tight stop | Half: tight stops get hit by noise. Use a wider, volatility-based stop and a smaller lot; add a news filter |
| 0.05 lot, +$6 | $30 | Correct |

## Lesson for the bot
Add a **news filter** (no new trades 15 min before/after CPI, NFP, FOMC) and **volatility-based stops** with lot size from fixed dollar risk.
