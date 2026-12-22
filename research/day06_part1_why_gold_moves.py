import pandas as pd, matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt, matplotlib.dates as md
w=pd.read_csv('research/day06_weekly_close.csv',index_col=0,parse_dates=True).iloc[:,0]
w=w['2019':]
print(w.idxmax(),w.max(),w['2022'].idxmin(),w['2022'].min(),w['2026-06':].idxmin(),w['2026-06':].min(), w['2020-07':'2020-09'].max())
fig,ax=plt.subplots(figsize=(13,7))
ph=[('2019-01-01','2020-08-09','#e8f5e9'),('2020-08-09','2022-11-01','#fdecea'),('2022-11-01','2026-01-29','#e8f5e9'),('2026-01-29','2026-12-20','#fdecea')]
for a,b,c in ph: ax.axvspan(pd.Timestamp(a),pd.Timestamp(b),color=c)
ax.plot(w.index,w.values,color='#b8860b',lw=2)
T=lambda s:pd.Timestamp(s)
box=dict(fc='white',ec='#999',alpha=.95)
ax.text(T('2019-02-01'),3000,'UP 1  (2019 to Aug 2020)\n\\$1,280 to \\$2,070\nFed cut rates in 2019.\nCOVID 2020: rates to zero,\nhuge money printing, fear.',fontsize=9.5,bbox=box)
ax.text(T('2020-10-01'),3000,'DOWN 1  (Aug 2020 to Oct 2022)\n\\$2,070 to \\$1,620\nEconomy reopened, fear gone.\n2022: Fed raised rates fast,\ndollar very strong.',fontsize=9.5,bbox=box)
ax.text(T('2023-01-15'),4400,'UP 2  (Nov 2022 to Jan 2026)\n\\$1,620 to about \\$5,590\nCentral banks bought record gold\n(after Russia sanctions 2022).\nFed cut rates 2024-25.\nTariffs and war fear 2025.',fontsize=9.5,bbox=box)
ax.text(T('2023-02-01'),2950,'DOWN 2  (Jan to Nov 2026)\n\\$5,590 to about \\$3,510\nIran war, oil above \\$100,\ninflation up, Fed HIKES again,\n10-year yield near 5%.',fontsize=9.5,bbox=box)
ax.annotate('Mar 2020 crash: everyone sold\neverything for cash, even gold',xy=(T('2020-03-15'),1490),xytext=(T('2019-06-01'),1050),arrowprops=dict(arrowstyle='->'),fontsize=9)
ax.annotate('',xy=(T('2026-05-01'),4300),xytext=(T('2024-08-01'),3250),arrowprops=dict(arrowstyle='->',color='#c0392b',lw=1.8))
ax.set_ylim(900,6000); ax.set_ylabel('Gold price (\\$ per oz), weekly close')
ax.xaxis.set_major_locator(md.YearLocator()); ax.xaxis.set_major_formatter(md.DateFormatter('%Y'))
ax.set_title('Why gold went up and down, 2019 to 2026 (our MT5 data). Green = uptrend, red = downtrend',fontsize=12)
ax.text(T('2021-01-01'),1100,'The one rule behind all 4:  money pays MORE interest (rates up, dollar up) = gold DOWN.\nMoney pays LESS interest, or people are scared, or central banks buy = gold UP.',fontsize=10.5,weight='bold',bbox=dict(fc='#fff8e1',ec='#e0c060'))
ax.grid(alpha=.3); plt.tight_layout(); plt.savefig('/mnt/project-files/internship/part1-why-gold-moves.png',dpi=130)
