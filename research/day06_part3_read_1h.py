"""Part 3: reading the 1H chart. EMA 200 direction, swing structure, previous-day levels. Mountain time."""
import pandas as pd, numpy as np, sys
df=pd.read_csv('/mnt/project-files/internship/data/XAUUSD_M5_2018-2026.csv',sep='\t')
t=pd.to_datetime(df['<DATE>']+' '+df['<TIME>']).dt.tz_localize('Europe/Athens',ambiguous='NaT',nonexistent='shift_forward').dt.tz_convert('America/Denver')
df.index=t; df=df[df.index.notna()]
o=df.resample('1h').agg({'<OPEN>':'first','<HIGH>':'max','<LOW>':'min','<CLOSE>':'last'}).dropna()
o.columns=['o','h','l','c']
o['ema']=o.c.ewm(span=200,adjust=False).mean()
o.to_pickle('/tmp/h1.pkl')
o=o['2019':]
o['f24']=o.c.shift(-24)-o.c
up=o.c>o.ema
for name,m in [('above EMA200',up),('below EMA200',~up)]:
    f=o.f24[m].dropna(); s=np.sign(f) if name.startswith('above') else -np.sign(f)
    print(name, 'share of hours',round(m.mean()*100,1),'next 24h goes EMA way %',round((s>0).mean()*100,1),'avg $',round(f.mean(),2))
# by year
o['yr']=o.index.year
print(o.groupby('yr').apply(lambda g: round(((np.sign(g.f24)==np.where(g.c>g.ema,1,-1))).mean()*100,1)))
