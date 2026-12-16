# Lesson 1: Onboarding and the Quant Trading System

## 1. What the firm does
Aurum Quant Desk trades one market, **XAUUSD** (gold priced in US dollars), **systematically**:
every decision comes from written rules, tested on data, with fixed risk. No trading on feelings.

## 2. Roles in a trading firm
| Role | Job |
|---|---|
| Head of Quant Research | Sets research direction, reviews work |
| Quant Researcher / Analyst | Turns ideas into testable rules, runs backtests |
| Quant Developer | Writes the Python research code and the MQL5 bot |
| Risk Manager | Sets position size and loss limits; can veto anything |
| Discretionary Trader | Trades by judgement; source of strategy ideas to test |
| **Quant Trader (intern)** | Idea → spec → test → decision → runs own strategies |

## 3. System architecture
```
DATA ──▶ RESEARCH ──▶ BACKTEST ──▶ RISK ──▶ EXECUTION ──▶ MONITORING
```
- **Data**: OHLC candles from MT5 / Python.
- **Research**: an idea written as an exact rule (e.g. "buy if London open breaks the Asian high").
- **Backtest**: replay the rule on years of history to see how it would have done.
- **Risk**: how much one trade may lose. Plan: 0.5-1% of a $2,000 account = $10-20.
- **Execution**: an MT5 Expert Advisor (.mq5) places orders automatically.
- **Monitoring**: compare live results to the backtest; stop if they diverge.

Skipping any box costs money. Most retail traders jump from idea straight to execution.

## 4. Contract basics
- 1 troy ounce = 31.1 g. Price 3,650 = $3,650 per ounce.
- Lot sizes (check broker *Specification*): 1.00 lot = 100 oz, 0.10 = 10 oz, **0.01 = 1 oz**.
- P/L per **$1** gold move: 1.00 lot = $100, 0.10 lot = $10, **0.01 lot = $1**.
- We do not use "pips" (definitions vary between brokers). We measure moves in **dollars of gold price**.

## 5. Leverage
Leverage only changes the **margin** (deposit) a trade locks, not its profit or loss.
0.01 lot at $3,850 = $3,850 exposure; margin at 1:100 = $38.50.
High leverage is dangerous only because it allows oversized lots. Practice account: 1:100.

## 6. Account panel
- **Balance**: money after closed trades. **Equity**: balance + open P/L (true value).
- **Margin**: deposit locked by open trades. **Free margin**: available for new trades.
- **Margin level** = Equity / Margin × 100. Too low → broker force-closes trades (stop out).
