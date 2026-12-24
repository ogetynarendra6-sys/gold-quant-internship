// When does gold move? Time-zone aware renderer
const G=window.GM, R=G.R, N=R.t.length, tip=document.getElementById('tip');
const $=id=>document.getElementById(id);
const NS='http://www.w3.org/2000/svg';
function el(tag,attrs,parent,text){const n=document.createElementNS(NS,tag);for(const k in attrs)n.setAttribute(k,attrs[k]);if(text!=null)n.textContent=text;parent&&parent.appendChild(n);return n}
function showTip(e,html){tip.innerHTML=html;tip.style.opacity=1;tip.style.left=Math.min(e.clientX+14,innerWidth-300)+'px';tip.style.top=(e.clientY+14)+'px'}
function hideTip(){tip.style.opacity=0}
const med=a=>{if(!a.length)return 0;const s=[...a].sort((x,y)=>x-y),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2};
const md=s=>s.replace(/\*\*(.+?)\*\*/g,'<b>$1</b>');
const fmtD=s=>new Date(s+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
const opIdx=n=>G.OPENS.findIndex(x=>x.startsWith(n));
const newsIdx=n=>G.NEWS.findIndex(x=>x.startsWith(n));

// ---------- countries & zones ----------
const C=[
['United States',[['Eastern (New York)','America/New_York'],['Central (Chicago)','America/Chicago'],['Mountain (Denver)','America/Denver'],['Mountain, no DST (Phoenix)','America/Phoenix'],['Pacific (Los Angeles)','America/Los_Angeles'],['Alaska (Anchorage)','America/Anchorage'],['Hawaii (Honolulu)','Pacific/Honolulu']]],
['India',[['India (Kolkata)','Asia/Kolkata']]],
['United Kingdom',[['London','Europe/London']]],
['Canada',[['Eastern (Toronto)','America/Toronto'],['Central (Winnipeg)','America/Winnipeg'],['Mountain (Edmonton)','America/Edmonton'],['Pacific (Vancouver)','America/Vancouver'],['Atlantic (Halifax)','America/Halifax']]],
['Australia',[['Sydney','Australia/Sydney'],['Melbourne','Australia/Melbourne'],['Brisbane','Australia/Brisbane'],['Adelaide','Australia/Adelaide'],['Perth','Australia/Perth']]],
['United Arab Emirates',[['Dubai','Asia/Dubai']]],
['Singapore',[['Singapore','Asia/Singapore']]],
['Hong Kong',[['Hong Kong','Asia/Hong_Kong']]],
['China',[['Shanghai','Asia/Shanghai']]],
['Japan',[['Tokyo','Asia/Tokyo']]],
['South Korea',[['Seoul','Asia/Seoul']]],
['Taiwan',[['Taipei','Asia/Taipei']]],
['Malaysia',[['Kuala Lumpur','Asia/Kuala_Lumpur']]],
['Indonesia',[['Jakarta','Asia/Jakarta']]],
['Thailand',[['Bangkok','Asia/Bangkok']]],
['Vietnam',[['Ho Chi Minh City','Asia/Ho_Chi_Minh']]],
['Philippines',[['Manila','Asia/Manila']]],
['Pakistan',[['Karachi','Asia/Karachi']]],
['Bangladesh',[['Dhaka','Asia/Dhaka']]],
['Sri Lanka',[['Colombo','Asia/Colombo']]],
['Nepal',[['Kathmandu','Asia/Kathmandu']]],
['Saudi Arabia',[['Riyadh','Asia/Riyadh']]],
['Qatar',[['Doha','Asia/Qatar']]],
['Kuwait',[['Kuwait City','Asia/Kuwait']]],
['Israel',[['Jerusalem','Asia/Jerusalem']]],
['Turkey',[['Istanbul','Europe/Istanbul']]],
['Russia',[['Moscow','Europe/Moscow']]],
['Germany',[['Berlin','Europe/Berlin']]],
['France',[['Paris','Europe/Paris']]],
['Switzerland',[['Zurich','Europe/Zurich']]],
['Netherlands',[['Amsterdam','Europe/Amsterdam']]],
['Italy',[['Rome','Europe/Rome']]],
['Spain',[['Madrid','Europe/Madrid']]],
['Ireland',[['Dublin','Europe/Dublin']]],
['South Africa',[['Johannesburg','Africa/Johannesburg']]],
['Nigeria',[['Lagos','Africa/Lagos']]],
['Kenya',[['Nairobi','Africa/Nairobi']]],
['Egypt',[['Cairo','Africa/Cairo']]],
['Mexico',[['Mexico City','America/Mexico_City']]],
['Brazil',[['Sao Paulo','America/Sao_Paulo']]],
['Argentina',[['Buenos Aires','America/Argentina/Buenos_Aires']]],
['New Zealand',[['Auckland','Pacific/Auckland']]],
['Universal time',[['UTC','UTC']]],
];
let ALLZ=[];try{ALLZ=Intl.supportedValuesOf('timeZone')}catch(e){ALLZ=[]}
C.push(['Other (all time zones)',ALLZ.map(z=>[z.replace(/_/g,' '),z])]);

// ---------- local time engine ----------
let TZ,TZLABEL,L,M=0,ORDER,P,REOPEN,WEEK,NOW;
function localize(tz){
  const f=new Intl.DateTimeFormat('en-US',{timeZone:tz,hour:'numeric',minute:'numeric',hour12:false,weekday:'short',year:'numeric',month:'2-digit',day:'2-digit'});
  const W={Sun:0,Mon:1,Tue:2,Wed:3,Thu:4,Fri:5,Sat:6};
  const toL=ts=>{const p={};for(const x of f.formatToParts(new Date(ts*1000)))p[x.type]=x.value;let hh=+p.hour%24;return{h:hh,m:+p.minute,wd:W[p.weekday],date:p.year+'-'+p.month+'-'+p.day}};
  L=R.t.map(toL);
  const mc={};L.forEach(x=>mc[x.m]=(mc[x.m]||0)+1);M=+Object.keys(mc).sort((a,b)=>mc[b]-mc[a])[0];
  window.toL=toL;
}
const tLabel=(h,full)=>{h=((h%24)+24)%24;const a=h%12||12,ap=h<12?'AM':'PM';return a+(M?':'+String(M).padStart(2,'0'):'')+(full===false?(h<12?'a':'p'):' '+ap)};
const shortH=h=>tLabel(h,false);
const rangeL=h=>tLabel(h)+' to '+tLabel(h+1);
const modeH=idxs=>{const c={};idxs.forEach(i=>c[L[i].h]=(c[L[i].h]||0)+1);const k=Object.keys(c).sort((a,b)=>c[b]-c[a])[0];return k==null?null:+k};
const opensAt=name=>{const k=opIdx(name),ids=[];for(let i=0;i<N;i++)if(R.op[i].includes(k))ids.push(i);return modeH(ids)};
const exactLocal=ts=>{const x=toL(ts);return tLabel(x.h).replace(/^(\d+)(:\d+)?/,(s,a)=>a+(x.m?':'+String(x.m).padStart(2,'0'):''))};
const why=i=>{const p=[];if(R.nw[i].length)p.push('News: '+R.nw[i].map(k=>G.NEWS[k]).join(' + '));if(R.op[i].length)p.push(R.op[i].map(k=>G.OPENS[k]).join(' + '));return p.length?p.join(' · '):'No scheduled reason (likely unscheduled headlines or big orders)'};
const kind=i=>R.nw[i].length?'news':R.op[i].length?'open':'none';

function profile(filter){
  const b=[...Array(24)].map(()=>[]);for(let i=0;i<N;i++)if(!filter||filter(i))b[L[i].h].push(i);
  return b.map((ids,h)=>{if(ids.length<(filter?3:30))return{h,closed:true,n:ids.length,rng:0};
    return{h,n:ids.length,rng:+med(ids.map(i=>R.rng[i])).toFixed(1),big:ids.reduce((a,i)=>a+R.big[i],0),tv:med(ids.map(i=>R.tv[i])),sp:+med(ids.map(i=>R.sp[i])).toFixed(1),up:+(ids.filter(i=>R.chg[i]>0).length/ids.length*100).toFixed(0),p:+(ids.reduce((a,i)=>a+R.big[i],0)/ids.length*100).toFixed(0)}});
}

// ---------- charts ----------
function bars(svg,items,opt={}){
  svg.innerHTML='';const W=svg.clientWidth||900,H=+svg.getAttribute('height'),Lm=opt.left||40,B=34,T=14,Rm=10;
  let max=opt.max||Math.max(...items.map(d=>d.v))*1.08;{const st=[1,2,5,8,10,20,25,50,100,200,250,500].find(v=>v*4>=max)||1000;max=st*4}
  const bw=(W-Lm-Rm)/items.length,y=v=>T+(H-T-B)*(1-v/max);
  for(let k=0;k<=4;k++){const v=max/4*k;el('line',{x1:Lm,x2:W-Rm,y1:y(v),y2:y(v),stroke:'#eee'},svg);el('text',{x:Lm-6,y:y(v)+4,'text-anchor':'end','font-size':11,fill:'#999'},svg,'$'+v.toFixed(0))}
  const ev=opt.every||(W<600?3:(items.length>24?2:1));
  items.forEach((d,i)=>{
    const r=el('rect',{x:Lm+i*bw+bw*.15,y:y(Math.max(d.v,0)),width:bw*.7,height:Math.max(1,y(0)-y(Math.max(d.v,0))),rx:3,fill:d.c||'var(--acc)',class:'grow',style:'animation-delay:'+(i*22)+'ms;cursor:'+(d.click?'pointer':'default')},svg);
    r.addEventListener('mousemove',e=>showTip(e,d.tip));r.addEventListener('mouseleave',hideTip);if(d.click)r.addEventListener('click',d.click);
    if(d.mark)el('text',{x:Lm+i*bw+bw/2,y:y(Math.max(d.v,0))-4,'text-anchor':'middle','font-size':11},svg,d.mark);
    if(i%ev==0)el('text',{x:Lm+i*bw+bw/2,y:H-B+16,'text-anchor':'middle','font-size':11,fill:'#777'},svg,d.x);
  });
  return {bw,Lm};
}
const colr=v=>v>=19?'var(--acc)':v>=15?'#f7a57a':'#d9d5cc';

function renderAll(){
  const P0=profile(); P=P0;
  REOPEN=opensAt('Market reopen'); ORDER=[...Array(24).keys()].map(k=>(REOPEN+k)%24).filter(h=>!P[h].closed);
  const open=ORDER.map(h=>P[h]);
  // best 3-hour block and second 2-hour block
  let best=null;for(let s=0;s+2<open.length;s++){const v=open[s].rng+open[s+1].rng+open[s+2].rng;if(!best||v>best.v)best={v,s}}
  const b0=open[best.s].h,b1=open[best.s+2].h;
  const inB=h=>[0,1,2].some(k=>open[best.s+k].h==h);
  let sec=null;for(let s=0;s+1<open.length;s++){if(Math.abs(s-best.s)<4)continue;const v=open[s].rng+open[s+1].rng;if(!sec||v>sec.v)sec={v,s}}
  const s0=open[sec.s].h;
  const allBig=open.reduce((a,p)=>a+p.big,0),blockBig=[0,1,2].reduce((a,k)=>a+open[best.s+k].big,0);
  const quiet=open.filter(p=>!inB(p.h)&&Math.abs(open.indexOf(p)-sec.s)>1).map(p=>p.rng);const quietMed=med(quiet);
  const thin=[...open].sort((a,b)=>a.tv-b.tv)[0], tight=[...open].sort((a,b)=>a.sp-b.sp)[0];
  const fomc=G.nn.find(x=>x.n=='FOMC'),nfp=G.nn.find(x=>x.n=='NFP'),cpi=G.nn.find(x=>x.n=='CPI');
  const fomcT=exactLocal(G.fomc[G.fomc.length-1]);
  const cpiT=exactLocal(G.newsat.find(x=>x[1].startsWith('CPI'))[0]);
  const ups=open.filter(p=>p.h!=REOPEN).map(p=>p.up);
  const blockL=tLabel(b0)+' to '+tLabel(b1+1);
  $('hero').innerHTML=`Gold moves most from<br><span class="hl">${tLabel(b0)} to ${tLabel(b1+1)}</span><small>${TZLABEL} time</small>`;
  $('tzname').textContent=TZLABEL+' time';
  $('r0').textContent=fmtD(G.TD[0]); $('r1').textContent=fmtD(G.TD[G.TD.length-1]);
  const busy=Math.max(...open.map(p=>p.rng));
  $('stats').innerHTML=[[N,0,'','','Trading hours measured'],[G.TD.length,0,'','','Trading days analysed'],[busy,0,'$','/hr','Typical range, busiest hour'],[fomc.rng/fomc.base,1,'','x','Fed decision hour vs normal']].map(s=>`<div class="stat"><b data-n="${s[0]}" data-d="${s[1]}" data-pre="${s[2]}" data-suf="${s[3]}">${s[2]}${(+s[0]).toLocaleString('en-US',{minimumFractionDigits:s[1],maximumFractionDigits:s[1]})}${s[3]}</b><span>${s[4]}</span></div>`).join('');
  const sh=opensAt('Shanghai');
  const take=[
   [`The main event: ${blockL}`,`US data (${cpiT}), the COMEX gold open and the New York stock open stack up here. These hours average <b>$${Math.min(...[0,1,2].map(k=>open[best.s+k].rng)).toFixed(0)} to $${Math.max(...[0,1,2].map(k=>open[best.s+k].rng)).toFixed(0)}</b> per hour and hold <b>${Math.round(blockBig/allBig*100)}%</b> of all big hours.`],
   [`Second window: ${tLabel(s0)} to ${tLabel(open[sec.s+1].h+1)}`,`${sh!=null&&(sh==s0||sh==open[sec.s+1].h)?'The Shanghai gold open (Asia\'s main session) drives this window. ':''}It runs about <b>$${open[sec.s].rng.toFixed(0)} to $${open[sec.s+1].rng.toFixed(0)}</b> per hour. Outside these two windows a typical hour is only about <b>$${quietMed.toFixed(0)}</b>.`],
   ['Fed days are in a league of their own',`On FOMC days the decision comes at <b>${fomcT}</b>. That hour moves about <b>$${fomc.rng.toFixed(0)}</b> versus <b>$${fomc.base.toFixed(0)}</b> normally (${(fomc.rng/fomc.base).toFixed(1)}x). The jobs report (NFP) hour: <b>$${nfp.rng.toFixed(0)}</b> vs <b>$${nfp.base.toFixed(0)}</b>. CPI moves gold less (${(cpi.rng/cpi.base).toFixed(1)}x); PPI and JOLTS barely matter.`],
   ['Time of day does not tell you direction',`In almost every hour, gold closed up about <b>half</b> the time (${Math.min(...ups)} to ${Math.max(...ups)}%). Active hours give bigger moves, not a buy edge. The reopen hour (${tLabel(REOPEN)}) can look one-sided only because of reopening gaps.`],
   [`Avoid ${rangeL(thin.h)}`,`This is the last hour before the daily break. Volume collapses and spreads are the widest of the day (${thin.sp.toFixed(0)} points vs ${tight.sp.toFixed(0)} at ${tLabel(tight.h)}).`],
   ['Weekdays are similar',`Median daily range: ${Object.entries(G.wd).map(([k,v])=>k.slice(0,3)+' $'+v.toFixed(0)).join(', ')}. Wednesday is slightly wilder (Fed days are Wednesdays). The hour matters far more than the day.`]];
  $('take').innerHTML=take.map((t,i)=>`<div class="card"><div class="n">${String(i+1).padStart(2,'0')}</div><h3>${t[0]}</h3><p>${t[1]}</p></div>`).join('');
  drawHours(); drawNews(); drawWeek(); drawMonths(); drawTop(); drawLive(); if(window.fxCount)fxCount();
}
function drawHours(){
  const items=ORDER.map(h=>{const p=P[h];return{x:shortH(h),v:p.rng,c:colr(p.rng),tip:`<b>${rangeL(h)}</b><br>Typical range: $${p.rng}<br>Big hours: ${p.big}<br>Activity (ticks): ${Math.round(p.tv).toLocaleString()}<br>Spread: ${p.sp} pts<br>Closed up: ${p.up}% of the time`}});
  const svg=$('hourchart'),g=bars(svg,items),W=svg.clientWidth;
  const marks=[['Reopen',REOPEN],['Shanghai',opensAt('Shanghai')],['London',opensAt('London open')],['US news',toL(G.newsat.find(x=>x[1].startsWith('CPI'))[0]).h],['NY open',opensAt('New York stock')]];
  const nw=nowLocal(),ni=ORDER.indexOf(nw.h);if(ni>=0){const r=svg.querySelectorAll('rect')[ni];if(r){r.setAttribute('stroke','#0f0f0f');r.setAttribute('stroke-width','2')}el('text',{x:g.Lm+ni*g.bw+g.bw/2,y:+svg.getAttribute('height')-2,'text-anchor':'middle','font-size':10,'font-weight':700,fill:'#0f0f0f'},svg,'NOW')}
  const used={};marks.forEach(([n,h])=>{const i=ORDER.indexOf(h);if(i<0)return;if(W<600&&(n=='Reopen'||n=='London'))return;const row=used[i-1]||used[i]?40:26;used[i]=1;el('text',{x:g.Lm+i*g.bw+g.bw/2,y:row,'text-anchor':'middle','font-size':10,fill:'#b4470f','font-weight':600},svg,n)});
}
function drawNews(){const svg=$('newschart');svg.innerHTML='';const W=svg.clientWidth||900,rowH=44,Lm=90,max=Math.max(...G.nn.map(n=>n.rng))*1.1,sx=v=>Lm+(W-Lm-(W<600?150:290))*v/max;
 G.nn.forEach((n,i)=>{const y=14+i*rowH;el('text',{x:0,y:y+20,'font-size':14,'font-weight':600},svg,n.n);
  el('rect',{x:Lm,y:y,width:sx(n.base)-Lm,height:14,rx:3,fill:'#d9d5cc',class:'growx',style:'animation-delay:'+(i*90)+'ms'},svg);el('rect',{x:Lm,y:y+17,width:sx(n.rng)-Lm,height:14,rx:3,fill:'var(--blue)',class:'growx',style:'animation-delay:'+(i*90+60)+'ms'},svg);
  el('text',{x:sx(n.base)+6,y:y+11,'font-size':12,fill:'#777'},svg,`$${n.base} normal`);
  el('text',{x:sx(n.rng)+6,y:y+28,'font-size':12,fill:'var(--blue)','font-weight':600},svg,`$${n.rng} on news (${(n.rng/n.base).toFixed(1)}x, ${n.cnt} releases)`)});
 svg.setAttribute('height',14+G.nn.length*rowH)}
function drawWeek(){
  const names=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const cells=names.map((_,wd)=>profile(i=>L[i].wd==wd));WEEK=cells;NOW=nowLocal();
  const lvl=c=>c.closed||c.n<5?'closed':c.rng>=19?'act':c.rng>=15?'good':c.rng<10?'avoid':'quiet';
  const col={act:'var(--acc)',good:'#f7a57a',quiet:'#ece8e0',avoid:'#fbe4e4',closed:'repeating-linear-gradient(45deg,#ddd,#ddd 3px,#fff 3px,#fff 6px)'};
  const nm={act:'Be active',good:'Good',quiet:'Quiet',avoid:'Avoid',closed:'Market closed'};
  let html='<div class="wk"><div></div>'+[...Array(24).keys()].map(h=>`<div class="hl">${shortH(h)}</div>`).join('');
  names.forEach((n,di)=>{html+=`<div class="rl">${n.slice(0,3)}</div>`+cells[di].map((c,h)=>`<div class="c${NOW&&NOW.wd==di&&NOW.h==h?' now':''}" data-d="${di}" data-h="${h}" style="--i:${di*24+h};background:${col[lvl(c)]}"></div>`).join('')});
  $('week').innerHTML=html+'</div>';
  document.querySelectorAll('.wk .c').forEach(e=>{const di=+e.dataset.d,h=+e.dataset.h,c=cells[di][h];
    e.addEventListener('mousemove',ev=>showTip(ev,`<b>${names[di]} ${rangeL(h)}</b><br>${nm[lvl(c)]}`+(lvl(c)!='closed'?`<br>Typical range: $${c.rng}<br>Chance of a big move: ${c.p}%<br>Closed up: ${c.up}% of the time`:'')));e.addEventListener('mouseleave',hideTip)});
  const wins=(cs,test)=>{const out=[];let st=null;for(let h=0;h<=24;h++){const ok=h<24&&lvl(cs[h])!='closed'&&test(cs[h]);if(ok&&st===null)st=h;if(!ok&&st!==null){out.push([st,h]);st=null}}return out};
  const f=w=>tLabel(w[0])+' to '+tLabel(w[1]);
  const firstOpen=cs=>cs.findIndex(c=>lvl(c)!='closed'), lastOpen=cs=>23-[...cs].reverse().findIndex(c=>lvl(c)!='closed');
  $('plan').innerHTML='<div class="plan">'+names.map((n,di)=>{const cs=cells[di];
    if(cs.every(c=>lvl(c)=='closed'))return `<div class="row${NOW&&NOW.wd==di?' today':''}"><b>${n}</b><div class="hint">Market closed. Rest day.</div></div>`;
    const act=wins(cs,c=>c.rng>=19),good=wins(cs,c=>c.rng>=15&&c.rng<19);
    const fo=firstOpen(cs),lo=lastOpen(cs);let note='';
    if(lvl(cs[0])=='closed'&&fo>0)note=`<div class="hint">Market opens ${tLabel(fo)}. The first hour after the weekend is jumpy because of gaps.</div>`;
    else if(lvl(cs[23])=='closed'&&lo<23&&cells[(di+1)%7].every(c=>lvl(c)=='closed'))note=`<div class="hint">Market closes for the weekend at ${tLabel(lo+1)}.</div>`;
    return `<div class="row${NOW&&NOW.wd==di?' today':''}"><b>${n}</b><div>${[...act.map(w=>[w,'']),...good.map(w=>[w,' g'])].sort((x,y)=>x[0][0]-y[0][0]).map(([w,c])=>`<span class="win${c}">${f(w)}</span>`).join('')}${(!act.length&&!good.length)?'<span class="hint">Mostly quiet.</span>':''}${note}</div></div>`}).join('')
    +'</div><p class="hint" style="margin-top:10px">Orange = be active (typical hour $19 or more). Beige = good ($15 to $19). Everything else is quiet.</p>';
}
// months / days
let curM=null,curD=null;
const recsOf=td=>{const a=[];for(let i=0;i<N;i++)if(R.td[i]==td)a.push(i);return a};
function drawMonths(){
  const months=Object.keys(G.months),maxM=Math.max(...months.map(m=>G.months[m].rng));
  $('months').innerHTML=months.map(m=>{const o=G.months[m],dt=new Date(m+'-15T12:00:00Z');return `<div class="mcard" data-m="${m}"><div class="mn">${dt.toLocaleDateString('en-US',{month:'short',timeZone:'UTC'})} '${m.slice(2,4)}</div><div class="mm">$${o.rng.toFixed(0)}/day · <span class="${o.chg>=0?'up':'dn'}">${o.chg>=0?'+':''}${o.chg}%</span></div><div class="heat"><div style="width:${o.rng/maxM*100}%"></div></div></div>`}).join('');
  document.querySelectorAll('.mcard').forEach(c=>c.onclick=()=>openMonth(c.dataset.m,true));
  openMonth(curM||months[months.length-1],false); if(curD!=null)openDay(curD,false);
}
function openMonth(m,scroll){
  curM=m;curD=null;document.querySelectorAll('.mcard').forEach(c=>c.classList.toggle('on',c.dataset.m==m));
  const o=G.months[m],title=new Date(m+'-15T12:00:00Z').toLocaleDateString('en-US',{month:'long',year:'numeric',timeZone:'UTC'});
  const set=new Set(o.days),prof=profile(i=>set.has(R.td[i]));
  const op=ORDER.filter(h=>!prof[h].closed).map(h=>prof[h]);
  const act=[...op].sort((a,b)=>b.rng-a.rng).slice(0,3),qu=[...op].filter(p=>p.h!=REOPEN).sort((a,b)=>a.rng-b.rng).slice(0,3);
  const W=G.days[o.wild];
  const txt=[`Most active hours: **${act.map(p=>rangeL(p.h)).join(', ')}**. Quietest: ${qu.map(p=>rangeL(p.h)).join(', ')}.`,
    o.nd!=null?`News days: median daily range $${o.nd.toFixed(0)} vs $${o.od.toFixed(0)} on normal days.`:`Median daily range $${o.od.toFixed(0)}.`,
    `Wildest day: ${fmtD(W.d)} ($${W.rng.toFixed(0)} range, ${W.pct>0?'+':''}${W.pct}%). Gold ${o.chg>=0?'rose':'fell'} ${Math.abs(o.chg)}% this month.`];
  $('mpanel').innerHTML=`<div class="card"><h3>${title}</h3><div class="hint">Daily range in $. <span class="up">Green</span> = gold closed up, <span class="dn">red</span> = down, "N" = US news day. <b>Click a bar</b> to open the day.</div>
  <svg id="mchart" width="100%" height="240"></svg><div class="ins">${txt.map(t=>'<p>'+md(t)+'</p>').join('')}</div>
  <div class="hint" style="margin-top:6px">Typical range per hour this month:</div><svg id="mprof" width="100%" height="150"></svg></div>`;
  bars($('mchart'),o.days.map(di=>{const x=G.days[di];return{x:x.d.slice(8),v:x.rng,c:x.chg>=0?'var(--up)':'var(--dn)',mark:x.news?'N':'',click:()=>openDay(di,true),tip:`<b>${fmtD(x.d)}</b><br>Range: $${x.rng}<br>Change: ${x.chg>0?'+':''}${x.chg} (${x.pct}%)${x.news?'<br>US news day':''}<br><i>Click to open</i>`}}),{every:1});
  bars($('mprof'),ORDER.map(h=>({x:shortH(h),v:prof[h].rng,c:colr(prof[h].rng),tip:`${rangeL(h)}: $${prof[h].rng} typical`})));
  $('dpanel').innerHTML='';if(scroll)$('mpanel').scrollIntoView({behavior:'smooth',block:'start'});
}
function openDay(di,scroll){
  curD=di;const x=G.days[di],ids=recsOf(di).sort((a,b)=>R.t[a]-R.t[b]);
  const big=ids.filter(i=>R.big[i]).sort((a,b)=>R.rng[b]-R.rng[a]),top=[...ids].sort((a,b)=>R.rng[b]-R.rng[a])[0];
  const wdN=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const hl=i=>wdN[L[i].wd]+' '+rangeL(L[i].h);
  const txt=[`Biggest hour: **${hl(top)}**, $${R.rng[top].toFixed(0)} range (${(R.x[top]||0).toFixed(1)}x normal), ${R.chg[top]>0?'up':'down'} $${Math.abs(R.chg[top]).toFixed(0)}. Why: ${why(top)}.`];
  if(big.length>1)txt.push('Other big hours: '+big.slice(1,4).map(i=>`${hl(i)} ($${R.rng[i].toFixed(0)}, ${kind(i)=='news'?'news':kind(i)=='open'?'session open':'no clear reason'})`).join(', ')+'.');
  if(!big.length)txt.push('No hour was unusually big: a normal or quiet day.');
  const cls=k=>k, kn=k=>k=='news'?'News':k=='open'?'Session open':'No clear reason';
  const list=(big.length?big.slice(0,6):[...ids].sort((a,b)=>R.rng[b]-R.rng[a]).slice(0,3)).map(i=>`<div class="row"><div><b>${hl(i)}</b><br><span class="pill ${cls(kind(i))}">${kn(kind(i))}</span></div><div><b>$${R.rng[i].toFixed(0)}</b><br><span class="${R.chg[i]>=0?'up':'dn'}">${R.chg[i]>=0?'Up':'Down'} $${Math.abs(R.chg[i]).toFixed(0)}</span></div><div>${why(i)}${R.x[i]?`<br><span class="hint">${R.x[i]}x a normal hour</span>`:''}</div></div>`).join('');
  const m15=x.m15.length?`<div class="hint" style="margin-top:14px"><b>Biggest 15-minute candles:</b> ${x.m15.map(c=>`${exactLocal(c[0])} ($${c[1].toFixed(0)}, ${c[2]>=0?'up':'down'})`).join(' · ')}</div>`:'';
  $('dpanel').innerHTML=`<div class="card"><h3>${fmtD(x.d)}${x.news?' · US news day':''}</h3><div class="hint">Trading day from the reopen (${tLabel(REOPEN)} the evening before) to the daily break. Open $${x.o} to close $${x.c} · <span class="${x.chg>=0?'up':'dn'}">${x.chg>=0?'+':''}${x.chg} (${x.pct}%)</span> · range $${x.rng}</div>
  <svg id="dchart" width="100%" height="230"></svg><div class="ins">${txt.map(t=>'<p>'+md(t)+'</p>').join('')}</div>
  <h3 style="margin-top:18px">${big.length?'Big hours and why'+(big.length>6?' (top 6 of '+big.length+')':''):'Most active hours'}</h3><div class="biglist">${list}</div>${m15}</div>`;
  bars($('dchart'),ids.map(i=>({x:shortH(L[i].h),v:R.rng[i],c:R.big[i]?(kind(i)=='news'?'var(--blue)':'var(--acc)'):'#d9d5cc',mark:kind(i)=='news'?'N':'',tip:`<b>${hl(i)}</b><br>Range $${R.rng[i]} · ${R.chg[i]>=0?'up':'down'} $${Math.abs(R.chg[i])}<br>${R.x[i]?R.x[i]+'x normal<br>':''}${why(i)}`})));
  if(scroll)$('dpanel').scrollIntoView({behavior:'smooth',block:'start'});
}
// top table
let filt='all';
const F=[['all','All'],['news','News'],['open','Session open'],['none','No clear reason'],['up','Up moves'],['dn','Down moves']];
$('filters').innerHTML=F.map(f=>`<button data-f="${f[0]}" class="${f[0]=='all'?'on':''}">${f[1]}</button>`).join('');
document.querySelectorAll('#filters button').forEach(b=>b.onclick=()=>{filt=b.dataset.f;document.querySelectorAll('#filters button').forEach(x=>x.classList.toggle('on',x==b));drawTop()});
const TOP=[...Array(N).keys()].sort((a,b)=>R.rng[b]-R.rng[a]).slice(0,30);
function drawTop(){const rows=TOP.filter(i=>filt=='all'||kind(i)==filt||(filt=='up'&&R.chg[i]>0)||(filt=='dn'&&R.chg[i]<0));
 $('toptable').innerHTML='<tr><th>Trading day</th><th>Hour</th><th>Range</th><th>Move</th><th>Why</th></tr>'+rows.map(i=>{const d=G.days[R.td[i]];return `<tr class="click" data-i="${i}"><td>${fmtD(d.d)}</td><td>${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][L[i].wd]} ${rangeL(L[i].h)}</td><td><b>$${R.rng[i].toFixed(0)}</b></td><td class="${R.chg[i]>=0?'up':'dn'}">${R.chg[i]>=0?'Up':'Down'} $${Math.abs(R.chg[i]).toFixed(0)}</td><td>${why(i)}</td></tr>`}).join('');
 document.querySelectorAll('#toptable tr.click').forEach(t=>t.onclick=()=>{const i=+t.dataset.i;openMonth(G.days[R.td[i]].d.slice(0,7),false);openDay(R.td[i],true)});}

// ---------- picker ----------
const cSel=$('country'),zSel=$('zone');
cSel.innerHTML=C.map((c,i)=>`<option value="${i}">${c[0]}</option>`).join('');
function fillZones(ci,tz){zSel.innerHTML=C[ci][1].map(z=>`<option value="${z[1]}">${z[0]}</option>`).join('');if(tz)zSel.value=tz}
function findCountry(tz){for(let i=0;i<C.length;i++)if(C[i][1].some(z=>z[1]==tz))return i;return C.length-1}
function setTZ(tz,push){
  TZ=tz;window.GM_TZ=tz;const ci=findCountry(tz);cSel.value=ci;fillZones(ci,tz);
  const z=C[ci][1].find(z=>z[1]==tz);TZLABEL=(C[ci][0]=='Other (all time zones)'||C[ci][1].length>1)?(z?z[0]:tz):(C[ci][0]=='Universal time'?'UTC':z[0]);
  if(push){try{localStorage.setItem('gm_zone',tz)}catch(e){}const u=new URL(location);u.searchParams.set('tz',tz);history.replaceState(null,'',u)}
  const now=new Date().toLocaleTimeString('en-US',{timeZone:tz,hour:'numeric',minute:'2-digit',timeZoneName:'short'});
  $('tznow').textContent='Now '+now;
  localize(tz);renderAll();if(window.drawNewsLive)drawNewsLive();
}
cSel.onchange=()=>{const ci=+cSel.value;fillZones(ci);setTZ(zSel.value,true)};
zSel.onchange=()=>setTZ(zSel.value,true);
let start=new URL(location).searchParams.get('tz');
if(!start){try{start=localStorage.getItem('gm_zone')}catch(e){}}
if(!start)start=Intl.DateTimeFormat().resolvedOptions().timeZone||'America/New_York';
try{new Intl.DateTimeFormat('en-US',{timeZone:start})}catch(e){start='America/New_York'}
setTZ(start,false);
addEventListener('resize',()=>{clearTimeout(window._r);window._r=setTimeout(()=>{drawHours();drawNews()},150)});

// ---------- live "right now" card ----------
function nowLocal(){if(!TZ)return null;const W={Sun:0,Mon:1,Tue:2,Wed:3,Thu:4,Fri:5,Sat:6};const p={};
  for(const x of new Intl.DateTimeFormat('en-US',{timeZone:TZ,hour:'numeric',hour12:false,weekday:'short'}).formatToParts(new Date(Date.now()-M*60000)))p[x.type]=x.value;
  return{wd:W[p.weekday],h:+p.hour%24}}
function drawLive(){
  const n=nowLocal();if(!n||!WEEK)return;NOW=n;
  const lv=c=>c.closed||c.n<5?'closed':c.rng>=19?'act':c.rng>=15?'good':c.rng<10?'avoid':'quiet';
  const nm={act:'Be active',good:'Good',quiet:'Quiet',avoid:'Avoid',closed:'Market closed'};
  const c=WEEK[n.wd][n.h],l=lv(c);
  let nx=null;for(let k=1;k<=168;k++){const wd=(n.wd+Math.floor((n.h+k)/24))%7,h=(n.h+k)%24;if(lv(WEEK[wd][h])=='act'){nx={wd,h,k};break}}
  const dn=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const nxT=nx?(nx.wd==n.wd&&nx.k<24?'today':nx.wd==(n.wd+1)%7&&nx.k<48?'tomorrow':dn[nx.wd])+' at '+tLabel(nx.h):'';
  const inH=nx&&nx.k<24?`in about ${nx.k} hour${nx.k>1?'s':''}`:'';
  const head=l=='closed'?'The gold market is closed right now':`This hour gold usually moves <span class="num">$${c.rng.toFixed(0)}</span>`;
  const today=WEEK[n.wd],mx=Math.max(1,...today.map(y=>y.closed?0:y.rng));
  const bars=today.map((x,h)=>{const v=lv(x),ht=v=='closed'?4:Math.max(6,x.rng/mx*100);return `<i class="${v=='act'?'a':v=='good'?'g':''}${h==n.h?' now':''}" style="height:${ht}%;animation-delay:${h*30}ms" title="${rangeL(h)}"></i>`}).join('');
  $('live').innerHTML=`<div class="top"><div><div class="k"><span class="dot"></span>Right now, ${dn[n.wd]} ${rangeL(n.h)}</div><div class="big">${head}<span class="lvl ${l}">${nm[l]}</span></div></div>
   <div class="nx">${l=='act'?'<b>This is a prime window.</b><br>Big moves are most likely now.':nx?`Next prime window<br><b>${nxT}</b>${inH?' ('+inH+')':''}`:''}</div></div>
   <div class="spark">${bars}</div><div class="sparkx">${today.map((_,h)=>`<span>${h%3==0?shortH(h):''}</span>`).join('')}</div>
   <div class="hint" style="margin-top:8px">Typical range for each hour on ${dn[n.wd]}s. Orange = be active.</div>`;
}
setInterval(()=>{const n=nowLocal();if(n&&NOW&&(n.h!=NOW.h||n.wd!=NOW.wd)){drawWeek();drawLive();drawHours()}
  const t=new Date().toLocaleTimeString('en-US',{timeZone:TZ,hour:'numeric',minute:'2-digit',timeZoneName:'short'});$('tznow').textContent='Now '+t},30000);

// ---------- effects ----------
(function(){
  const prog=$('prog'),nav=$('nav');
  const onScroll=()=>{const h=document.documentElement;prog.style.width=(h.scrollTop/Math.max(1,h.scrollHeight-h.clientHeight)*100)+'%';nav.classList.toggle('sc',h.scrollTop>10)};
  addEventListener('scroll',onScroll,{passive:true});onScroll();
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  if('IntersectionObserver' in window){
    const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}}),{threshold:.05,rootMargin:'0px 0px -60px 0px'});
    document.querySelectorAll('.reveal').forEach(x=>io.observe(x));
    const links=[...document.querySelectorAll('.links a[href^="#"]')];
    const so=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting)links.forEach(a=>a.classList.toggle('on',a.getAttribute('href')=='#'+e.target.id))}),{rootMargin:'-45% 0px -50% 0px'});
    links.forEach(a=>{const t=document.querySelector(a.getAttribute('href'));if(t)so.observe(t)});
  }else document.querySelectorAll('.reveal').forEach(x=>x.classList.add('in'));
  let counted=false;
  window.fxCount=function(){if(reduce||counted)return;counted=true;document.querySelectorAll('.stat b[data-n]').forEach(b=>{const n=+b.dataset.n,d=+b.dataset.d,t0=performance.now(),dur=1400;
    const f=t=>{const k=Math.min(1,(t-t0)/dur),e=1-Math.pow(1-k,3);b.textContent=b.dataset.pre+(n*e).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d})+b.dataset.suf;if(k<1)requestAnimationFrame(f)};requestAnimationFrame(f)})};
  fxCount();
})();
