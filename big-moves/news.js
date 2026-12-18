// Live USD calendar + gold headlines + historical reaction guide
(function(){
const $=id=>document.getElementById(id);
let ST=null,WK=null,HL=null;
const FAM=[['ADP','ADP '],['NFP','Non-Farm Employment Change'],['NFP','Unemployment Rate'],['NFP','Average Hourly Earnings'],['CPI','CPI'],['PPI','PPI'],
 ['Retail Sales','Retail Sales'],['ISM Manufacturing','ISM Manufacturing'],['ISM Services','ISM Services'],['JOLTS','JOLTS'],['Jobless Claims','Unemployment Claims'],
 ['GDP','GDP'],['PCE','PCE'],['FOMC','Federal Funds Rate'],['FOMC','FOMC'],['UoM Sentiment','UoM'],['Flash PMI','Flash'],['Philly Fed','Philly'],['Empire State','Empire'],
 ['Durable Goods','Durable'],['Consumer Confidence','CB Consumer'],['Home Sales','Home Sales'],['Employment Cost','Employment Cost'],['Richmond Fed','Richmond']];
const fam=t=>{for(const [f,k] of FAM)if(t.includes(k))return f;return null};
const tz=()=>window.GM_TZ||Intl.DateTimeFormat().resolvedOptions().timeZone;
const fmtT=d=>d.toLocaleString('en-US',{timeZone:tz(),weekday:'short',hour:'numeric',minute:'2-digit'});
const ago=s=>{const m=Math.round((Date.now()/1000-s)/60);return m<60?m+'m ago':m<1440?Math.round(m/60)+'h ago':Math.round(m/1440)+'d ago'};
const until=ms=>{const m=Math.round(ms/60000);if(m<60)return 'in '+m+'m';const h=Math.floor(m/60);return h<48?`in ${h}h ${m%60}m`:`in ${Math.round(h/24)} days`};
const esc=s=>String(s||'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const money=v=>(v<0?'-':'+')+'$'+Math.abs(v);
const pct=(a,b)=>b?Math.round(a/b*100):null;

function guide(f){
  const s=ST&&ST.stats[f];if(!s)return '<div class="g-row hint">No history for this release yet.</div>';
  if(f=='FOMC')return `<div class="g-row"><b>Typical 30-min range: $${s.rng30}</b>. Direction depends on the Fed's tone (rate path, dots, press conference), not on a forecast number. Expect two-way swings.</div>`;
  const all=ST.all,useAll=s.nsurp<8;
  const bd=useAll?pct(all.b_down,all.nb):pct(s.b_down,s.nb),wu=useAll?pct(all.w_up,all.nw):pct(s.w_up,s.nw);
  const bn=useAll?`all US news: ${all.b_down} of ${all.nb}`:`${s.b_down} of ${s.nb} times`+(s.b_avg!=null?`, avg ${money(s.b_avg)}`:'');
  const wn=useAll?`all US news: ${all.w_up} of ${all.nw}`:`${s.w_up} of ${s.nw} times`+(s.w_avg!=null?`, avg ${money(s.w_avg)}`:'');
  return `<div class="g-grid">
   <div class="g-c dn"><span>If better for USD</span><b>Gold down ${bd!=null?bd+'%':'?'}</b><em>${bn}</em></div>
   <div class="g-c up"><span>If worse for USD</span><b>Gold up ${wu!=null?wu+'%':'?'}</b><em>${wn}</em></div>
   <div class="g-c"><span>Typical 30-min range</span><b>$${s.rng30}</b><em>${s.n} releases measured</em></div></div>`;
}
function verdict(e,f){
  if(!e.actual)return '';
  const s=ST&&ST.stats[f];
  if(!e.abw)return `<div class="verdict n">Actual ${esc(e.actual)} vs forecast ${esc(e.forecast||'none')}: in line. No clear dollar surprise.</div>`;
  const better=e.abw==1,p=s?(better?pct(s.b_down,s.nb):pct(s.w_up,s.nw)):null;
  return `<div class="verdict ${better?'dn':'up'}">Actual <b>${esc(e.actual)}</b> vs forecast ${esc(e.forecast)}: <b>${better?'better':'worse'} for USD</b>, so gold bias is <b>${better?'DOWN':'UP'}</b>${p!=null?` (happened ${p}% of the time before)`:''}.</div>`;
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
    return `<div class="ev${hi?' hi':''}${live?' live':''}${i===0&&!live&&t>now?' next':''}">
      <div class="ev-h"><div><div class="ev-t">${fmtT(g.d)} <span class="cd">${t>now?until(t-now):live?'Just released':''}</span></div>
      <div class="ev-n"><i class="imp ${hi?'h':'m'}"></i>${g.items.map(x=>esc(x.title)).join(', ')}</div></div>
      ${g.f?`<span class="fam">${g.f}</span>`:''}</div>
      <div class="ev-d">${g.items.map(x=>`<span>${esc(x.title.replace(/ m\/m| y\/y| q\/q/,m=>m))}: F <b>${esc(x.forecast||'-')}</b> P ${esc(x.previous||'-')}${x.actual?` A <b>${esc(x.actual)}</b>`:''}</span>`).join('')}</div>
      ${verdict(main,g.f)}${g.f?guide(g.f):''}${g.f?past(g.f):''}</div>`};
  box.innerHTML=(up.length?up.slice(0,8).map(card).join(''):'<div class="hint">No more high or medium USD events this week.</div>')
   +(done.length?`<details class="donebox"><summary>Earlier this week (${done.length})</summary>${done.map(card).join('')}</details>`:'')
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
  [ST,WK,HL]=await Promise.all([ST?Promise.resolve(ST):j('news/stats.json'),j('news/week.json'),j('news/headlines.json')]);
  drawRule();drawCal();drawHL();
}
window.drawNewsLive=()=>{drawCal();drawHL()};
load();setInterval(load,5*60000);setInterval(()=>drawCal(),60000);
})();
