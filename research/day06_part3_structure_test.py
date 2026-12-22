import pandas as pd, numpy as np
o=pd.read_pickle('/tmp/h1.pkl'); o=o['2018-12-25':]
k=5
ph=(o.h==o.h.rolling(2*k+1,center=True).max()); pl=(o.l==o.l.rolling(2*k+1,center=True).min())
# confirmed k bars later -> no look-ahead
sh=o.h.where(ph).shift(k); sl=o.l.where(pl).shift(k)
lastH=sh.ffill(); prevH=sh.dropna().shift(1).reindex(o.index).ffill()
lastL=sl.ffill(); prevL=sl.dropna().shift(1).reindex(o.index).ffill()
upS=(lastH>prevH)&(lastL>prevL); dnS=(lastH<prevH)&(lastL<prevL)
o['f24']=o.c.shift(-24)-o.c
o=o['2019':]; upS=upS['2019':]; dnS=dnS['2019':]; ab=o.c>o.ema
def rep(n,m,d):
    f=o.f24[m].dropna(); print(f'{n:35s} hours {m.mean()*100:5.1f}%  goes that way {(np.sign(f)==d).mean()*100:5.1f}%  avg move in that dir ${(f*d).mean():6.2f}')
rep('all hours, buy',pd.Series(True,o.index),1)
rep('above EMA200, buy',ab,1); rep('below EMA200, sell',~ab,-1)
rep('HH+HL structure, buy',upS,1); rep('LH+LL structure, sell',dnS,-1)
rep('above EMA + HH/HL, buy',ab&upS,1); rep('below EMA + LH/LL, sell',~ab&dnS,-1)
