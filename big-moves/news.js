// Live USD calendar + gold headlines + historical reaction guide
(function(){
const $=id=>document.getElementById(id);
let ST=null,WK=null,HL=null,NC=null,NN=null;
const FAM=[['ADP','ADP '],['NFP','Non-Farm Employment Change'],['NFP','Unemployment Rate'],['NFP','Average Hourly Earnings'],['CPI','CPI'],['PPI','PPI'],
 ['Retail Sales','Retail Sales'],['ISM Manufacturing','ISM Manufacturing'],['ISM Services','ISM Services'],['JOLTS','JOLTS'],['Jobless Claims','Unemployment Claims'],
 ['GDP','GDP'],['PCE','PCE'],['FOMC','Federal Funds Rate'],['FOMC','FOMC'],['UoM Sentiment','UoM'],['Flash PMI','Flash'],['Philly Fed','Philly'],['Empire State','Empire'],
 ['Durable Goods','Durable'],['Consumer Confidence','CB Consumer'],['Home Sales','Home Sales'],['Employment Cost','Employment Cost'],['Richmond Fed','Richmond']];
const fam=t=>{if(/Speaks|Testifies|Speech/.test(t))return 'Fed speech';for(const [f,k] of FAM)if(t.includes(k))return f;return null};
const tz=()=>window.GM_TZ||Intl.DateTimeFormat().resolvedOptions().timeZone;
const fmtT=d=>d.toLocaleString('en-US',{timeZone:tz(),weekday:'short',hour:'numeric',minute:'2-digit'});
const ago=s=>{const m=Math.round((Date.now()/1000-s)/60);return m<60?m+'m ago':m<1440?Math.round(m/60)+'h ago':Math.round(m/1440)+'d ago'};
const until=ms=>{const m=Math.round(ms/60000);if(m<60)return 'in '+m+'m';const h=Math.floor(m/60);return h<48?`in ${h}h ${m%60}m`:`in ${Math.round(h/24)} days`};
const esc=s=>String(s||'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const money=v=>(v<0?'-':'+')+'$'+Math.abs(v);
const pct=(a,b)=>b?Math.round(a/b*100):null;

const shr=(up,n)=>Math.round((up+5)/(n+10)*100);
function goldChance(f,abw,released){const s=ST&&ST.stats[f];if(!s)return null;
  if(!released)return {p:shr(s.up,s.n),n:s.n,why:'before release'};
  if(abw==1)return {p:shr(s.b_up,s.b_up+s.b_down),n:s.b_up+s.b_down,why:'USD stronger'};
  if(abw==2)return {p:shr(s.w_up,s.w_up+s.w_dn),n:s.w_up+s.w_dn,why:'USD weaker'};
  return {p:shr(s.z_up,s.nz),n:s.nz,why:'in line'}}
function bar(up,dn,label,sub,on){const n=up+dn;if(!n)return '';const u=Math.round(up/n*100),d=100-u;
  return `<div class="pb${on?' on':''}"><div class="pb-l"><b>${label}</b><em>${sub}</em></div>
   <div class="pb-bar"><div class="pb-u" style="width:${u}%">${u>=18?'UP '+u+'%':''}</div><div class="pb-d" style="width:${d}%">${d>=18?'DOWN '+d+'%':''}</div></div>
   <div class="pb-n">${up} up / ${dn} down${n<10?' <span class="sm">small sample</span>':''}</div></div>`}
function guide(f,abw,released){
  const s=ST&&ST.stats[f];if(!s)return '<div class="g-row hint">No history for this release yet.</div>';
  if(f=='FOMC')return `<div class="g-row"><b>Typical 30-min range: $${s.rng30}</b>. Direction depends on the Fed's tone (rate path, dots, press conference), not on a forecast number. Expect two-way swings.</div>`+bar(s.up,s.n-s.up,'Gold after Fed releases',`${s.n} releases`,false);
  const st=released?(abw==1?'b':abw==2?'w':'z'):null;
  return `<div class="pbs"><div class="pb-h"><span>Gold in the 30 min after the release</span><span>Typical range $${s.rng30}</span></div>
   ${released?'':bar(s.up,s.n-s.up,'Before release','any result, '+s.n+' times',false)}
   ${bar(s.b_up,s.b_down,'If better for USD','USD stronger',st=='b')}
   ${bar(s.w_up,s.w_dn,'If worse for USD','USD weaker',st=='w')}
   ${bar(s.z_up,s.nz-s.z_up,'If in line','no surprise',st=='z')}</div>`;
}
function verdict(e,f){
  if(!e.actual)return '';
  const s=ST&&ST.stats[f];
  if(!e.abw)return `<div class="verdict n">Actual <b>${esc(e.actual)}</b> vs forecast ${esc(e.forecast||'none')}: in line with forecast. USD neutral.${s&&s.nz?` Gold went up ${Math.round(s.z_up/s.nz*100)}% of the time after in-line releases.`:''}</div>`;
  const better=e.abw==1,up=s?(better?s.b_up:s.w_up):0,dn=s?(better?s.b_down:s.w_dn):0,n=up+dn;
  return `<div class="verdict ${better?'dn':'up'}">Actual <b>${esc(e.actual)}</b> vs forecast ${esc(e.forecast)}: <b>USD ${better?'STRONGER':'WEAKER'}</b> than expected.${n?` History: gold <b>UP ${Math.round(up/n*100)}% / DOWN ${Math.round(dn/n*100)}%</b> in the next 30 min (${n} times).`:''}</div>`;
}
function past(f){
  if(!ST)return '';const r=ST.recent.filter(x=>x[1]==f).slice(-3).reverse();if(!r.length)return '';
  return '<div class="past">Last times: '+r.map(x=>{const d=new Date(x[0]*1000).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:tz()});
    return `<span>${d}: ${f=='FOMC'?'Fed':'USD '+(x[2]>0?'better':x[2]<0?'worse':'in line')}, gold <b class="${x[3]>=0?'up':'dn'}">${money(Math.round(x[3]))}</b></span>`}).join('')+'</div>';
}
function drawCal(){
  const box=$('ncal');if(!box)return;
  if(!WK||!WK.events||!WK.events.length){box.innerHTML='<div class="hint">Calendar is loading. It refreshes every 30 minutes.</div>';return}
  const now=Date.now();
  const ev=WK.events.map(e=>({...e,d:new Date(e.date),f:fam(e.title)}));
  // group same time + family
  const groups=[];ev.forEach(e=>{const g=groups.find(g=>g.f&&g.f==e.f&&g.d.getTime()==e.d.getTime());if(g)g.items.push(e);else groups.push({f:e.f,d:e.d,items:[e]})});
  const up=groups.filter(g=>g.d.getTime()>now-3*3600e3).sort((a,b)=>a.d-b.d);
  const done=groups.filter(g=>g.d.getTime()<=now-3*3600e3).sort((a,b)=>b.d-a.d).slice(0,4);
  const card=(g,i)=>{const hi=g.items.some(x=>x.impact=='High'),t=g.d.getTime(),live=t<=now&&t>now-3*3600e3;
    const main=g.items.find(x=>x.actual&&x.abw)||g.items.find(x=>x.actual)||g.items[0];
    const gc=g.f?goldChance(g.f,main.abw,!!main.actual):null;
    const gp=gc?gc.p:50,up=100-gp;
    const win=gc?(gp>=55?'<b class="w g">Gold favoured</b>':gp<=45?'<b class="w u">USD favoured</b>':'<b class="w n">Coin flip</b>'):'<span class="hint">no history</span>';
    return `<div class="ev${hi?' hi':''}${live?' live':''}${i===0&&!live&&t>now?' next':''}">
      <div class="sr">
        <div class="sr-t"><b>${g.d.toLocaleString('en-US',{timeZone:tz(),hour:'numeric',minute:'2-digit'})}</b><span class="cd">${t>now?until(t-now):live?'Just out':'Done'}</span></div>
        <div class="sr-n"><i class="imp ${hi?'h':'m'}"></i>${esc(g.f||g.items[0].title)}${main.actual?`<span class="act">Actual ${esc(main.actual)} vs ${esc(main.forecast||'-')}${main.abw==1?', USD stronger':main.abw==2?', USD weaker':', in line'}</span>`:''}</div>
        <div class="sr-p">${gc?`<div class="vs"><div class="vs-g" style="width:${gp}%">Gold ${gp}%</div><div class="vs-u" style="width:${up}%">USD ${up}%</div></div>`:''}${win}</div>
      </div>
      <details class="more"><summary>Details</summary>
      <div class="ev-d">${g.items.map(x=>`<span>${esc(x.title)}: F <b>${esc(x.forecast||'-')}</b> P ${esc(x.previous||'-')}${x.actual?` A <b>${esc(x.actual)}</b>`:''}</span>`).join('')}</div>
      ${verdict(main,g.f)}${g.f?guide(g.f,main.abw,!!main.actual):''}${g.f?past(g.f):''}</details></div>`};
  const day=d=>d.toLocaleDateString('en-US',{timeZone:tz(),weekday:'long',month:'short',day:'numeric'});
  const byDay=list=>{let out='',last='';list.forEach((g,i)=>{const dd=day(g.d);if(dd!=last){out+=`<div class="dayh">${dd}</div>`;last=dd}out+=card(g,i)});return out};
  box.innerHTML=(up.length?byDay(up.slice(0,12)):'<div class="hint">No more high or medium USD events this week.</div>')
   +(done.length?`<details class="donebox"><summary>Earlier this week (${done.length})</summary>${byDay(done)}</details>`:'')
   +`<div class="hint" style="margin-top:10px">Source: Forex Factory calendar (USD, high and medium impact). Actuals for jobs, CPI, PPI and JOLTS from the US Bureau of Labor Statistics. Updated ${WK.updated?ago(Date.parse(WK.updated)/1000):''}.</div>`;
}
function drawHL(){
  const box=$('nhl');if(!box)return;
  if(!HL||!HL.items||!HL.items.length){box.innerHTML='<div class="hint">Headlines are loading. They refresh every 30 minutes.</div>';return}
  box.innerHTML=HL.items.slice(0,14).map(h=>`<a class="hl-i" href="${esc(h.link)}" target="_blank" rel="noopener noreferrer"><div class="hl-m">${ago(h.t)} · ${esc(h.src)}${h.tags.map(t=>`<span class="tg">${esc(t)}</span>`).join('')}</div><div class="hl-t">${esc(h.title)}</div></a>`).join('')
   +`<div class="hint" style="margin-top:10px">Source: Google News search for gold, the dollar and the Fed. Updated ${ago(Date.parse(HL.updated)/1000)}.</div>`;
}
function drawRule(){
  const b=$('nrule');if(!b||!ST)return;const a=ST.all;
  b.innerHTML=`Over the last 17 months, when US data came out <b>better for the dollar</b>, gold fell in the next 30 minutes <b>${pct(a.b_down,a.nb)}%</b> of the time (${a.nb} releases). When it came out <b>worse for the dollar</b>, gold rose <b>${pct(a.w_up,a.nw)}%</b> of the time (${a.nw} releases). The big ones (jobs, CPI, PPI) follow this rule much more strongly.`;
}
async function load(){
  const v='?t='+Math.floor(Date.now()/60000);
  const j=u=>fetch(u+v).then(r=>r.ok?r.json():null).catch(()=>null);
  let k,n;[ST,WK,HL,k,n]=await Promise.all([ST?Promise.resolve(ST):j('news/stats.json'),j('news/week.json'),j('news/headlines.json'),j('news/news-calls.json'),j('news/notes.json')]);NC=k||NC;NN=n||NN;
  fill();drawRule();drawCal();drawHL();
}
window.newsContext=function(){
  const out=[];
  if(WK&&WK.events){
    const now=Date.now(),ev=WK.events.map(e=>({...e,d:new Date(e.date),f:fam(e.title)}));
    const groups=[];ev.forEach(e=>{const g=groups.find(g=>g.f&&g.f==e.f&&g.d.getTime()==e.d.getTime());if(g)g.items.push(e);else groups.push({f:e.f,d:e.d,items:[e]})});
    groups.sort((a,b)=>a.d-b.d);
    out.push('THIS WEEK US NEWS (time in user zone; Gold win % = chance gold goes up in next 30 min, USD win % = gold goes down):');
    const fams=new Set();
    groups.forEach(g=>{const main=g.items.find(x=>x.actual&&x.abw)||g.items.find(x=>x.actual)||g.items[0];const gc=g.f?goldChance(g.f,main.abw,!!main.actual):null;if(g.f)fams.add(g.f);
      const when=g.d.toLocaleString('en-US',{timeZone:tz(),weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
      const st=g.d.getTime()>now?'upcoming':(main.actual?'released':'released, actual not available here');
      out.push(`- ${when} [${st}] ${g.f||g.items[0].title} (${g.items.map(x=>x.title+': forecast '+(x.forecast||'-')+(x.actual?', actual '+x.actual:'')).join('; ')})${main.actual?(main.abw==1?' -> USD stronger than expected':main.abw==2?' -> USD weaker than expected':' -> in line'):''}${gc?` | Gold win ${gc.p}% / USD win ${100-gc.p}% (${gc.why}, ${gc.n} past cases)`:''}`)});
    if(ST){out.push('HISTORY FOR THESE RELEASES (gold in 30 min after release, last 17 months):');
      fams.forEach(f=>{const s=ST.stats[f];if(!s)return;out.push(`- ${f}: typical 30-min range $${s.rng30}; any result: gold up ${s.up} of ${s.n}; USD stronger: gold up ${s.b_up}, down ${s.b_down}; USD weaker: gold up ${s.w_up}, down ${s.w_dn}; in line: gold up ${s.z_up} of ${s.nz}`)});
      const a=ST.all;out.push(`- All US releases: USD stronger -> gold fell ${a.b_down} of ${a.nb}; USD weaker -> gold rose ${a.w_up} of ${a.nw}.`)}
  }
  if(HL&&HL.items){out.push('LATEST HEADLINES:');HL.items.slice(0,6).forEach(h=>out.push(`- (${ago(h.t)}, ${h.src}) ${h.title}`))}
  return out.join('\n');
};
// This week's releases, grouped by time and kind, for the live page
window.newsWeek=function(){
  if(!WK||!WK.events)return null;const groups=[];
  WK.events.map(e=>({...e,d:new Date(e.date),f:fam(e.title)})).forEach(e=>{const g=groups.find(g=>g.f&&g.f==e.f&&g.d.getTime()==e.d.getTime());if(g)g.items.push(e);else groups.push({f:e.f,d:e.d,items:[e]})});
  return groups.sort((a,b)=>a.d-b.d).map(g=>{const main=g.items.find(x=>x.actual&&x.abw)||g.items.find(x=>x.actual)||g.items[0];
    return{ts:g.d.getTime(),fam:g.f,time:g.d.toLocaleTimeString('en-US',{timeZone:tz(),hour:'numeric',minute:'2-digit'}),name:g.f&&g.f!='Fed speech'?g.f:g.items[0].title,hi:g.items.some(x=>x.impact=='High'),items:g.items.map(x=>({title:x.title,forecast:x.forecast,previous:x.previous,actual:x.actual})),
      score:g.items.every(x=>x.actual)?g.items.reduce((s,x)=>s+(x.abw==1?1:x.abw==2?-1:0),0):null,big:g.items.map(x=>x.title),
      gc:g.f?goldChance(g.f,main.abw,!!main.actual):null,forecast:main.forecast,previous:main.previous,actual:main.actual,abw:main.abw,future:g.d>new Date()}});
};
window.newsToday=function(){const w=window.newsWeek();if(!w)return null;const key=x=>new Date(x).toLocaleDateString('en-US',{timeZone:tz()});return w.filter(x=>key(x.ts)==key(Date.now()))};
// US news only: the headline must be about the US economy, the Fed or the dollar, and must not be about another country, a fund or a coin. One per source.
const US=/\bU\.?S\.?\b|\bUSD\b|America|\bFed\b|Federal Reserve|FOMC|Treasur(y|ies) (yield|rate)|Treasuries|Trump|greenback|\bDXY\b|\bdollar\b|\bPCE\b|payrolls|jobless claims/i;
const NOT=/\b(UK|Britain|British|sterling|pound|euro|eurozone|ECB|German\w*|France|French|Europe\w*|Japan\w*|yen|BOJ|India\w*|rupee|RBI|Austral\w*|RBA|Canad\w*|New Zealand|Swiss|Turk\w*|Pakistan\w*|Philippin\w*|peso|Brazil\w*|Mexic\w*|Korea\w*|Malaysia\w*|ringgit|Vietnam\w*|Indonesia\w*|Thai\w*|Nigeria\w*|South Africa\w*|Argentin\w*|yuan|ETFs?|NYSEARCA|shares|mortgages?|Bitcoin|crypto|silver)\b/i;
window.newsHeadlines=()=>{if(!HL||!HL.items)return null;const seen=new Set();
  return{updated:HL.updated,items:HL.items.filter(h=>h.usd!==false&&US.test(h.title)&&!NOT.test(h.title)&&!NOT.test(h.src)&&!seen.has(h.src)&&seen.add(h.src))}};
// Final calls before each high-impact release (scripts/update_newscalls.js), and research notes written by hand
window.newsCalls=()=>NC;window.newsNotes=()=>NN;
window.newsFam=f=>ST&&ST.stats[f];
window.drawNewsLive=()=>{drawCal();drawHL()};
// Jobs, CPI and PPI results straight from the US Bureau of Labor Statistics, so the page does not wait for the 30-minute refresh.
// Same sums as scripts/update_news.py. The free service allows 25 questions a day per visitor, so it asks at a few set minutes only.
const BLS={'Non-Farm Employment Change':['CES0000000001','diff',1],'Unemployment Rate':['LNS14000000','level',-1],'Average Hourly Earnings m/m':['CES0500000003','mom',1],'CPI m/m':['CUSR0000SA0','mom',1],'Core CPI m/m':['CUSR0000SA0L1E','mom',1],'CPI y/y':['CUUR0000SA0','yoy',1],'Core CPI y/y':['CUUR0000SA0L1E','yoy',1],'PPI m/m':['WPSFD4','mom',1],'Core PPI m/m':['WPSFD49104','mom',1]};
const got={};let asked={};try{asked=JSON.parse(localStorage.getItem('gm_bls')||'{}')}catch(e){}
function blsValue(points,how,when){ // null until the month this release is about is there
  const p=points.filter(x=>/^M(0\d|1[0-2])$/.test(x.period)).sort((a,b)=>b.year-a.year||(b.period>a.period?1:-1)),d=new Date(when),want=d.getUTCFullYear()*12+d.getUTCMonth()-1;
  if(p.length<13||+p[0].year*12+ +p[0].period.slice(1)-1!==want)return null;const v=p.map(x=>+x.value);
  if(how=='diff')return Math.round(v[0]-v[1])+'K';if(how=='level')return v[0].toFixed(1)+'%';return ((v[0]/v[how=='mom'?1:12]-1)*100).toFixed(1)+'%'}
function fill(){if(WK&&WK.events)WK.events.forEach(e=>{const a=got[e.title+e.date];if(!a||e.actual)return;const n=s=>{const m=String(s||'').match(/-?\d+(\.\d+)?/);return m?+m[0]:null},x=n(a),f=n(e.forecast);e.actual=a;e.abw=f==null||Math.abs(x-f)<1e-9?0:(x>f)==(BLS[e.title][2]>0)?1:2})}
async function results(){
  if(!WK||!WK.events||document.hidden)return;const now=Date.now(),L=WK.events.filter(e=>BLS[e.title]&&!e.actual&&!got[e.title+e.date]&&now>Date.parse(e.date)+75e3&&now<Date.parse(e.date)+4*3600e3);if(!L.length)return;
  const k=L[0].date,n=asked[k]||0,due=[75,240,600,1500,5400][n];if(due==null||now<Date.parse(k)+due*1000)return;
  asked={[k]:n+1};try{localStorage.setItem('gm_bls',JSON.stringify(asked))}catch(e){}
  await Promise.all(L.filter(e=>e.date==k).map(async e=>{try{const r=await(await fetch('https://api.bls.gov/publicAPI/v1/timeseries/data/'+BLS[e.title][0])).json(),v=blsValue(r.Results.series[0].data,BLS[e.title][1],e.date);if(v)got[e.title+e.date]=v}catch(x){}}));fill()}
window.blsValue=blsValue;
load();setInterval(load,5*60000);setInterval(results,20000);setInterval(()=>drawCal(),60000);
})();
