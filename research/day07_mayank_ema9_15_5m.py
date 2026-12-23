"""Test the indicators seen on a Trade Room (Mayank) screenshot: EMA 9 / EMA 15 on XAUUSD 5m.
Rules (pre-set, standard): long when EMA9 crosses above EMA15, short on cross below; enter at 5m close;
stop = 1 x ATR(14) of 5m, target 2R, max hold 24 h, stop first if both hit in one candle, $0.30 spread.
Variant B: same, but only with the 1H SMA200 trend (buy above, sell below)."""
import pandas as pd, numpy as np
d=pd.read_csv('/mnt/project-files/internship/data/XAUUSD_M5_2018-2026.csv',sep='\t')
d.columns=[c.strip('<>').lower() for c in d.columns]
t=pd.to_datetime(d.date+' '+d.time)+pd.Timedelta(minutes=5)
d.index=t; d=d[d.index>='2019-01-01']
c=d.close.values; h=d.high.values; l=d.low.values
e9=d.close.ewm(span=9,adjust=False).mean().values; e15=d.close.ewm(span=15,adjust=False).mean().values
pc=np.r_[c[0],c[:-1]]; tr=np.maximum(h-l,np.maximum(abs(h-pc),abs(l-pc))); atr=pd.Series(tr).rolling(14).mean().values
h1=d.close.resample('1h',label='right',closed='right').last().dropna(); s200=h1.rolling(200).mean()
trend=s200.reindex(d.index,method='ffill').values  # last completed 1H SMA200
up=e9>e15; xu=np.where(up[1:]&~up[:-1])[0]+1; xd=np.where(~up[1:]&up[:-1])[0]+1
def sim(i,side):
    r=atr[i]; e=c[i]
    if not r>0: return np.nan
    st,tg=(e-r,e+2*r) if side>0 else (e+r,e-2*r)
    for j in range(i+1,min(i+289,len(c))):
        if side>0:
            if l[j]<=st: return -1-0.3/r
            if h[j]>=tg: return 2-0.3/r
        else:
            if h[j]>=st: return -1-0.3/r
            if l[j]<=tg: return 2-0.3/r
    j=min(i+288,len(c)-1); return side*(c[j]-e)/r-0.3/r
rows=[(i,1,sim(i,1)) for i in xu]+[(i,-1,sim(i,-1)) for i in xd]
R=pd.DataFrame(rows,columns=['i','side','R']).dropna(); R['year']=d.index[R.i].year
R['with_trend']=np.where(R.side>0,c[R.i]>trend[R.i],c[R.i]<trend[R.i])
R['stop_$']=atr[R.i]
for name,x in [('A all crosses',R),('B with 1H SMA200',R[R.with_trend])]:
    print(name,'trades',len(x),'per day',round(len(x)/(8*260),1),'win%',round((x.R>0).mean()*100,1),'avgR',round(x.R.mean(),3),'avg stop $',round(x['stop_$'].mean(),2))
    print(x.groupby('year').R.mean().round(3).to_dict())
R.groupby('year').R.agg(['count','mean']).to_csv('research/day07_mayank_ema9_15_5m.csv')
