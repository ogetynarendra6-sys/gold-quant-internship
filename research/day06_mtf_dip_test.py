"""Multi-timeframe dip test (Naren's idea + Photon Trading style). PRE-REGISTERED (committed before any run).

Idea: 1H trend up, 15m trend up, 5m dips down for a while, then turns back up -> buy. Sell = mirror.
- 1H up:  last closed 1H close > 1H EMA200 and 1H EMA20 > EMA50.
- 15m up: last closed 15m close > 15m EMA50 and 15m EMA20 > EMA50.
- 5m dip: 5m EMA9 < EMA21 for at least 3 candles in a row (a pullback against the trend).
- Triggers (end of the dip):
    MA   = 5m EMA9 crosses back above EMA21 (Naren's "sell side then back to buy side").
    BOS  = Photon-style break of structure: first 5m close above the highest high of the previous 6 candles
           while the dip is active or on the candle the dip ends.
- Stops: WICK = lowest low of the dip - $0.50 (skip if < $1.50); ATR = 1 x 1H ATR(14).
- Targets: 2R and 3R (Photon uses fixed 3R). Max hold 24 h. Same-candle stop+target = loss. $0.30 spread per trade.
- One open trade at a time per variant. No trades with entry 15:00-17:00 MT (daily break).
- 8 variants (2 triggers x 2 stops x 2 targets), all reported.
- Period 1 = last 1 year (2025-12-18 to 2026-12-17), as Naren asked. Period 2 = 2019-01-01 to 2025-12-17, as a check.
  A variant "works" only if avg R > 0 in BOTH periods, with >= 100 trades in period 1.
"""
import pandas as pd, numpy as np, itertools
SPREAD=0.30
df=pd.read_csv('/mnt/project-files/internship/data/XAUUSD_M5_2018-2026.csv',sep='\t')
srv=pd.to_datetime(df['<DATE>']+' '+df['<TIME>'])
mt=srv.dt.tz_localize('Europe/Athens',ambiguous='NaT',nonexistent='shift_forward').dt.tz_convert('America/Denver')
m5=pd.DataFrame({'o':df['<OPEN>'].values,'h':df['<HIGH>'].values,'l':df['<LOW>'].values,'c':df['<CLOSE>'].values},index=mt+pd.Timedelta('5min'))
m5=m5[m5.index.notna()]; m5=m5[~m5.index.duplicated()]
agg={'o':'first','h':'max','l':'min','c':'last'}
def tf(rule):
    x=m5.resample(rule,label='right',closed='right').agg(agg).dropna()
    x['e20']=x.c.ewm(span=20,adjust=False).mean(); x['e50']=x.c.ewm(span=50,adjust=False).mean(); x['e200']=x.c.ewm(span=200,adjust=False).mean()
    return x
