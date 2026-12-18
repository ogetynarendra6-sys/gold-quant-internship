// Ask AI: open-source LLM (Qwen3.5 via WebLLM) running inside the visitor's browser.
// The model only sees a compact text snapshot of this page's live data (RAG-style context).
(function(){
const WEBLLM=new URL('vendor/web-llm-0.2.89.js',location.href).href;
const MODELS={fast:['Qwen3.5-2B-q4f16_1-MLC','Qwen3.5-2B-q4f32_1-MLC','about 1.3 GB'],smart:['Qwen3.5-4B-q4f16_1-MLC','Qwen3.5-4B-q4f32_1-MLC','about 2.6 GB']};
const QS=['What news is today and who is favoured, gold or USD?','When should I be at the screen today?','What happens to gold after NFP?','Which hours should I avoid?'];
let engine=null,busy=false,hist=[];
const esc=s=>String(s||'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const md=s=>esc(s).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/\n/g,'<br>');

const ui=document.createElement('div');ui.id='ai';
ui.innerHTML=`<button class="ai-fab" id="aiFab" aria-label="Ask AI"><span class="ai-spark"></span>Ask AI</button>
<div class="ai-panel" id="aiPanel" role="dialog" aria-label="Ask Gold Hours AI">
 <div class="ai-head"><div><b>Ask Gold Hours AI</b><small id="aiSub">Open-source model, runs in your browser</small></div><button class="ai-x" id="aiX" aria-label="Close">&times;</button></div>
 <div class="ai-body" id="aiBody">
  <div class="ai-start" id="aiStart">
   <p>Ask about today's news, the best hours to trade, or how gold reacts to US data. Answers use this page's live data.</p>
   <p class="hint">The AI model (Qwen3.5, open source) downloads once to your browser, then works privately on your device. Nothing you type is sent to a server. Works best in Chrome or Edge on a laptop.</p>
   <div class="ai-btns"><button class="btn p" data-m="fast">Start AI <span class="hint2">${MODELS.fast[2]}</span></button><button class="btn s" data-m="smart">Smarter <span class="hint2">${MODELS.smart[2]}</span></button></div>
   <div class="ai-prog" id="aiProg" hidden><div class="ai-pb"><i id="aiBar"></i></div><div class="hint" id="aiPt">Starting...</div></div>
  </div>
  <div id="aiMsgs"></div>
 </div>
 <div class="ai-chips" id="aiChips" hidden>${QS.map(q=>`<button>${esc(q)}</button>`).join('')}</div>
 <form class="ai-in" id="aiForm"><input id="aiQ" placeholder="Ask about gold, news, hours..." autocomplete="off" disabled><button id="aiSend" disabled aria-label="Send">&rarr;</button></form>
 <div class="ai-foot">AI can be wrong. Educational research, not financial advice.</div>
</div>`;
document.body.appendChild(ui);
const $=id=>document.getElementById(id);
$('aiFab').onclick=()=>{ui.classList.toggle('open');if(ui.classList.contains('open')&&engine)$('aiQ').focus()};
$('aiX').onclick=()=>ui.classList.remove('open');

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
    $('aiSub').textContent=model.replace(/-q4.*$/,'')+' · ready, running on your device';
    add('ai','Ready. Ask me about today\'s US news, which hours move gold most in your time zone, or how gold reacts to a release.');
    $('aiQ').focus();
  }catch(e){$('aiPt').textContent='Could not start the AI: '+(e.message||e)+'. Try Chrome on a laptop, or the smaller model.';ui.querySelectorAll('.ai-btns button').forEach(b=>b.disabled=false);engine=null}
  busy=false;
}
ui.querySelectorAll('.ai-btns button').forEach(b=>b.onclick=()=>start(b.dataset.m));

function add(who,text){const d=document.createElement('div');d.className='msg '+who;d.innerHTML=who=='ai'?md(text):esc(text);$('aiMsgs').appendChild(d);$('aiBody').scrollTop=1e9;return d}

function context(){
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
async function ask(q){
  if(!engine||busy||!q.trim())return;busy=true;$('aiQ').value='';add('me',q);
  const out=add('ai','');out.classList.add('typing');
  const sys=`You are Gold Hours AI, the assistant on a gold (XAUUSD) research website built by Narendra Ogety.
Answer ONLY from the DATA below. Use the user's time zone shown in DATA. Keep answers short (under 120 words), clear, with the numbers from DATA.
"Gold win %" means the chance gold price goes UP in the 30 minutes after a release; "USD win %" means gold goes DOWN.
If asked for buy or sell signals or certainty, give the historical chances from DATA and say it is not financial advice. If DATA does not have the answer, say you only know what is on this page.
DATA:
${context()}`;
  const msgs=[{role:'system',content:sys},...hist.slice(-2),{role:'user',content:q}];
  let txt='';
  try{
    const st=await engine.chat.completions.create({messages:msgs,stream:true,temperature:0.3,max_tokens:350,extra_body:{enable_thinking:false}});
    for await(const ch of st){txt+=ch.choices[0]?.delta?.content||'';const clean=txt.replace(/<think>[\s\S]*?(<\/think>|$)/g,'').trim();out.innerHTML=md(clean);$('aiBody').scrollTop=1e9}
    txt=txt.replace(/<think>[\s\S]*?<\/think>/g,'').trim();
    hist.push({role:'user',content:q},{role:'assistant',content:txt});
  }catch(e){out.innerHTML=md('Sorry, something went wrong: '+(e.message||e))}
  out.classList.remove('typing');busy=false;$('aiQ').focus();
}
$('aiForm').onsubmit=e=>{e.preventDefault();ask($('aiQ').value)};
$('aiChips').querySelectorAll('button').forEach(b=>b.onclick=()=>ask(b.textContent));
window.gmAIContext=context;
})();
