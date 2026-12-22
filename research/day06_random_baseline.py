import sys; sys.argv=['x','train']
src=open('research/day06_strategy_tournament.py').read().split('lo,hi=')[0]
exec(src)
import numpy as np
rng=np.random.default_rng(1); idx=m5['2019':'2022'].index
pick=idx[rng.choice(len(idx),1500,replace=False)]
for side in (1,-1):
    r=[sim(t,m5.c[t],side) for t in pick]; r=np.array([x for x in r if x is not None])
    print('random side',side,len(r),round(r.mean(),3),round((r>0).mean()*100,1))
