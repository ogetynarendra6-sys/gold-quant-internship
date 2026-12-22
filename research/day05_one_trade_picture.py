import pandas as pd, numpy as np, matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
d=pd.read_csv('/mnt/project-files/internship/data/XAUUSD_M5_2023.csv',sep='\t'); d.index=pd.to_datetime(d['<DATE>']+' '+d['<TIME>'])
m=d[['<OPEN>','<HIGH>','<LOW>','<CLOSE>']].set_axis(list('ohlc'),axis=1)
m.index=m.index+pd.Timedelta('5min')
sma=m.c.rolling(15).mean(); ema=m.c.ewm(span=25,adjust=False).mean()
w=m.loc['2024-01-08 00:00':'2024-01-08 08:30']; s=sma.loc[w.index]; e=ema.loc[w.index]
E,S,T=2044.96,2044.96+7.14,2044.96-14.28; te=pd.Timestamp('2024-01-08 02:15'); tx=pd.Timestamp('2024-01-08 07:35')
fig,ax=plt.subplots(figsize=(12,6.5)); x=np.arange(len(w)); idx={t:i for i,t in enumerate(w.index)}
for i,(o,h,l,c) in enumerate(w.values):
    col='#2e8b57' if c>=o else '#c0392b'; ax.vlines(i,l,h,color=col,lw=.8); ax.vlines(i,min(o,c),max(o,c),color=col,lw=3.5)
ax.plot(x,s.values,color='#1f77b4',lw=1.6,label='5m SMA 15'); ax.plot(x,e.values,color='#ff8c00',lw=1.6,label='5m EMA 25')
ie,ix=idx[te],idx[tx]
ax.hlines(E,ie,ix+6,color='k',lw=1.2); ax.hlines(S,ie,ix+6,color='#c0392b',ls='--',lw=1.5); ax.hlines(T,ie,ix+6,color='#2e8b57',ls='--',lw=1.5)
ax.text(ix+8,E,'Entry 2044.96',va='center',fontsize=10); ax.text(ix+8,S,'Stop 2052.10  (+1 x 1H ATR = $7.14)',va='center',fontsize=10,color='#c0392b')
ax.text(ix+8,T,'Target 2030.68  (2 x stop = $14.28)',va='center',fontsize=10,color='#2e8b57')
ax.annotate('3) 5m SMA15 crosses BELOW EMA25\n    = SELL entry',xy=(ie,E),xytext=(ie+12,E+4.5),arrowprops=dict(arrowstyle='->',lw=1.5),fontsize=10)
ax.annotate('4) Target hit: +$14.27 per oz\n    2 oz (0.02 lot) = +$27.94 after spread',xy=(ix,T),xytext=(ie+5,T-2.5),arrowprops=dict(arrowstyle='->',lw=1.5),fontsize=10)
ax.text(1,2040,'1) 1H + 15m price BELOW EMA 200 = sells only\n2) 1H SMA20 crossed below SMA50 = setup',fontsize=10,va='top',bbox=dict(fc='#fff8e1',ec='#e0c060'))
tick=list(range(0,len(w),12)); ax.set_xticks(tick); ax.set_xticklabels([(w.index[i]-pd.Timedelta(hours=9)).strftime('%-I:%M %p') for i in tick],fontsize=9)
ax.set_xlim(-2,len(w)+62); ax.set_xlabel('Mountain time, Sun Jan 7 2024 (5-minute candles)'); ax.set_ylabel('Gold price ($)')
ax.set_title('One real System v1 trade, step by step (from the backtest)',fontsize=13); ax.legend(loc='lower left'); ax.grid(alpha=.25)
plt.tight_layout(); plt.savefig('assets/day05-one-trade.png',dpi=130)
