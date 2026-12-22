"""Strategy tournament: 6 gold ideas, PRE-REGISTERED (committed before any run).

Common rules for every idea:
- Entry at the close of the signal candle, + $0.30 spread cost.
- Stop = 1 x 1H ATR(14) (last closed hour), target = 2 x stop, max hold 24 h, exits checked on 5m candles,
  stop and target in the same 5m candle = loss. One trade per idea per side per day.
- Each idea is scored two ways: BOTH sides, and BUYS ONLY (gold rose 2019-2026). 12 variants in total.
- Design data 2019-2022. Pass mark: >= 100 trades and avg >= +0.10R.
- Exam 2023-2026 run ONCE, only for variants that pass. Because 12 variants were tried,
  exam pass = avg > 0R AND t-stat > 2.0 (stricter than one test).
Times are Mountain time, candle close times.

Ideas:
1 NEWS_GO:   5m candle closing 06:35 moves >= 0.25% (open to close). At the 06:45 5m close, enter in that direction.
2 NEWS_FADE: same trigger, enter AGAINST the 06:35 move at 06:45.
3 ASIA_BREAK: Asia range = high/low of 5m candles closing 17:05-01:00. First 15m close above/below range
              between 01:15 and 05:00 -> enter in break direction.
4 ASIA_FAKE: first 15m close beyond the Asia range (01:15-05:00), then a later 15m close back inside the range
             before 06:00 -> enter back toward the range (against the break).
5 NY_MOMO:   move from 06:30 to 07:30 (1H) >= 0.5 x 1H ATR -> enter at 07:30 in that direction.
6 EMA50_PULL: 1H close > EMA200 and EMA50 > EMA200, and 1H low <= EMA50 < 1H close -> buy at that 1H close
              (mirror for sells). Any hour.
Usage: python3 day06_strategy_tournament.py train|test [variant names for test]
"""
import pandas as pd, numpy as np, sys
SPREAD=0.30; part=sys.argv[1]
df=pd.read_csv('/mnt/project-files/internship/data/XAUUSD_M5_2018-2026.csv',sep='\t')
srv=pd.to_datetime(df['<DATE>']+' '+df['<TIME>'])
mt=srv.dt.tz_localize('Europe/Athens',ambiguous='NaT',nonexistent='shift_forward').dt.tz_convert('America/Denver')
m5=pd.DataFrame({'o':df['<OPEN>'].values,'h':df['<HIGH>'].values,'l':df['<LOW>'].values,'c':df['<CLOSE>'].values},index=mt+pd.Timedelta('5min'))
m5=m5[m5.index.notna()]; m5=m5[~m5.index.duplicated()]
agg={'o':'first','h':'max','l':'min','c':'last'}
h1=m5.resample('1h',label='right',closed='right').agg(agg).dropna()
tr=pd.concat([h1.h-h1.l,(h1.h-h1.c.shift()).abs(),(h1.l-h1.c.shift()).abs()],axis=1).max(axis=1)
h1['atr']=tr.rolling(14).mean(); h1['e200']=h1.c.ewm(span=200,adjust=False).mean(); h1['e50']=h1.c.ewm(span=50,adjust=False).mean()
m15=m5.resample('15min',label='right',closed='right').agg(agg).dropna()
atr_at=lambda t: h1.atr.asof(t)
U=lambda t: t.tz_convert('UTC').tz_localize(None).to_datetime64()
T5=m5.index.tz_convert('UTC').tz_localize(None).values; H5=m5.h.values; L5=m5.l.values; C5=m5.c.values
def sim(t,price,side):
    risk=atr_at(t)
    if not risk>0: return None
    stop=price-side*risk; tgt=price+side*2*risk
    i0=np.searchsorted(T5,U(t),side='right'); i1=np.searchsorted(T5,U(t+pd.Timedelta('24h')),side='right')
    for j in range(i0,i1):
        if (L5[j]<=stop) if side==1 else (H5[j]>=stop): return -1-SPREAD/risk
        if (H5[j]>=tgt) if side==1 else (L5[j]<=tgt): return 2-SPREAD/risk
    return side*(C5[i1-1]-price)/risk-SPREAD/risk
