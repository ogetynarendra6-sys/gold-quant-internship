"""Anna's 4 pillars test: levels + support/resistance + liquidity sweep + price action.
PRE-REGISTERED (2026-12-23, before any run):
- Direction (1H): last CLOSED 1H candle above SMA200 -> buys only; below -> sells only.
- Levels: L1 previous day high/low, L2 Asia session high/low (server 01:00-09:00),
          L3 $50 round numbers that were touched 2+ times in the prior 5 days (S/R).
- Liquidity + price action (entry TF 5m or 15m): candle trades beyond the level, closes back
  on the right side, and its wick beyond/rejection is >= 50% of candle range.
- Entry = that candle close. Stop = fixed $6, target = fixed $18 (Naren 2026-12-23, anna style). Sweep wick must fit inside $6 (else skip). Max hold 24h.
- Skip if risk < $2 or > $20. One trade per level per day. Spread $0.30 per trade.
- Design 2019-2022. Pass = avg R > +0.05 and >= 100 trades. 2023-2026 reported only
  (not a clean exam: earlier quick tests looked at it). Clean test = forward demo trades.
"""
import pandas as pd, numpy as np
P='/mnt/project-files/internship/data/XAUUSD_M5_2018-2026.csv'
m=pd.read_csv(P,sep='\t'); m.columns=[c.strip('<>').lower() for c in m.columns]
m.index=pd.to_datetime(m['date']+' '+m['time'])-pd.Timedelta(minutes=5)  # bar open time, server tz
m=m[['open','high','low','close']]
h1=m.resample('1h').agg({'open':'first','high':'max','low':'min','close':'last'}).dropna()
sma=h1.close.rolling(200).mean()
dirn=np.sign(h1.close-sma).shift(1)            # direction known at start of each hour
day=m.groupby(m.index.date).agg({'high':'max','low':'min'})
pdh=day.high.shift(1); pdl=day.low.shift(1)
asia=m[(m.index.hour>=1)&(m.index.hour<9)].groupby(lambda t:t.date()).agg({'high':'max','low':'min'})

def bars(tf):
    if tf=='5m': return m
    return m.resample(tf.replace('m','min')).agg({'open':'first','high':'max','low':'min','close':'last'}).dropna()

def round_levels(d, px):
    # $50 levels near price touched 2+ times in prior 5 days (on 1H)
    past=h1.loc[pd.Timestamp(d)-pd.Timedelta(days=5):pd.Timestamp(d)-pd.Timedelta(seconds=1)]
    out=[]
    for L in (np.floor(px/50)*50+k*50 for k in (-1,0,1,2)):
        touch=((past.low<=L+1)&(past.high>=L-1)).sum()
        if touch>=2: out.append(L)
    return out

def run(tf, kind):
    b=bars(tf); o,hi,lo,cl=[b[k].values for k in ['open','high','low','close']]; idx=b.index
    hold={'5m':288,'15m':96}[tf]
    d_hour=dirn.reindex(idx.floor('1h')).values
    dates=idx.date; res=[]; used=set(); n=len(b)
    lv_cache={}
    for i in range(n-hold-1):
        dd=dates[i]; s=d_hour[i]
        if not s or np.isnan(s): continue
        if dd not in lv_cache:
            if kind=='prevday':
                lv_cache[dd]=[] if pd.isna(pdh.get(dd)) else [(pdl[dd],1),(pdh[dd],-1)]
            elif kind=='asia':
                lv_cache[dd]=[(asia.low[dd],1),(asia.high[dd],-1)] if dd in asia.index else []
            else:
                lv_cache[dd]=[(L,0) for L in round_levels(dd,cl[i])]
        if kind=='asia' and idx[i].hour<9: continue
        rng=hi[i]-lo[i]
        if rng<=0: continue
        for L,side in lv_cache[dd]:
            if s>0 and side in (1,0) and lo[i]<L and cl[i]>L and (min(o[i],cl[i])-lo[i])>=0.5*rng:
                key=(dd,L,1)
                if key in used: continue
                e=cl[i]; st=e-6.0; r=6.0
                if lo[i]<=st: continue
                pass
                used.add(key); tg=e+3*r; out=None
                for j in range(i+1,i+hold+1):
                    if lo[j]<=st: out=-1;break
                    if hi[j]>=tg: out=3;break
                if out is None: out=(cl[i+hold]-e)/r
                res.append((idx[i].year,'buy',out-0.30/r))
            if s<0 and side in (-1,0) and hi[i]>L and cl[i]<L and (hi[i]-max(o[i],cl[i]))>=0.5*rng:
                key=(dd,L,-1)
                if key in used: continue
                e=cl[i]; st=e+6.0; r=6.0
                if hi[i]>=st: continue
                pass
                used.add(key); tg=e-3*r; out=None
                for j in range(i+1,i+hold+1):
                    if hi[j]>=st: out=-1;break
                    if lo[j]<=tg: out=3;break
                if out is None: out=(e-cl[i+hold])/r
                res.append((idx[i].year,'sell',out-0.30/r))
    return pd.DataFrame(res,columns=['year','side','R'])

rows=[]
for kind in ('prevday','asia','round50'):
    for tf in ('5m','15m'):
        t=run(tf,kind); d=t[(t.year>=2019)&(t.year<=2022)]; x=t[t.year>=2023]
        passed=len(d)>=100 and d.R.mean()>0.05
        rows.append([kind,tf,len(d),round((d.R>0).mean()*100,1),round(d.R.mean(),3),len(x),round((x.R>0).mean()*100,1),round(x.R.mean(),3),'PASS' if passed else 'fail'])
        print(rows[-1],flush=True)
        print('   by year:',t.groupby('year').R.mean().round(2).to_dict(),flush=True)
pd.DataFrame(rows,columns=['level','tf','design_n','design_win%','design_R','later_n','later_win%','later_R','verdict']).to_csv(__file__.replace('.py','.csv'),index=False)
