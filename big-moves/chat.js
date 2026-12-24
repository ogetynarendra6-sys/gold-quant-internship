// Ask AI: open-source LLM. Default = Gemma 4 on Cloudflare Workers AI (worker scripts/ai-worker.js).
// Backup / private mode = Qwen3.5 via WebLLM running inside the visitor's browser.
// The model only sees a compact text snapshot of this page's live data (RAG-style context).
(function(){
const WORKER='https://gold-hours-ai.ogetynarendra6.workers.dev';
const WEBLLM=new URL('vendor/web-llm-0.2.89.js',location.href).href;
const MODELS={fast:['Qwen3.5-2B-q4f16_1-MLC','Qwen3.5-2B-q4f32_1-MLC','about 1.3 GB'],smart:['Qwen3.5-4B-q4f16_1-MLC','Qwen3.5-4B-q4f32_1-MLC','about 2.6 GB']};
const LIVE=window.liveChat||null; // set by live.js on the live chart page
const QS=LIVE?LIVE.questions:['What news is today and who is favoured, gold or USD?','When should I be at the screen today?','What happens to gold after NFP?','Which hours should I avoid?'];
let engine=null,busy=false,hist=[];
const esc=s=>String(s||'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const md=s=>esc(s).replace(/^#+\s*(.+)$/gm,'<b>$1</b>').replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/^\s*[*-]\s+/gm,'• ').replace(/\n{2,}/g,'\n').replace(/\n/g,'<br>');
// The visitor's language: Telugu script, Telugu typed in English letters, or whatever else they wrote in.
const TELUGU=/\b(enti|ento|emi|emiti|ela|ila|ala|enduku|endukante|ippudu|eppudu|ekkada|entha|enta|evaru|undi|unda|undha|undi|unnadi|unnayi|kada|kadha|ledu|ledha|leda|kavali|cheppu|cheppandi|chey|cheyi|cheyali|cheyyi|cheyyali|konala|konali|konna|kona|ammala|ammali|perugutunda|perugutundi|peruguthunda|peruguthundi|perugutada|taggutunda|taggutundi|tagguthunda|tagguthundi|veltundi|velthundi|veltunda|velthunda|vellali|paiki|kindiki|kindaki|nenu|naku|naaku|manam|manaku|meeru|nuvvu|bangaram|dhara|ra|raa|avutundi|avuthundi|avunu|chala|baga|inka|kuda|matrame|entra|tisukovala|teesukovala|teesko|tisko)\b/gi;
let lang='';
function tongue(q){
  if(/[\u0C00-\u0C7F]/.test(q))return 'te';
  const n=(q.match(TELUGU)||[]).length,w=q.trim().split(/\s+/).length;
  if(n&&(n>1||w<=4))return 'tl';
  return w<=2&&lang?lang:''; // "why?" or "ok" keeps the language of the chat
}
const SPEAK={te:'Write the whole reply in simple spoken Telugu, in Telugu script. Keep trading words such as entry, support, resistance, stop and target in English.',
  tl:'The visitor typed Telugu in English letters. Write the whole reply the same way: simple spoken Telugu in English letters, with trading words in English. Do not use Telugu script.',
  '':'Reply in the same language as the last question.'};

const ui=document.createElement('div');ui.id='ai';
ui.innerHTML=`<button class="ai-fab" id="aiFab" aria-label="Ask AI"><span class="ai-spark"></span>Ask AI</button>
<div class="ai-panel" id="aiPanel" role="dialog" aria-label="Ask Gold Hours AI">
 <div class="ai-head"><div><b>Ask Gold Hours AI</b><small id="aiSub">Free Gemma 4 model. Reads this page live.</small></div><button class="ai-x" id="aiX" aria-label="Close">&times;</button></div>
 <div class="ai-body" id="aiBody">
  <div class="ai-start" id="aiStart" hidden>
   <p><b>Private mode.</b> Run a smaller open-source model inside your own browser instead.</p>
   <p class="hint">The AI model (Qwen3.5, open source) downloads once to your browser, then works privately on your device. Nothing you type is sent to a server. Works best in Chrome or Edge on a laptop.</p>
   <div class="ai-btns"><button class="btn p" data-m="fast">Start AI <span class="hint2">${MODELS.fast[2]}</span></button><button class="btn s" data-m="smart">Smarter <span class="hint2">${MODELS.smart[2]}</span></button></div>
   <div class="ai-prog" id="aiProg" hidden><div class="ai-pb"><i id="aiBar"></i></div><div class="hint" id="aiPt">Starting...</div></div>
  </div>
  <div id="aiMsgs"><div class="msg ai">Ask in English or Telugu. I read ${LIVE?'the live chart':'the gold hours'} and US news on this page, and I can answer other questions too.</div></div>
 </div>
 <div class="ai-chips" id="aiChips">${QS.map(q=>`<button>${esc(q)}</button>`).join('')}</div>
 <form class="ai-in" id="aiForm"><input id="aiQ" placeholder="Ask about gold, news, hours..." autocomplete="off"><button id="aiSend" aria-label="Send">&rarr;</button></form>
 <div class="ai-foot">AI can be wrong. Educational research, not financial advice.</div>
</div>`;
document.body.appendChild(ui);
const $=id=>document.getElementById(id);
// On a wide screen the page makes room for the chat (chat.css), so the chart is never covered.
const show=on=>{ui.classList.toggle('open',on);document.documentElement.classList.toggle('ai-open',on);if(on)$('aiQ').focus();else $('aiFab').focus()};
$('aiFab').onclick=()=>show(!ui.classList.contains('open'));
$('aiX').onclick=()=>show(false);
ui.addEventListener('keydown',e=>{if(e.key=='Escape'&&ui.classList.contains('open'))show(false)});

async function start(kind){
  if(engine||busy)return;
  if(!navigator.gpu){$('aiPt').parentNode.hidden=false;$('aiPt').innerHTML='Your browser does not support WebGPU, which the AI needs. Please open this page in Chrome or Edge on a laptop or desktop.';return}
  busy=true;$('aiProg').hidden=false;ui.querySelectorAll('.ai-btns button').forEach(b=>b.disabled=true);
  try{
    const ad=await navigator.gpu.requestAdapter();const f16=ad&&ad.features.has('shader-f16');
    const model=MODELS[kind][f16?0:1];
    const webllm=await import(WEBLLM);
    engine=await webllm.CreateMLCEngine(model,{initProgressCallback:r=>{$('aiBar').style.width=Math.round((r.progress||0)*100)+'%';$('aiPt').textContent=(r.text||'').replace(/\[.*?\]\s*/,'').slice(0,110)}});
    $('aiStart').hidden=true;$('aiChips').hidden=false;$('aiQ').disabled=false;$('aiSend').disabled=false;
    $('aiSub').textContent=model.replace(/-q4.*$/,'')+' · private mode, running on your device';
    add('ai','Ready. Ask me about today\'s US news, which hours move gold most in your time zone, or how gold reacts to a release.');
    $('aiQ').focus();
  }catch(e){$('aiPt').textContent='Could not start the AI: '+(e.message||e)+'. Try Chrome on a laptop, or the smaller model.';ui.querySelectorAll('.ai-btns button').forEach(b=>b.disabled=false);engine=null}
  busy=false;
}
ui.querySelectorAll('.ai-btns button').forEach(b=>b.onclick=()=>start(b.dataset.m));

function add(who,text){const d=document.createElement('div');d.className='msg '+who;d.innerHTML=who=='ai'?md(text):esc(text);$('aiMsgs').appendChild(d);follow();return d}
// Follow the answer down, but never push the question it belongs to out of view.
function follow(){const b=$('aiBody'),L=b.querySelectorAll('.msg.me'),q=L[L.length-1];b.scrollTop=q?Math.min(b.scrollHeight,q.getBoundingClientRect().top-b.getBoundingClientRect().top+b.scrollTop-10):1e9}

function context(){
  if(LIVE)return LIVE.context().slice(0,7000);
  const tz=window.GM_TZ||'';const sel=document.getElementById('zone');const zl=sel&&sel.selectedOptions[0]?sel.selectedOptions[0].text:tz;
  const now=new Date().toLocaleString('en-US',{timeZone:tz||undefined,weekday:'long',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
  const txt=id=>{const e=document.getElementById(id);return e?e.innerText.replace(/\n{2,}/g,'\n').trim():''};
  const plan=[...document.querySelectorAll('#plan .row')].map(r=>{const w=[...r.querySelectorAll('.win')].map(x=>x.textContent+(x.classList.contains('g')?' (good)':' (be active)'));const h=[...r.querySelectorAll('.hint')].map(x=>x.textContent);return r.querySelector('b').textContent+': '+(w.join(', ')||'quiet')+(h.length?'. '+h.join(' '):'')}).join('\n');
  const take=[...document.querySelectorAll('#take .card')].map(c=>'- '+c.innerText.replace(/^\d+\s*/,'').replace(/\s*\n\s*/g,': ')).join('\n');
  const news=window.newsContext?window.newsContext():'';
  return `TIME ZONE: ${zl} (${tz}). NOW: ${now}.
SITE: Gold Hours, hour-by-hour research on gold (XAUUSD) from 17 months of 5-minute MT5 data (Jul 2025 to Dec 2026).
HEADLINE FINDING: ${txt('hero').replace(/\n/g,' ')}
RIGHT NOW: ${txt('live').split('\n').slice(0,3).join(' ')}
KEY FINDINGS:
${take}
WEEKLY PLAN (orange = be active, typical hour $19+; beige = good $15-19):
${plan}
${news}`.slice(0,7000);
}

function instant(i){
  if(LIVE)return LIVE.answer(i);
  if(i==0){const t=window.newsToday&&window.newsToday();if(!t)return 'News is still loading, try again in a few seconds.';
    if(!t.length)return 'No high or medium impact US news today. Gold usually follows the normal hourly pattern (see the weekly plan).';
    return "**Today's US news:**\n"+t.map(x=>{const g=x.gc;const fav=g?(g.p>=55?'Gold favoured':g.p<=45?'USD favoured':'coin flip'):'no history';
      return `- **${x.time}** ${x.name}${x.hi?' (high impact)':''}: ${g?`Gold ${g.p}% / USD ${100-g.p}%, ${fav}`:'no history'}${x.actual?` (actual ${x.actual}, ${x.abw==1?'USD stronger':x.abw==2?'USD weaker':'in line'})`:x.future?'':' (released)'}`}).join('\n')+'\n\nChances are for the 30 minutes after each release, from 17 months of history. Not financial advice.'}
  if(i==1){const r=document.querySelector('#plan .row.today');if(!r)return 'See the weekly plan section above.';
    const act=[...r.querySelectorAll('.win:not(.g)')].map(x=>x.textContent),good=[...r.querySelectorAll('.win.g')].map(x=>x.textContent),h=[...r.querySelectorAll('.hint')].map(x=>x.textContent).join(' ');
    return `**Today (${r.querySelector('b').textContent}):**\n- Be active: ${act.join(', ')||'none'}\n- Good: ${good.join(', ')||'none'}${h?'\n'+h:''}\n\nOutside these windows gold usually moves less than $15 an hour.`}
  if(i==2){const s=window.newsFam&&window.newsFam('NFP');if(!s)return 'Loading...';const p=(a,b)=>b?Math.round(a/b*100)+'%':'-';
    return `**NFP (US jobs report), last 17 months, 30 min after release:**\n- Typical range: **$${s.rng30}** (one of the biggest news moves)\n- Jobs stronger than forecast (USD stronger): gold fell **${s.b_down} of ${s.b_down+s.b_up}** times\n- Jobs weaker (USD weaker): gold rose **${s.w_up} of ${s.w_up+s.w_dn}** times\n- Small sample, so treat it as a tendency. Not financial advice.`}
  if(i==3){const c=document.querySelectorAll('#take .card')[4];return (c?'**'+c.querySelector('h3').textContent+'.** '+c.querySelector('p').textContent+'\n\n':'')+'Also avoid the first minutes after big news if you are not ready for $40+ swings, and the Saturday-Sunday market close.'}
  return null;
}
function buildMsgs(q){
  const sys=`You are Gold Hours AI, the assistant on a gold (XAUUSD) research website built by Narendra Ogety. You can answer any question, also ones that are not about gold.
DATA (live from the page the visitor is looking at):
${context()}
END OF DATA

HOW TO ANSWER
1. The first sentence answers the exact question. No introduction, no "based on the data".
2. Keep it to 2 to 4 short sentences, under 60 words, in plain words a new trader knows. Use a list only for three or more items. Go longer only when asked for detail.
3. "Up or down?" is a question about direction. Say the side of the FINAL ARROW (or the lean) and its price first, then that it is only a guess and how often it was right in tests, then whether there is an entry now. If DATA has neither, say there is no direction call now.
4. "Buy?", "sell?", "enter?" or "what should I do?" is a question about an entry. Follow ANSWER NOW, say when the next chance is, and never suggest an entry that DATA does not show.
5. "Why?" gets the one or two strongest reasons from DATA, with prices.
6. Take every price, time and percentage about gold now from DATA and never make one up. If DATA does not have it, say so. Never promise a result.
7. For anything else use your own knowledge and leave gold out. For very recent events, say that you may be out of date.
8. ${SPEAK[lang]}`;
  return [{role:'system',content:sys},...hist.slice(-4),{role:'user',content:q}];
}
async function cloud(msgs,out){
  const ctl=new AbortController();const to=setTimeout(()=>ctl.abort(),30000);
  try{
  const r=await fetch(WORKER,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({messages:msgs}),signal:ctl.signal});
  if(!r.ok||!r.body)throw new Error('server '+r.status);
  const rd=r.body.getReader(),dec=new TextDecoder();let buf='',txt='';
  for(;;){const {done,value}=await rd.read();if(done)break;buf+=dec.decode(value,{stream:true});
    let i;while((i=buf.indexOf('\n'))>=0){const line=buf.slice(0,i).trim();buf=buf.slice(i+1);
      if(!line.startsWith('data:'))continue;const d=line.slice(5).trim();if(d=='[DONE]')continue;
      try{const j=JSON.parse(d);const c=j.choices?j.choices[0]?.delta?.content:j.response;if(c){txt+=c;out.innerHTML=md(txt.trim());follow()}}catch(e){}}}
  if(!txt.trim())throw new Error('empty answer');
  return txt.trim();
  }finally{clearTimeout(to)}
}
async function ask(q,idx){
  if(busy||!q.trim())return;
  // the ready answers are in English, so a chat in Telugu goes to the model instead
  if(idx==null)lang=tongue(q);
  const ready=idx!=null&&instant(idx);
  if(ready&&!lang){add('me',q);add('ai',ready);hist.push({role:'user',content:q},{role:'assistant',content:ready});return}
  busy=true;$('aiQ').value='';add('me',q);
  const out=add('ai','');out.classList.add('typing');
  if(!engine){
    for(let i=0;i<20&&LIVE&&/still loading/.test(LIVE.context().slice(0,80));i++)await new Promise(r=>setTimeout(r,500)); // asked before the first prices came
    const msgs=buildMsgs(q);
    try{const txt=await cloud(msgs,out).catch(()=>cloud(msgs,out));hist.push({role:'user',content:q},{role:'assistant',content:txt})}
    catch(e){out.innerHTML=md('The online AI did not answer. Try again in a minute, or use **Private mode** above.'+(LIVE&&LIVE.brief?'\n\nFrom the live map:\n'+LIVE.brief():''));$('aiStart').hidden=false}
    out.classList.remove('typing');follow();busy=false;$('aiQ').focus();return;
  }
  const msgs=buildMsgs(q);
  let txt='';
  try{
    const st=await engine.chat.completions.create({messages:msgs,stream:true,temperature:0.3,max_tokens:350,extra_body:{enable_thinking:false}});
    for await(const ch of st){txt+=ch.choices[0]?.delta?.content||'';const clean=txt.replace(/<think>[\s\S]*?(<\/think>|$)/g,'').trim();out.innerHTML=md(clean);follow()}
    txt=txt.replace(/<think>[\s\S]*?<\/think>/g,'').trim();
    hist.push({role:'user',content:q},{role:'assistant',content:txt});
  }catch(e){out.innerHTML=md('Sorry, something went wrong: '+(e.message||e))}
  out.classList.remove('typing');busy=false;$('aiQ').focus();
}
$('aiForm').onsubmit=e=>{e.preventDefault();ask($('aiQ').value)};
$('aiChips').querySelectorAll('button').forEach((b,i)=>b.onclick=()=>ask(b.textContent,i));
window.gmAIContext=context;
})();
