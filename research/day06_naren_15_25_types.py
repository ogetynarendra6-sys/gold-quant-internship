"""Naren's lines: SMA 200 (direction) + 15 and 25 crossover. Which MA type for 15 and 25? (SMA, EMA, SMMA = smoothed)
Same rules as day06_three_ma_search.py (1H, cross + close beyond both, 1 ATR stop, 2R, 24 h, $0.30).
All 9 type combinations reported on 2019-2022 and 2023-2026, plus 15m for info."""
import numpy as np, pandas as pd
src=open('research/day06_three_ma_search.py').read().split('rows=[]')[0]; exec(src)
def ma2(kind,n):
    if kind=='M': return h1.c.ewm(alpha=1/n,adjust=False).mean().values   # SMMA / smoothed = Wilder RMA
    return M(kind,n)
L=M('S',200); out=[]
for fk in 'SEM':
    for sk in 'SEM':
        a=run(L,ma2(fk,15),ma2(sk,25),2019,2022); b=run(L,ma2(fk,15),ma2(sk,25),2023,2026); c=run(L,ma2(fk,15),ma2(sk,25),2019,2026)
        nm={'S':'SMA','E':'EMA','M':'SMMA'}
        out.append(dict(combo=f'{nm[fk]} 15 / {nm[sk]} 25',y19_22=score(a)[2],y23_26=score(b)[2],all_n=score(c)[0],all_win=score(c)[1],all_avgR=score(c)[2],all_t=score(c)[3]))
R=pd.DataFrame(out).sort_values('all_avgR',ascending=False); print(R.to_string(index=False)); R.to_csv('research/day06_naren_15_25_types.csv',index=False)
