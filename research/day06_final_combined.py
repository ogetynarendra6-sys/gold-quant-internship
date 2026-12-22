"""Final combined system, tested as ONE system. PRE-REGISTERED (committed before any run), run once.
1H setup: close > SMA100, EMA20 crosses above SMA50, and a 1H close above both (cross candle or next 3) -> buy setup (mirror sell).
After a setup, for up to 8 hours: take the FIRST 5m entry where
  15m check: 15m close > 15m EMA50 and EMA20 > EMA50 (mirror),
  1H close still > SMA100 (mirror),
  5m: EMA9 < EMA21 for >= 3 candles, then EMA9 crosses back above EMA21 -> enter at that 5m close.
Stop 1 x 1H ATR(14), target 2R, max hold 24 h, $0.30 spread, same-candle = loss, one trade per setup. No entries 15:00-17:00 MT.
Report: avg R, trades per month, share of trades with stop > $20 (0.01 lot would risk more than 1% of $2,000).
Periods: 2019-01-01 to 2025-12-17 and last 1 year 2025-12-18 to 2026-12-17.
"""
import pandas as pd, numpy as np
SPREAD=0.30
df=pd.read_csv('/mnt/project-files/internship/data/XAUUSD_M5_2018-2026.csv',sep='\t')
srv=pd.to_datetime(df['<DATE>']+' '+df['<TIME>'])
mt=srv.dt.tz_localize('Europe/Athens',ambiguous='NaT',nonexistent='shift_forward').dt.tz_convert('America/Denver')
m5=pd.DataFrame({'o':df['<OPEN>'].values,'h':df['<HIGH>'].values,'l':df['<LOW>'].values,'c':df['<CLOSE>'].values},index=mt+pd.Timedelta('5min'))
m5=m5[m5.index.notna()]; m5=m5[~m5.index.duplicated()]
agg={'o':'first','h':'max','l':'min','c':'last'}
h1=m5.resample('1h',label='right',closed='right').agg(agg).dropna(); q=m5.resample('15min',label='right',closed='right').agg(agg).dropna()
tr=pd.concat([h1.h-h1.l,(h1.h-h1.c.shift()).abs(),(h1.l-h1.c.shift()).abs()],axis=1).max(axis=1); h1['atr']=tr.rolling(14).mean()
h1['s100']=h1.c.rolling(100).mean(); h1['e20']=h1.c.ewm(span=20,adjust=False).mean(); h1['s50']=h1.c.rolling(50).mean()
q['e20']=q.c.ewm(span=20,adjust=False).mean(); q['e50']=q.c.ewm(span=50,adjust=False).mean()
q['ok']=np.where((q.c>q.e50)&(q.e20>q.e50),1,np.where((q.c<q.e50)&(q.e20<q.e50),-1,0))
# 1H setups
C1=h1.c.values;F=h1.e20.values;S=h1.s50.values;Lg=h1.s100.values; up=F>S; setups=[]
for i in range(1,len(C1)):
    s=1 if (up[i] and not up[i-1]) else (-1 if (not up[i] and up[i-1]) else 0)
    if not s: continue
    for k in range(i,min(i+4,len(C1))):
        if (F[k]>S[k])!=(s==1): break
        if s*(C1[k]-F[k])>0 and s*(C1[k]-S[k])>0:
            if s*(C1[k]-Lg[k])>0: setups.append((h1.index[k],s))
            break
d=m5.copy(); d['e9']=d.c.ewm(span=9,adjust=False).mean(); d['e21']=d.c.ewm(span=21,adjust=False).mean()
d['q']=q.ok.reindex(d.index,method='ffill').fillna(0); d['atr']=h1.atr.reindex(d.index,method='ffill'); d['side100']=np.sign(h1.c-h1.s100).reindex(d.index,method='ffill').fillna(0)
T=d.index;C=d.c.values;H=d.h.values;L=d.l.values;E9=d.e9.values;E21=d.e21.values;Q=d.q.values;A=d.atr.values;SD=d.side100.values;HR=T.hour.values
out=[]; busy=-1
for t0,s in setups:
    i=T.searchsorted(t0,'right'); iend=T.searchsorted(t0+pd.Timedelta('8h'),'right')
    if i<=busy: continue
    run=0; done=False
    for k in range(max(i-30,1),iend):
        against=(E9[k]<E21[k]) if s==1 else (E9[k]>E21[k])
        if against: run+=1; continue
        ended=run>=3; run=0
        if k<i or not ended: continue
        if Q[k]==s and SD[k]==s and not (15<=HR[k]<17) and A[k]>0:
            risk=A[k]; stop=C[k]-s*risk; tgt=C[k]+2*s*risk; r=None; j=k+1; jm=min(k+288,len(C)-1)
            while j<=jm:
                if (L[j]<=stop) if s==1 else (H[j]>=stop): r=-1.0; break
                if (H[j]>=tgt) if s==1 else (L[j]<=tgt): r=2.0; break
                j+=1
            if r is None: j=jm; r=s*(C[j]-C[k])/risk
            out.append((T[k],s,r-SPREAD/risk,risk)); busy=j; break
X=pd.DataFrame(out,columns=['t','side','R','risk']); X.to_csv('research/day06_final_combined_trades.csv',index=False)
for name,lo,hi,months in [('2019 to Dec 2025','2019-01-01','2025-12-18',83.5),('last 1 year','2025-12-18','2026-12-18',12)]:
    x=X[(X.t>=pd.Timestamp(lo,tz='America/Denver'))&(X.t<pd.Timestamp(hi,tz='America/Denver'))]
    m=x.R.mean(); t=m/x.R.std()*np.sqrt(len(x))
    print(f'{name:18s} trades {len(x)} ({len(x)/months:.1f}/month) win {(x.R>0).mean()*100:.1f}% avg {m:+.3f}R t {t:+.2f} buys {x[x.side==1].R.mean():+.3f} sells {x[x.side==-1].R.mean():+.3f} stop avg ${x.risk.mean():.1f} stop>$20 {(x.risk>20).mean()*100:.0f}%')
