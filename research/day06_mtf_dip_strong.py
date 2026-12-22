"""Strong-trend filter on the multi-timeframe dip setup. PRE-REGISTERED (committed before any run).
Base setups (from day06_mtf_dip_test.py, unchanged): MA flip + 1H ATR stop + 2R, and BOS + 1H ATR stop + 2R.
Strong-trend filters (trade only if, at entry, in the trade's direction):
  SLOPE: 1H EMA50 moved >= 1 x 1H ATR over the last 24 hours.
  ADX:   1H ADX(14) >= 25 (classic Wilder strong-trend level).
4 variants. Works = avg R > 0 in BOTH last 1 year (>= 50 trades) and previous 7 years (>= 200 trades).
"""
import pandas as pd, numpy as np, itertools, sys
src=open('research/day06_mtf_dip_test.py').read().split('def sc(x):')[0]
src=src.replace("def run(trig,stopk,tgtR,lo,hi):","FILT=None\ndef run(trig,stopk,tgtR,lo,hi):").replace("and A[i]>0:","and A[i]>0 and (FILT is None or FILT[i]==s):")
exec(src)
# 1H strength measures
e50=h1.e50; slope=(e50-e50.shift(24))/h1.atr
up=h1.h.diff(); dn=-h1.l.diff()
pdm=np.where((up>dn)&(up>0),up,0.0); mdm=np.where((dn>up)&(dn>0),dn,0.0)
trw=tr.ewm(alpha=1/14,adjust=False).mean()
pdi=100*pd.Series(pdm,h1.index).ewm(alpha=1/14,adjust=False).mean()/trw; mdi=100*pd.Series(mdm,h1.index).ewm(alpha=1/14,adjust=False).mean()/trw
adx=(100*(pdi-mdi).abs()/(pdi+mdi)).ewm(alpha=1/14,adjust=False).mean()
fs=pd.Series(np.where(slope>=1,1,np.where(slope<=-1,-1,0)),h1.index)
fa=pd.Series(np.where((adx>=25)&(pdi>mdi),1,np.where((adx>=25)&(mdi>pdi),-1,0)),h1.index)
def sc(x):
    if len(x)<2: return (len(x),np.nan,np.nan,np.nan)
    return (len(x),round((x.R>0).mean()*100,1),round(x.R.mean(),3),round(x.R.mean()/x.R.std()*np.sqrt(len(x)),2))
rows=[]
for fname,fser in [('none',None),('SLOPE',fs),('ADX',fa)]:
    FILT=None if fser is None else fser.reindex(d.index,method='ffill').fillna(0).values
    for trig in ['MA','BOS']:
        a=run(trig,'ATR',2,'2025-12-18','2026-12-18'); b=run(trig,'ATR',2,'2019-01-01','2025-12-18')
        A_=sc(a);B_=sc(b);bu=sc(a[a.side==1]);se=sc(a[a.side==-1]);bb=sc(b[b.side==1]);bs=sc(b[b.side==-1])
        rows.append(dict(filter=fname,trigger=trig,last1y_n=A_[0],last1y_win=A_[1],last1y_avgR=A_[2],last1y_t=A_[3],ly_buys=bu[2],ly_sells=se[2],
                         prev7y_n=B_[0],prev7y_avgR=B_[2],prev7y_t=B_[3],p7_buys=bb[2],p7_sells=bs[2],
                         works=(fname!='none' and A_[0]>=50 and B_[0]>=200 and A_[2]>0 and B_[2]>0)))
        if fname!='none': b.to_csv(f'research/day06_mtf_strong_trades_{fname}_{trig}_prev7y.csv',index=False); a.to_csv(f'research/day06_mtf_strong_trades_{fname}_{trig}_last1y.csv',index=False)
R=pd.DataFrame(rows); print(R.to_string(index=False)); R.to_csv('research/day06_mtf_dip_strong_results.csv',index=False)