lo,hi=('2019-01-01','2022-12-31') if part=='train' else ('2023-01-01','2026-12-31')
sig=[]  # (idea, time, price, side)
m5p=m5[lo:hi]; m15p=m15[lo:hi]; h1p=h1[lo:hi]
# 1,2 news
for d,g in m5p.groupby(m5p.index.date):
    a=g[(g.index.hour==6)&(g.index.minute==35)]; b=g[(g.index.hour==6)&(g.index.minute==45)]
    if len(a) and len(b):
        mv=(a.c.iloc[0]-a.o.iloc[0])/a.o.iloc[0]*100
        if abs(mv)>=0.25:
            s=int(np.sign(mv)); sig.append(('NEWS_GO',b.index[0],b.c.iloc[0],s)); sig.append(('NEWS_FADE',b.index[0],b.c.iloc[0],-s))
# 3,4 asia
for d in pd.date_range(lo,hi,freq='D',tz='America/Denver'):
    asia=m5p[(m5p.index>d-pd.Timedelta('7h'))&(m5p.index<=d+pd.Timedelta('1h'))]
    if len(asia)<60: continue
    AH,AL=asia.h.max(),asia.l.min()
    q=m15p[(m15p.index>=d+pd.Timedelta('75min'))&(m15p.index<=d+pd.Timedelta('5h'))]
    br=q[(q.c>AH)|(q.c<AL)]
    if not len(br): continue
    t0=br.index[0]; s=1 if br.c.iloc[0]>AH else -1
    sig.append(('ASIA_BREAK',t0,br.c.iloc[0],s))
    after=m15p[(m15p.index>t0)&(m15p.index<=d+pd.Timedelta('6h'))]
    back=after[(after.c<AH)&(after.c>AL)]
    if len(back): sig.append(('ASIA_FAKE',back.index[0],back.c.iloc[0],-s))
# 5 NY momentum
for d,g in h1p.groupby(h1p.index.date):
    a=g[(g.index.hour==7)&(g.index.minute==0)]
    x=m5p[(m5p.index.date==d)] if False else None
for d in pd.date_range(lo,hi,freq='D',tz='America/Denver'):
    t630=d+pd.Timedelta('6h30min'); t730=d+pd.Timedelta('7h30min')
    if t630 in m5p.index and t730 in m5p.index:
        p0=m5p.c[t630]; p1=m5p.c[t730]; a=atr_at(t630)
        if a>0 and abs(p1-p0)>=0.5*a: sig.append(('NY_MOMO',t730,p1,int(np.sign(p1-p0))))
# 6 EMA50 pullback
b=h1p[(h1p.c>h1p.e200)&(h1p.e50>h1p.e200)&(h1p.l<=h1p.e50)&(h1p.c>h1p.e50)]
s_=h1p[(h1p.c<h1p.e200)&(h1p.e50<h1p.e200)&(h1p.h>=h1p.e50)&(h1p.c<h1p.e50)]
sig+= [('EMA50_PULL',t,r.c,1) for t,r in b.iterrows()]+[('EMA50_PULL',t,r.c,-1) for t,r in s_.iterrows()]
S=pd.DataFrame(sig,columns=['idea','t','price','side'])
S['day']=S.t.apply(lambda x:x.date()); S=S.drop_duplicates(['idea','day','side'])
S['R']=[sim(t,p,s) for t,p,s in zip(S.t,S.price,S.side)]; S=S.dropna()
S.to_csv(f'research/day06_tournament_trades_{part}.csv',index=False)
rows=[]
for idea,g in S.groupby('idea'):
    for v,x in [('both',g),('buys',g[g.side==1])]:
        m=x.R.mean(); t=m/x.R.std()*np.sqrt(len(x)) if len(x)>1 else 0
        rows.append(dict(variant=f'{idea}:{v}',trades=len(x),win=round((x.R>0).mean()*100,1),avgR=round(m,3),t=round(t,2),
                         passed=(len(x)>=100 and m>=0.10) if part=='train' else (m>0 and t>2.0)))
R=pd.DataFrame(rows); print(part); print(R.to_string(index=False)); R.to_csv(f'research/day06_tournament_{part}.csv',index=False)