h1=tf('1h'); q=tf('15min')
tr=pd.concat([h1.h-h1.l,(h1.h-h1.c.shift()).abs(),(h1.l-h1.c.shift()).abs()],axis=1).max(axis=1); h1['atr']=tr.rolling(14).mean()
h1['tr']=np.where((h1.c>h1.e200)&(h1.e20>h1.e50),1,np.where((h1.c<h1.e200)&(h1.e20<h1.e50),-1,0))
q['tr']=np.where((q.c>q.e50)&(q.e20>q.e50),1,np.where((q.c<q.e50)&(q.e20<q.e50),-1,0))
d=m5.copy()
d['h1']=h1.tr.reindex(d.index,method='ffill'); d['q']=q.tr.reindex(d.index,method='ffill'); d['atr']=h1.atr.reindex(d.index,method='ffill')
d['e9']=d.c.ewm(span=9,adjust=False).mean(); d['e21']=d.c.ewm(span=21,adjust=False).mean()
O=d.o.values;H=d.h.values;L=d.l.values;C=d.c.values;E9=d.e9.values;E21=d.e21.values;A=d.atr.values
TR1=d.h1.fillna(0).values;TRQ=d.q.fillna(0).values; HR=d.index.hour.values; T=d.index
def run(trig,stopk,tgtR,lo,hi):
    i_lo=T.searchsorted(pd.Timestamp(lo,tz='America/Denver')); i_hi=T.searchsorted(pd.Timestamp(hi,tz='America/Denver'))
    out=[]; i=max(i_lo,30); n=i_hi
    run_={1:0,-1:0}; dipx={1:np.inf,-1:-np.inf}
    while i<n:
        for s in (1,-1):
            against=(E9[i]<E21[i]) if s==1 else (E9[i]>E21[i])
            if against:
                run_[s]+=1; dipx[s]=min(dipx[s],L[i]) if s==1 else max(dipx[s],H[i])
            ended=(not against) and run_[s]>0
            fired=False
            if run_[s]>=3 or (ended and run_[s]>=3):
                if trig=='MA': fired= ended and run_[s]>=3
                else:
                    ref=H[i-6:i].max() if s==1 else L[i-6:i].min()
                    fired= (C[i]>ref) if s==1 else (C[i]<ref)
            if fired and TR1[i]==s and TRQ[i]==s and not (15<=HR[i]<17) and A[i]>0:
                risk=(C[i]-(dipx[s]-0.5)) if s==1 else ((dipx[s]+0.5)-C[i])
                if stopk=='ATR': risk=A[i]
                if stopk=='ATR' or risk>=1.5:
                    stop=C[i]-s*risk; tgt=C[i]+s*tgtR*risk; r=None; j=i+1; jmax=min(i+288,len(C)-1)
                    while j<=jmax:
                        if (L[j]<=stop) if s==1 else (H[j]>=stop): r=-1.0; break
                        if (H[j]>=tgt) if s==1 else (L[j]<=tgt): r=float(tgtR); break
                        j+=1
                    if r is None: j=jmax; r=s*(C[j]-C[i])/risk
                    out.append((T[i],s,r-SPREAD/risk,risk))
                    run_={1:0,-1:0}; dipx={1:np.inf,-1:-np.inf}; i=j; break
            if not against: run_[s]=0; dipx[s]=np.inf if s==1 else -np.inf
        i+=1
    return pd.DataFrame(out,columns=['t','side','R','risk'])
def sc(x):
    if len(x)<2: return dict(n=len(x),win=np.nan,avgR=np.nan,t=np.nan)
    return dict(n=len(x),win=round((x.R>0).mean()*100,1),avgR=round(x.R.mean(),3),t=round(x.R.mean()/x.R.std()*np.sqrt(len(x)),2))
rows=[]
for trig,stopk,tg in itertools.product(['MA','BOS'],['WICK','ATR'],[2,3]):
    a=run(trig,stopk,tg,'2025-12-18','2026-12-18'); b=run(trig,stopk,tg,'2019-01-01','2025-12-18')
    a.to_csv(f'research/day06_mtf_dip_trades_{trig}_{stopk}_{tg}R_lastyear.csv',index=False)
    ra=sc(a); rb=sc(b); buys=sc(a[a.side==1]); sells=sc(a[a.side==-1])
    rows.append(dict(variant=f'{trig}+{stopk} stop+{tg}R',last1y_n=ra['n'],last1y_win=ra['win'],last1y_avgR=ra['avgR'],last1y_t=ra['t'],
        buys_avgR=buys['avgR'],sells_avgR=sells['avgR'],stop_avg=round(a.risk.mean(),2) if len(a) else np.nan,
        prev7y_n=rb['n'],prev7y_avgR=rb['avgR'],prev7y_t=rb['t'],works=(ra['n']>=100 and ra['avgR']>0 and rb['avgR']>0)))
R=pd.DataFrame(rows); print(R.to_string(index=False)); R.to_csv('research/day06_mtf_dip_results.csv',index=False)
