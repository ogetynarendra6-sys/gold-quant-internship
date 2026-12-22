import pandas as pd
df=pd.read_csv('/mnt/project-files/internship/data/XAUUSD_M5_2018-2026.csv',sep='\t')
df['t']=pd.to_datetime(df['<DATE>']+' '+df['<TIME>'])
d=df.set_index('t')['<CLOSE>'].resample('W').last().dropna()
d.to_csv('research/day06_weekly_close.csv')
m=df.set_index('t')['<CLOSE>'].resample('ME').last()
print(m.round(0).to_string())
