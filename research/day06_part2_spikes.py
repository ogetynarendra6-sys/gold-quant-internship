"""Part 2: when do sudden gold spikes happen? 8 years of MT5 5m data, times in Mountain time."""
import pandas as pd, numpy as np, matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
df=pd.read_csv('/mnt/project-files/internship/data/XAUUSD_M5_2018-2026.csv',sep='\t')
t=pd.to_datetime(df['<DATE>']+' '+df['<TIME>']).dt.tz_localize('Europe/Athens',ambiguous='NaT',nonexistent='shift_forward').dt.tz_convert('America/Denver')
df['t']=t; df=df.dropna(subset=['t']); df=df[df.t>='2019-01-01']
df['move']=(df['<CLOSE>']-df['<OPEN>']).abs()/df['<OPEN>']*100   # % move of one 5m candle
df['hm']=df.t.dt.hour*60+df.t.dt.minute
thr=df.move.quantile(0.999)   # top 0.1% = biggest spikes
big=df[df.move>=thr]
print('spikes',len(big),'threshold %',round(thr,3))
avg=df.groupby(df.t.dt.hour).move.mean()
cnt=big.groupby(big.t.dt.hour).size().reindex(range(24),fill_value=0)
top=big.hm.value_counts().head(8)
print('top start times (MT):'); [print(f'{h//60:02d}:{h%60:02d}',n,round(n/len(big)*100,1),'%') for h,n in top.items()]
# first Friday 6:30 (NFP) vs other Fridays 6:30
fr=df[(df.t.dt.weekday==4)&(df.hm==390)]
nfp=fr[fr.t.dt.day<=7].move.mean(); oth=fr[fr.t.dt.day>7].move.mean()
print('NFP 6:30 bar',round(nfp,3),'other Fri 6:30',round(oth,3),'x',round(nfp/oth,1))
print('6:30 share',round((big.hm==390).mean()*100,1),'12:00 share',round((big.hm==720).mean()*100,1))
fig,(a1,a2)=plt.subplots(2,1,figsize=(12,8),sharex=True)
lab={1:'London\nopen',6:'US news\n6:30',7:'NY open\n7:30',8:'US data\n8:00',12:'Fed\n12:00',16:'Market\nreopens'}
a1.bar(avg.index,avg.values,color=['#c0392b' if h in lab else '#b8860b' for h in avg.index])
a1.set_ylabel('Average 5m candle size (%)'); a1.set_title('How much gold moves in each hour (Mountain time, 2019 to 2026)')
a2.bar(cnt.index,cnt.values,color=['#c0392b' if h in lab else '#7f8c8d' for h in cnt.index])
a2.set_ylabel('Number of the biggest spikes'); a2.set_title(f'Where the {len(big)} biggest 5-minute spikes happened (top 0.1%)')
for h,s in lab.items(): a2.text(h,cnt[h]+3,s,ha='center',fontsize=9,rotation=0)
a2.set_ylim(0,cnt.max()*1.3); a2.set_xticks(range(24)); a2.set_xticklabels([f'{h}' for h in range(24)]); a2.set_xlabel('Hour of day, Mountain time (0 = midnight)')
plt.tight_layout(); plt.savefig('assets/part2-spike-times.png',dpi=130)
