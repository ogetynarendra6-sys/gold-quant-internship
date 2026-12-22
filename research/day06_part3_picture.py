import pandas as pd, numpy as np, matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
o=pd.read_pickle('/tmp/h1.pkl')
w=o['2026-08-03':'2026-08-14'].copy()
fig,(a,b)=plt.subplots(1,2,figsize=(15,6.5),gridspec_kw={'width_ratios':[1.6,1]})
x=np.arange(len(w))
for i,(oo,hh,ll,cc) in enumerate(w[['o','h','l','c']].values):
    col='#2e8b57' if cc>=oo else '#c0392b'; a.vlines(i,ll,hh,color=col,lw=.7); a.vlines(i,min(oo,cc),max(oo,cc),color=col,lw=2.5)
a.plot(x,w.ema.values,color='#8e44ad',lw=2,label='EMA 200')
k=8; ph=(w.h==w.h.rolling(2*k+1,center=True).max()); pl=(w.l==w.l.rolling(2*k+1,center=True).min())
H=[(i,v) for i,(p,v) in enumerate(zip(ph,w.h)) if p]; L=[(i,v) for i,(p,v) in enumerate(zip(pl,w.l)) if p]
for j,(i,v) in enumerate(H): a.text(i,v+8,'H' if j==0 else ('HH' if v>H[j-1][1] else 'LH'),ha='center',fontsize=9,weight='bold')
for j,(i,v) in enumerate(L): a.text(i,v-18,'L' if j==0 else ('HL' if v>L[j-1][1] else 'LL'),ha='center',fontsize=9,weight='bold')
days=w.index.normalize().unique()
for d in days[1:]:
    p=o[(o.index>=d-pd.Timedelta('1D'))&(o.index<d)]
    if len(p)<10: continue
    i0=np.searchsorted(w.index,d); i1=min(i0+24,len(w))
    a.hlines(p.h.max(),i0,i1,color='#2c3e50',ls=':',lw=1); a.hlines(p.l.min(),i0,i1,color='#2c3e50',ls=':',lw=1)
a.plot([],[],color='#2c3e50',ls=':',label='previous day high / low')
tk=[i for i,t in enumerate(w.index) if t.hour==0]; a.set_xticks(tk); a.set_xticklabels([w.index[i].strftime('%b %d') for i in tk],fontsize=8)
a.set_title('Real 1H gold chart, Aug 3 to 14 2026 (Mountain time)\nAbove EMA 200 + higher highs (HH) and higher lows (HL) = uptrend',fontsize=11)
a.legend(loc='upper left'); a.set_ylabel('Gold price ($)'); a.grid(alpha=.25)
names=['Always buy\n(no rule)','Above EMA 200\nbuy','HH + HL\nbuy','EMA + HH/HL\nbuy','Below EMA 200\nsell','LH + LL\nsell','EMA + LH/LL\nsell']
vals=[53.5,53.3,53.7,53.7,46.3,45.7,45.3]
b.barh(names[::-1],vals[::-1],color=['#c0392b']*3+['#2e8b57']*3+['#7f8c8d'])
b.axvline(50,color='k',lw=1); b.set_xlim(40,60)
for i,v in enumerate(vals[::-1]): b.text(v+.3,i,f'{v}%',va='center',fontsize=9)
b.set_title('Does the 1H trend predict the next 24 hours?\n% of times price went the trade\'s way, 2019 to 2026',fontsize=11)
b.set_xlabel('50% = coin flip')
plt.tight_layout(); plt.savefig('/mnt/project-files/internship/part3-reading-1h.png',dpi=130)
