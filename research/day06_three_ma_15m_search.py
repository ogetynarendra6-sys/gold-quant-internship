"""Three-line MA search on 15m gold. PRE-REGISTERED (committed before any run).
Same rules and grid as day06_three_ma_search.py, but every line, cross and entry is on 15m candles.
Stop stays 1 x 1H ATR(14) (5m tests showed small stops are eaten by the spread). Also run with $0.15 spread for info.
System (Naren's ask): 1 long line for direction + 2 lines whose cross is the confirmation.
BUY: close > long line, fast crosses above slow, and a 1H close above both fast and slow
     (on the cross candle or within the next 3 candles). SELL = mirror.
Entry at that 1H close, + $0.30 spread. Stop 1 x 1H ATR(14), target 2R, max hold 24 h on 5m candles,
same-candle stop+target = loss. One open trade at a time.
Grid (96): long line EMA/SMA 100/200 (4) x pairs (10,20),(10,30),(15,25),(20,50),(20,100),(50,100) (6)
           x types SMA/SMA, EMA/EMA, SMA fast + EMA slow, EMA fast + SMA slow (4).
Design 2019-2022: rank by avg R (>= 100 trades). The #1 config is run ONCE on 2023-2026 (exam);
the top 10 are also shown on the exam for honesty. Exam pass for #1: avg > 0R and t > 2.0.
"""
import pandas as pd, numpy as np, itertools
import sys
SPREAD=float(sys.argv[1]) if len(sys.argv)>1 else 0.30
df=pd.read_csv('/mnt/project-files/internship/data/XAUUSD_M5_2018-2026.csv',sep='\t')
srv=pd.to_datetime(df['<DATE>']+' '+df['<TIME>'])
mt=srv.dt.tz_localize('Europe/Athens',ambiguous='NaT',nonexistent='shift_forward').dt.tz_convert('America/Denver')
m5=pd.DataFrame({'o':df['<OPEN>'].values,'h':df['<HIGH>'].values,'l':df['<LOW>'].values,'c':df['<CLOSE>'].values},index=mt+pd.Timedelta('5min'))
m5=m5[m5.index.notna()]; m5=m5[~m5.index.duplicated()]
hh=m5.resample('1h',label='right',closed='right').agg({'o':'first','h':'max','l':'min','c':'last'}).dropna()
tr=pd.concat([hh.h-hh.l,(hh.h-hh.c.shift()).abs(),(hh.l-hh.c.shift()).abs()],axis=1).max(axis=1)
h1=m5.resample('15min',label='right',closed='right').agg({'o':'first','h':'max','l':'min','c':'last'}).dropna()
atr=tr.rolling(14).mean().reindex(h1.index,method='ffill').values; C=h1.c.values; T1=h1.index.tz_convert('UTC').tz_localize(None).values
T5=m5.index.tz_convert('UTC').tz_localize(None).values; H5=m5.h.values; L5=m5.l.values; C5=m5.c.values
ma=lambda kind,n: (h1.c.ewm(span=n,adjust=False).mean() if kind=='E' else h1.c.rolling(n).mean()).values
yr=h1.index.year.values
def run(L,F,S,lo,hi):
    out=[]; busy=np.datetime64('1970-01-01'); n=len(C)
    up=F>S; cross=np.zeros(n,int); cross[1:]=np.where(up[1:]&~up[:-1],1,np.where(~up[1:]&up[:-1],-1,0))
    for i in np.nonzero(cross)[0]:
        s=cross[i]
        for k in range(i,min(i+4,n)):
            if (F[k]>S[k])!=(s==1): break
            if s*(C[k]-F[k])>0 and s*(C[k]-S[k])>0:
                if s*(C[k]-L[k])>0 and lo<=yr[k]<=hi and T1[k]>=busy and atr[k]>0:
                    risk=atr[k]; stop=C[k]-s*risk; tgt=C[k]+2*s*risk
                    i0=np.searchsorted(T5,T1[k],'right'); i1=np.searchsorted(T5,T1[k]+np.timedelta64(24,'h'),'right'); r=None
                    for j in range(i0,i1):
                        if (L5[j]<=stop) if s==1 else (H5[j]>=stop): r=-1.0; busy=T5[j]; break
                        if (H5[j]>=tgt) if s==1 else (L5[j]<=tgt): r=2.0; busy=T5[j]; break
                    if r is None: r=s*(C5[i1-1]-C[k])/risk; busy=T5[i1-1]
                    out.append((r-SPREAD/risk,s))
                break
    return np.array(out) if out else np.zeros((0,2))
def score(a):
    if len(a)<2: return len(a),np.nan,np.nan,np.nan
    m=a[:,0].mean(); return len(a),round((a[:,0]>0).mean()*100,1),round(m,3),round(m/a[:,0].std()*np.sqrt(len(a)),2)
cache={}
def M(k,n):
    if (k,n) not in cache: cache[(k,n)]=ma(k,n)
    return cache[(k,n)]
rows=[]
for (lk,ln),(f,s),(fk,sk) in itertools.product([('E',100),('E',200),('S',100),('S',200)],[(10,20),(10,30),(15,25),(20,50),(20,100),(50,100)],[('S','S'),('E','E'),('S','E'),('E','S')]):
    a=run(M(lk,ln),M(fk,f),M(sk,s),2019,2022); n,w,m,t=score(a)
    rows.append(dict(cfg=f'{lk}MA{ln} + {fk}MA{f}/{sk}MA{s}',L=(lk,ln),FS=(fk,f,sk,s),trades=n,win=w,avgR=m,t=t))
R=pd.DataFrame(rows).sort_values('avgR',ascending=False)
R0=R[R.trades>=100]
print('DESIGN 2019-2022: positive configs',(R0.avgR>0).sum(),'of',len(R0)); print(R0.head(10)[['cfg','trades','win','avgR','t']].to_string(index=False))
ex=[]
for _,r in R0.head(10).iterrows():
    a=run(M(*r.L),M(r.FS[0],r.FS[1]),M(r.FS[2],r.FS[3]),2023,2026); n,w,m,t=score(a); ex.append(dict(cfg=r.cfg,design_avgR=r.avgR,exam_trades=n,exam_win=w,exam_avgR=m,exam_t=t))
E=pd.DataFrame(ex); print('\nEXAM 2023-2026 (run once)'); print(E.to_string(index=False))
v1=run(M('E',200),M('S',20),M('S',50),2019,2022); v1e=run(M('E',200),M('S',20),M('S',50),2023,2026)
print('\nEMA200 + SMA20/SMA50 design',score(v1),'exam',score(v1e))
R.drop(columns=['L','FS']).to_csv('research/day06_three_ma_15m_design.csv',index=False); E.to_csv('research/day06_three_ma_15m_exam.csv',index=False)
