"""Book rules tournament (2026-12-23). Naren: "read the top books, test everything on every timeframe,
every MA length, every stop and target".
Rules taken from classic books:
  Murphy, Technical Analysis of the Financial Markets: MA crossovers (SMA/EMA), MACD
  Faith, Way of the Turtle: Donchian channel breakout (10/20/55/100)
  Connors & Alvarez, Short Term Trading Strategies That Work: RSI(2-5) pullbacks above/below SMA200
  Bollinger, Bollinger on Bollinger Bands / Chan, Algorithmic Trading: band reversion and band breakout
  Williams, Long-Term Secrets to Short-Term Trading: volatility breakout (day open +- k x prev day range)
  Crabel, Day Trading with Short Term Price Patterns: NR7 breakout, inside bar breakout
  Nison, Japanese Candlestick Charting: engulfing candle with SMA200 trend
  Aronson, Evidence-Based Technical Analysis: data-mining bias -> random-entry luck check below
Timeframes 5m, 15m, 1H. Exits: stop 1/1.5/2 x ATR14, target 1/2/3 R, max 24 h. One trade at a time.
Cost $0.30 per trade. Design 2019-2022 (min 100 trades). Then 2023-2026 for the top configs.
Luck check: same entry times with random direction, best-of-all compared.
"""
import pandas as pd, numpy as np, itertools, numba as nb
P='/mnt/project-files/internship/data/XAUUSD_M5_2018-2026.csv'
m=pd.read_csv(P,sep='\t'); m.columns=[c.strip('<>').lower() for c in m.columns]
m.index=pd.to_datetime(m['date']+' '+m['time'])-pd.Timedelta(minutes=5)
m=m[['open','high','low','close']]
def rs(tf): return m if tf=='5m' else m.resample(tf).agg({'open':'first','high':'max','low':'min','close':'last'}).dropna()
TFS={'5m':rs('5m'),'15m':rs('15min'),'1H':rs('1h')}
HOLD={'5m':288,'15m':96,'1H':24}

@nb.njit
def backtest(o,h,l,c,atr,sig,stopm,tR,hold,cost,ymask):
    n=len(c); out=np.full(n,np.nan); i=0
    while i<n-hold-1:
        s=sig[i]
        if s!=0 and atr[i]>0:
            e=c[i]; r=stopm*atr[i]; st=e-s*r; tg=e+s*tR*r; res=np.nan; k=i+hold
            for j in range(i+1,i+hold+1):
                if s>0:
                    if l[j]<=st: res=-1.0;k=j;break
                    if h[j]>=tg: res=tR;k=j;break
                else:
                    if h[j]>=st: res=-1.0;k=j;break
                    if l[j]<=tg: res=tR;k=j;break
            if np.isnan(res): res=s*(c[i+hold]-e)/r
            out[i]=res-cost/r; i=k+1
        else: i+=1
    return out

def ema(x,n): return x.ewm(span=n,adjust=False).mean()
def cross(a,b):
    up=(a>b)&(a.shift(1)<=b.shift(1)); dn=(a<b)&(a.shift(1)>=b.shift(1))
    return up.astype(int)-dn.astype(int)
def rsi(c,n):
    d=c.diff(); g=d.clip(lower=0).ewm(alpha=1/n,adjust=False).mean(); ls=(-d.clip(upper=0)).ewm(alpha=1/n,adjust=False).mean()
    return 100-100/(1+g/ls)

