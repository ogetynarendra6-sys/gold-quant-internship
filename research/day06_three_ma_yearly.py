"""Year-by-year and neighbour check for the design winner SMA100 + EMA20/SMA50 (no new picking)."""
import sys, numpy as np
src=open('research/day06_three_ma_search.py').read().split('rows=[]')[0]; exec(src)
for name,L,F,S in [('SMA100 + EMA20/SMA50',M('S',100),M('E',20),M('S',50)),('SMA100 + SMA20/SMA50',M('S',100),M('S',20),M('S',50)),
                   ('EMA100 + EMA20/SMA50',M('E',100),M('E',20),M('S',50)),('SMA200 + EMA20/SMA50',M('S',200),M('E',20),M('S',50)),('EMA200 + SMA20/SMA50 (v1 lines)',M('E',200),M('S',20),M('S',50))]:
    ys=[f'{y}:{score(run(L,F,S,y,y))[2]:+.2f}' for y in range(2019,2027)]
    a=run(L,F,S,2019,2026); print(f'{name:32s} all {score(a)}  ', ' '.join(ys))
