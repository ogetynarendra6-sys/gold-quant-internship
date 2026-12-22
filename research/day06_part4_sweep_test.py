"""Part 4: previous-day high/low SWEEP AND RECLAIM entry on 5m. PRE-REGISTERED (committed before any run).

Rules (fixed before seeing results):
- Levels: previous server-day (MT5 day) high (PDH) and low (PDL).
- Entry window: 5m candles that CLOSE between 01:00 and 10:00 Mountain time.
- BUY signal: candle low < PDL and candle close > PDL (stops below PDL taken, price reclaims).
  SELL signal: candle high > PDH and close < PDH.
- First signal per side per day only.
- Entry = signal candle close (+ $0.30 spread cost per trade).
- Stop = candle low - $0.50 (buy) / candle high + $0.50 (sell). Skip if stop distance < $1.
- Target = 2 x stop distance. Exit at market at 14:00 MT if neither hit. Stop and target in same candle = loss.
- Variants (all logged): A = both sides, no filter; B = both sides, trade only in 1H EMA200 direction
  (last closed 1H candle); C = buys only, no filter.
- Design data 2019-2022. Pass mark: >= 100 trades and avg >= +0.10R.
- Exam data 2023-2026, run ONCE: pass if avg > 0R and t-stat > 1.5.
Usage: python3 day06_part4_sweep_test.py train|test
"""
import pandas as pd, numpy as np, sys
SPREAD=0.30; BUF=0.50
part=sys.argv[1]
df=pd.read_csv('/mnt/project-files/internship/data/XAUUSD_M5_2018-2026.csv',sep='\t')
srv=pd.to_datetime(df['<DATE>']+' '+df['<TIME>'])
mt=srv.dt.tz_localize('Europe/Athens',ambiguous='NaT',nonexistent='shift_forward').dt.tz_convert('America/Denver')
d=pd.DataFrame({'o':df['<OPEN>'].values,'h':df['<HIGH>'].values,'l':df['<LOW>'].values,'c':df['<CLOSE>'].values,
                'day':srv.dt.date.values,'t':(mt+pd.Timedelta('5min')).values})   # t = candle CLOSE time, MT
d=d.dropna(subset=['t']).reset_index(drop=True)
# 1H EMA200 on closed hours (MT), mapped to each 5m candle with no look-ahead
h=d.set_index('t').c.resample('1h',label='right',closed='right').last().dropna()
ema=h.ewm(span=200,adjust=False).mean()
d['ema']=pd.Series(ema.values,index=ema.index).reindex(d.t,method='ffill').values
d['h1c']=pd.Series(h.values,index=h.index).reindex(d.t,method='ffill').values
dd=d.groupby('day').agg(H=('h','max'),L=('l','min'))
dd['PDH']=dd.H.shift(1); dd['PDL']=dd.L.shift(1)
d=d.join(dd[['PDH','PDL']],on='day')
yr=pd.to_datetime(d.t).dt.year
d=d[(yr>=2019)&(yr<=2022)] if part=='train' else d[yr>=2023]
hr=pd.to_datetime(d.t).dt.hour+pd.to_datetime(d.t).dt.minute/60
d=d.assign(hr=hr.values)
trades=[]
for day,g in d.groupby('day'):
    g=g.reset_index(drop=True); done={1:False,-1:False}
    for i in range(len(g)):
        r=g.iloc[i]
        if not (1<=r.hr<=10) or np.isnan(r.PDH): continue
        for side in (1,-1):
            if done[side]: continue
            if side==1 and r.l<r.PDL and r.c>r.PDL: stop=r.l-BUF
            elif side==-1 and r.h>r.PDH and r.c<r.PDH: stop=r.h+BUF
            else: continue
            done[side]=True
            risk=abs(r.c-stop)
            if risk<1: continue
            tgt=r.c+side*2*risk; res=None
            for j in range(i+1,len(g)):
                q=g.iloc[j]
                hitS=(q.l<=stop) if side==1 else (q.h>=stop)
                hitT=(q.h>=tgt) if side==1 else (q.l<=tgt)
                if hitS: res=-1.0; break
                if hitT: res=2.0; break
                if q.hr>=14: res=side*(q.c-r.c)/risk; break
            if res is None: res=side*(g.c.iloc[-1]-r.c)/risk
            res-=SPREAD/risk
            trades.append(dict(t=r.t,side=side,R=res,risk=risk,withema=(np.sign(r.h1c-r.ema)==side),hr=r.hr))
T=pd.DataFrame(trades); T.to_csv(f'research/day06_part4_trades_{part}.csv',index=False)
def show(n,x):
    m=x.R.mean(); s=x.R.std(); tt=m/s*np.sqrt(len(x)) if len(x)>1 else 0
    print(f'{n:28s} trades {len(x):4d}  win {(x.R>0).mean()*100:5.1f}%  avg {m:+.3f}R  t {tt:+.2f}  avg stop ${x.risk.mean():.2f}')
print(part)
show('A both sides',T); show('B with EMA direction',T[T.withema]); show('C buys only',T[T.side==1])
show('  (info) sells only',T[T.side==-1]); show('  (info) against EMA',T[~T.withema])
