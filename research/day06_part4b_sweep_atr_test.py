"""Part 4b: previous-day high/low SWEEP AND RECLAIM on 15m with 1H ATR stop. PRE-REGISTERED (committed before any run).

Changes from Part 4 (which failed with $2 stops): signal candle is 15m, stop is wide, hold is longer.
Rules (fixed before seeing results):
- Levels: previous server-day (MT5 day) high (PDH) and low (PDL).
- Entry window: 15m candles that CLOSE between 01:00 and 10:00 Mountain time.
- BUY: 15m low < PDL and 15m close > PDL. SELL: 15m high > PDH and close < PDH. First signal per side per day.
- Entry = 15m close (+ $0.30 spread cost).
- Stop distance = max(1H ATR(14) of last closed hour, distance to wick + $0.50).
- Target = 2 x stop distance. Max hold 24 hours, exits checked on 5m candles. Stop and target in same 5m candle = loss.
- Variants (all logged): A both sides; B only in 1H EMA200 direction; C buys only.
- Design data 2019-2022. Pass mark: >= 100 trades and avg >= +0.10R.
- Exam 2023-2026 run ONCE, only for variants that pass: pass if avg > 0R and t > 1.5.
Usage: python3 day06_part4b_sweep_atr_test.py train|test
"""
import pandas as pd, numpy as np, sys
SPREAD=0.30; BUF=0.50; part=sys.argv[1]
df=pd.read_csv('/mnt/project-files/internship/data/XAUUSD_M5_2018-2026.csv',sep='\t')
srv=pd.to_datetime(df['<DATE>']+' '+df['<TIME>'])
mt=srv.dt.tz_localize('Europe/Athens',ambiguous='NaT',nonexistent='shift_forward').dt.tz_convert('America/Denver')
m5=pd.DataFrame({'o':df['<OPEN>'].values,'h':df['<HIGH>'].values,'l':df['<LOW>'].values,'c':df['<CLOSE>'].values,'day':srv.dt.date.values},index=mt+pd.Timedelta('5min'))
m5=m5[m5.index.notna()]
agg={'o':'first','h':'max','l':'min','c':'last','day':'last'}
m15=m5.resample('15min',label='right',closed='right').agg(agg).dropna()
h1=m5.resample('1h',label='right',closed='right').agg(agg).dropna()
tr=pd.concat([h1.h-h1.l,(h1.h-h1.c.shift()).abs(),(h1.l-h1.c.shift()).abs()],axis=1).max(axis=1)
h1['atr']=tr.rolling(14).mean(); h1['ema']=h1.c.ewm(span=200,adjust=False).mean()
m15['atr']=h1.atr.reindex(m15.index,method='ffill'); m15['ema']=h1.ema.reindex(m15.index,method='ffill'); m15['h1c']=h1.c.reindex(m15.index,method='ffill')
dd=m5.groupby('day').agg(H=('h','max'),L=('l','min')); dd['PDH']=dd.H.shift(); dd['PDL']=dd.L.shift()
m15=m15.join(dd[['PDH','PDL']],on='day')
yr=m15.index.year
m15=m15[(yr>=2019)&(yr<=2022)] if part=='train' else m15[yr>=2023]
hr=m15.index.hour+m15.index.minute/60
m15=m15[(hr>=1)&(hr<=10)]
T5=m5.index.values; H5=m5.h.values; L5=m5.l.values; C5=m5.c.values
trades=[]; done=set()
for t,r in m15.iterrows():
    if np.isnan(r.PDH) or np.isnan(r.atr): continue
    for side in (1,-1):
        if (r.day,side) in done: continue
        if side==1 and r.l<r.PDL and r.c>r.PDL: wick=r.c-(r.l-BUF)
        elif side==-1 and r.h>r.PDH and r.c<r.PDH: wick=(r.h+BUF)-r.c
        else: continue
        done.add((r.day,side))
        risk=max(r.atr,wick); stop=r.c-side*risk; tgt=r.c+side*2*risk
        i0=np.searchsorted(T5,t.tz_convert('UTC').tz_localize(None).to_datetime64(),side='right'); i1=np.searchsorted(T5,(t+pd.Timedelta('24h')).tz_convert('UTC').tz_localize(None).to_datetime64(),side='right')
        res=None
        for j in range(i0,i1):
            hitS=(L5[j]<=stop) if side==1 else (H5[j]>=stop); hitT=(H5[j]>=tgt) if side==1 else (L5[j]<=tgt)
            if hitS: res=-1.0; break
            if hitT: res=2.0; break
        if res is None: res=side*(C5[i1-1]-r.c)/risk
        trades.append(dict(t=t,side=side,R=res-SPREAD/risk,risk=risk,withema=(np.sign(r.h1c-r.ema)==side)))
T=pd.DataFrame(trades); T.to_csv(f'research/day06_part4b_trades_{part}.csv',index=False)
def show(n,x):
    m=x.R.mean(); tt=m/x.R.std()*np.sqrt(len(x))
    print(f'{n:28s} trades {len(x):4d}  win {(x.R>0).mean()*100:5.1f}%  avg {m:+.3f}R  t {tt:+.2f}  avg stop ${x.risk.mean():.2f}')
print(part); show('A both sides',T); show('B with EMA direction',T[T.withema]); show('C buys only',T[T.side==1])
show('  (info) sells only',T[T.side==-1]); show('  (info) against EMA',T[~T.withema])
