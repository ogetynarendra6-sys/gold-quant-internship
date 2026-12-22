import numpy as np, matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
rng=np.random.default_rng(3)
# schematic price path: uptrend, pullback to prev-day low, sweep below, reclaim, rally
path=np.concatenate([np.linspace(100,112,30),np.linspace(112,104,22),[103.2,101.6,100.9,102.8],np.linspace(103.5,114,30)])
o=path[:-1]; c=path[1:]+rng.normal(0,.25,len(path)-1)
h=np.maximum(o,c)+np.abs(rng.normal(.35,.15,len(o))); l=np.minimum(o,c)-np.abs(rng.normal(.35,.15,len(o)))
sw=54; l[sw]=99.2; c[sw]=102.6; o[sw]=101.0; h[sw]=102.9   # sweep candle: long wick below level, closes back above
fig,ax=plt.subplots(figsize=(12,6.5)); x=np.arange(len(o))
for i in x:
    col='#2e8b57' if c[i]>=o[i] else '#c0392b'; ax.vlines(i,l[i],h[i],color=col,lw=.9); ax.vlines(i,min(o[i],c[i]),max(o[i],c[i]),color=col,lw=4)
ema=np.linspace(94,101.5,len(o)); ax.plot(x,ema,color='#8e44ad',lw=2.2,label='1H EMA 200 (direction)')
lev=101.8; ax.hlines(lev,0,len(o),color='#2c3e50',ls='--',lw=1.5); ax.text(1,lev+.25,'Key level: previous day low / Asia low / round number',fontsize=10,color='#2c3e50')
ax.hlines(c[sw],sw,sw+30,color='k',lw=1.3); ax.text(sw+31,c[sw],'ENTRY (close back above level)',va='center',fontsize=10)
ax.hlines(98.7,sw,sw+30,color='#c0392b',ls='--',lw=1.5); ax.text(sw+31,98.7,'STOP below the sweep wick',va='center',fontsize=10,color='#c0392b')
ax.hlines(112,sw,sw+30,color='#2e8b57',ls='--',lw=1.5); ax.text(sw+31,112,'TARGET: last high (next liquidity), at least 2x stop',va='center',fontsize=10,color='#2e8b57')
ax.annotate('1) DIRECTION: price above 1H EMA 200\n    and making higher highs = buys only',xy=(20,ema[20]),xytext=(2,114),arrowprops=dict(arrowstyle='->'),fontsize=10)
ax.annotate('2) WAIT: pullback into a key level\n    (no chasing in the middle)',xy=(48,105),xytext=(33,109.5),arrowprops=dict(arrowstyle='->'),fontsize=10)
ax.annotate('3) TRIGGER: wick SWEEPS below the level\n    (stops taken), candle CLOSES back above',xy=(sw,99.4),xytext=(18,97.6),arrowprops=dict(arrowstyle='->',lw=1.5),fontsize=10,bbox=dict(fc='#fff8e1',ec='#e0c060'))
ax.text(60,95.3,'4) TIME: London 1-3 AM MT or New York 6-9 AM MT. Skip 15 min around red news.\n5) RISK: 1% per trade. Move stop to entry at +1R.',fontsize=10,bbox=dict(fc='#eef6ff',ec='#9bbbe0'))
ax.set_xticks([]); ax.set_yticks([]); ax.set_ylabel('Gold price'); ax.set_xlim(-1,len(o)+42); ax.set_ylim(94.5,116)
ax.set_title('Gold "sweep and reclaim" setup (buy version; sell = mirror image). 5m chart for the trigger',fontsize=12)
ax.legend(loc='upper right'); plt.tight_layout(); plt.savefig('assets/sweep-reclaim-setup.png',dpi=130)