def signals(b):
    c,h,l,o=b.close,b.high,b.low,b.open; S={}
    s200=c.rolling(200).mean(); tr_up=(c>s200).astype(int)-(c<s200).astype(int)
    def filt(sg): return sg.where(np.sign(sg)==tr_up,0)
    for f,s in itertools.product((5,9,10,15,20,50),(20,25,50,100,200)):
        if f>=s: continue
        for typ,fn in (('SMA',lambda x,n:x.rolling(n).mean()),('EMA',ema)):
            sg=cross(fn(c,f),fn(c,s)); S[f'MAcross {typ}{f}/{s}']=sg
            if s<200: S[f'MAcross {typ}{f}/{s} +SMA200']=filt(sg)
    macd=ema(c,12)-ema(c,26); sig=ema(macd,9); sg=cross(macd,sig)
    S['MACD 12/26/9']=sg; S['MACD 12/26/9 +SMA200']=filt(sg)
    for n in (10,20,55,100):
        up=(c>h.shift(1).rolling(n).max()).astype(int); dn=(c<l.shift(1).rolling(n).min()).astype(int)
        sg=(up-dn); sg=sg.where(sg!=sg.shift(1),0); S[f'Donchian {n}']=sg; S[f'Donchian {n} +SMA200']=filt(sg)
    for n,th in itertools.product((2,3,5),(5,10,20)):
        r=rsi(c,n); sg=((r<th)&(c>s200)).astype(int)-((r>100-th)&(c<s200)).astype(int)
        S[f'RSI{n}<{th} pullback +SMA200']=sg.where(sg!=sg.shift(1),0)
    for n,k in itertools.product((20,50),(2.0,2.5)):
        mid=c.rolling(n).mean(); sd=c.rolling(n).std(); ub=mid+k*sd; lb=mid-k*sd
        rev=((c>lb)&(c.shift(1)<=lb.shift(1))).astype(int)-((c<ub)&(c.shift(1)>=ub.shift(1))).astype(int)
        bo=((c>ub)&(c.shift(1)<=ub.shift(1))).astype(int)-((c<lb)&(c.shift(1)>=lb.shift(1))).astype(int)
        S[f'Bollinger {n},{k} reversion']=rev; S[f'Bollinger {n},{k} breakout']=bo
    day=b.index.normalize(); dopen=o.groupby(day).transform('first')
    dr=(h.groupby(day).max()-l.groupby(day).min()).shift(1); prevr=pd.Series(dr.reindex(day).values,index=b.index)
    for k in (0.3,0.5,0.7):
        up=(c>dopen+k*prevr); dn=(c<dopen-k*prevr)
        first_up=up&~up.groupby(day).shift(1,fill_value=False).groupby(day).cummax()
        first_dn=dn&~dn.groupby(day).shift(1,fill_value=False).groupby(day).cummax()
        S[f'Williams vol breakout k={k}']=first_up.astype(int)-first_dn.astype(int)
    rng=h-l; nr7=rng==rng.rolling(7).min()
    sg=((c>h.shift(1))&nr7.shift(1,fill_value=False)).astype(int)-((c<l.shift(1))&nr7.shift(1,fill_value=False)).astype(int)
    S['NR7 breakout']=sg; S['NR7 breakout +SMA200']=filt(sg)
    ins=(h<h.shift(1))&(l>l.shift(1))
    sg=((c>h.shift(1))&ins.shift(1,fill_value=False)).astype(int)-((c<l.shift(1))&ins.shift(1,fill_value=False)).astype(int)
    S['Inside bar breakout']=sg; S['Inside bar breakout +SMA200']=filt(sg)
    bull=(c>o)&(c.shift(1)<o.shift(1))&(c>o.shift(1))&(o<c.shift(1)); bear=(c<o)&(c.shift(1)>o.shift(1))&(c<o.shift(1))&(o>c.shift(1))
    sg=bull.astype(int)-bear.astype(int); S['Engulfing']=sg; S['Engulfing +SMA200']=filt(sg)
    return {k:v.fillna(0).values.astype(np.int64) for k,v in S.items()}

rng_=np.random.default_rng(7); rows=[]; rand_best=[]
EX=list(itertools.product((1.0,1.5,2.0),(1.0,2.0,3.0)))
for tf,b in TFS.items():
    o,h,l,c=[b[k].values for k in ['open','high','low','close']]
    prev=np.r_[np.nan,c[:-1]]; tr=np.nanmax(np.c_[h-l,np.abs(h-prev),np.abs(l-prev)],axis=1)
    atr=pd.Series(tr).rolling(14).mean().fillna(0).values
    yr=b.index.year.values; D=(yr>=2019)&(yr<=2022); X=yr>=2023
    S=signals(b); print(tf,len(S),'rules',flush=True)
    for name,sg in S.items():
        rsg=sg*np.where(rng_.random(len(sg))<0.5,1,-1)
        for sm,tR in EX:
            res=backtest(o,h,l,c,atr,sg,sm,tR,HOLD[tf],0.30,D)
            d=res[D&~np.isnan(res)]; x=res[X&~np.isnan(res)]
            rr=backtest(o,h,l,c,atr,rsg,sm,tR,HOLD[tf],0.30,D); rd=rr[D&~np.isnan(rr)]
            if len(rd)>=100: rand_best.append(rd.mean())
            if len(d)<100: continue
            rows.append([tf,name,sm,tR,len(d),(d>0).mean()*100,d.mean(),d.mean()/d.std()*np.sqrt(len(d)),len(x),x.mean() if len(x) else np.nan])
T=pd.DataFrame(rows,columns=['tf','rule','stopATR','targetR','design_n','design_win%','design_R','design_t','later_n','later_R'])
T.to_csv(__file__.replace('.py','.csv'),index=False)
rb=np.array(rand_best)
print('configs tested',len(T),'| positive on design',(T.design_R>0).sum())
print('BEST real design R',round(T.design_R.max(),3),'| BEST random-direction design R',round(rb.max(),3),'| random 99th pct',round(np.percentile(rb,99),3))
print(T.groupby('tf').design_R.agg(['count','mean','max']).round(3))
print(T.sort_values('design_R',ascending=False).head(15).round(3).to_string())
