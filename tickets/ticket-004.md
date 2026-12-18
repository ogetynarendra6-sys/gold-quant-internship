# Ticket #004: Size a real trade with ATR

**Assigned:** Day 3 | **Owner:** Quant Intern | **Reviewer:** Head of Quant Research

## Task (in MT5, no trade needed)
1. Open XAUUSD **H1** chart. Insert > Indicators > Oscillators > **Average True Range**, period 14.
2. Note the current ATR value (in $) and the current price.
3. With a $2,000 account and 1% risk, calculate:
   - a) Risk $
   - b) Stop $ = 1.5 x ATR
   - c) Lot = Risk $ / (Stop $ x 100), rounded down
   - d) If the lot is below 0.01: what do you do?
4. Screenshot of the chart with ATR visible.

## Quiz
1. ATR doubles tomorrow. What happens to your stop and to your lot? What happens to your $ risk?
2. Why do we round the lot DOWN and never up?
