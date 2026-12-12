'use strict';
/* IDENT local app 2.1.0 - offline-first, 98 languages */
const CODES=["af","am","ar","az","be","bg","bn","bs","ca","ceb","cs","cy","da","de","el","en","eo","es","et","eu","fa","fi","fr","fy","ga","gl","gu","ha","haw","he","hi","hr","ht","hu","hy","id","ig","is","it","ja","ka","kk","km","kn","ko","ku","ky","la","lb","lo","lt","lv","mg","mk","ml","mn","mr","ms","mt","my","ne","nl","no","ny","pa","pl","ps","pt","ro","ru","rw","sd","si","sk","sl","sm","sn","so","sq","sr","sv","sw","ta","te","tg","th","tl","tr","uk","ur","uz","vi","xh","yi","yo","zh-CN","zh-TW","zu"];
const RTLS=["ar","he","fa","ur","ps","ku","sd","yi"];
const DICT=(window.SXDICT||{});
/* The stored choice wins; with no stored choice the app opens in the language the person's own
   device is in, not in English. It used to fall back to 'en' before looking at the browser at all,
   so an Arabic phone opened an English app with an English dropdown at the top of the screen. */
let LANG=null;
try{LANG=localStorage.getItem('sx-app-lang')||null;}catch(e){}
if(!LANG||CODES.indexOf(LANG)<0){
  const wants=[];
  try{ (navigator.languages||[]).forEach(l=>wants.push(l)); }catch(e){}
  try{ if(navigator.language) wants.push(navigator.language); }catch(e){}
  wants.push('en');
  for(const w of wants){
    const tag=String(w||'').toLowerCase();
    const base=tag.split('-')[0];
    const hit=CODES.find(c=>c.toLowerCase()===tag)||CODES.find(c=>c.toLowerCase()===base);
    if(hit){LANG=hit;break;}
  }
}
if(!LANG||CODES.indexOf(LANG)<0)LANG='en';
function T(s,vars){
  let out=s;
  if(LANG!=='en'){const d=DICT[LANG];if(d&&d[s]!=null&&d[s]!=='')out=d[s];}
  if(vars)out=out.replace(/\{(\w+)\}/g,(m,k)=>vars[k]!=null?vars[k]:m);
  return out;
}
function applyDir(){
  const rtl=RTLS.indexOf(LANG)>=0;
  document.documentElement.lang=LANG;
  document.documentElement.dir=rtl?'rtl':'ltr';
}
applyDir();

const STORE='sentrix.local.v1';
const bridge=window.SentrixStore||{load(){try{return localStorage.getItem(STORE);}catch(e){return null;}},save(d){try{localStorage.setItem(STORE,d);}catch(e){}},sync(t,d){if(window.syncDone)window.syncDone(JSON.stringify({error:'Sync needs the Android app.'}));}};
const engine=new LocalEngine({load(){try{return JSON.parse(bridge.load());}catch(e){return null;}},save(d){bridge.save(JSON.stringify(d));}});
let tab=null,editId=null;
const $=id=>document.getElementById(id),notice=t=>$('notice').textContent=t;
const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
function btn(text,fn,cls){const b=node('button',text,cls);b.onclick=async()=>{try{await fn();}catch(e){notice(T(e.message));}};return b;}
const card=()=>node('section',undefined,'card');
function field(label,value,tag='input'){const l=node('label',label),i=node(tag);i.value=value||'';l.append(i);return [l,i];}
const sample=()=>({nodes:[{id:'start',type:'trigger.manual'},{id:'set',type:'set',params:{values:{message:T('Created on this device'),count:3}}},{id:'review',type:'approval',params:{title:T('Approve the local run')}},{id:'result',type:'math',params:{field:'count',op:'multiply',by:4}}],edges:[{from:'start',to:'set'},{from:'set',to:'review'},{from:'review',to:'result'}]});
function langName(c){try{return new Intl.DisplayNames([c],{type:'language'}).of(c)||c;}catch(e){return c;}}
function langPicker(){
  const s=node('select');s.id='langsel';s.setAttribute('aria-label','Language');
  for(const c of CODES){const o=node('option',langName(c));o.value=c;if(c===LANG)o.selected=true;s.append(o);}
  s.onchange=()=>{try{localStorage.setItem('sx-app-lang',s.value);}catch(e){}location.reload();};
  return s;
}
function draw(){
  applyDir();
  const head=$('headbox');if(head&&!$('langsel'))head.append(langPicker());
  const tag=$('tagline');if(tag)tag.textContent=T('Automation, on your device');
  const nav=$('nav');nav.replaceChildren();if(!tab)tab='Workflows';
  for(const t of ['Workflows','Runs','Approvals','Sync','Backup']){const b=btn(T(t),()=>{tab=t;editId=null;draw();},tab===t?'active':'');if(tab===t)b.setAttribute('aria-current','page');nav.append(b);}
  if(!tab)tab='Workflows';
  const v=$('view');v.replaceChildren();
  notice(navigator.onLine?T('Local data ready. Server sync is optional.'):T('Offline · Workflows, runs and approvals stay on this device.'));
  if(tab==='Workflows')workflows(v);if(tab==='Runs')runs(v);if(tab==='Approvals')approvals(v);if(tab==='Sync')syncView(v);if(tab==='Backup')backup(v);
}
function workflows(v){
  v.append(node('h2',T('Your workflows')),btn(T('Create workflow'),()=>editor(v,null)));
  if(!engine.data.workflows.length){
    const c=card();
    c.append(node('strong',T('Start offline')),node('p',T('Build a workflow, run local steps and review approvals without a connection.')),btn(T('Create a starter workflow'),()=>{engine.put({name:T('My first workflow'),graph:sample()});draw();}));
    v.append(c);
  }
  for(const w of engine.data.workflows){
    const c=card(),r=node('div',undefined,'row');
    r.append(node('strong',w.name),node('span','v'+w.version,'badge'));
    c.append(r,node('p',T('{n} steps · Stored locally',{n:w.graph.nodes.length})),btn(T('Edit'),()=>editor(v,w)),document.createTextNode(' '),btn(T('Run'),async()=>{const r=await engine.run(w.id,{});notice(T('Run: {status}',{status:r.status}));tab='Runs';draw();}));
    v.append(c);
  }
  v.append(node('footer',T('On-device steps: manual trigger, set values, text template, math, condition, delay, log and approval. HTTPS GET needs a connection. Other connector types require the server; they are never reported as completed locally.')));
}
function editor(v,w){
  v.replaceChildren(node('h2',w?T('Edit workflow'):T('New workflow')));
  const [nl,name]=field(T('Workflow name'),w?.name||T('My workflow'));
  const [gl,graph]=field(T('Workflow graph (JSON)'),JSON.stringify(w?.graph||sample(),null,2),'textarea');
  v.append(nl,gl,btn(T('Save workflow'),()=>{engine.put({id:w?.id,name:name.value,graph:JSON.parse(graph.value)});draw();}),document.createTextNode(' '),btn(T('Cancel'),draw));
  if(w)v.append(document.createTextNode(' '),btn(T('Delete'),()=>{if(confirm(T('Delete this local workflow? Run history stays.'))){engine.remove(w.id);draw();}},'danger'));
  v.append(node('p',T('Edges use from/to node IDs. Set uses params.values. Math uses field, op and by. Text uses {{field}} placeholders. Approval pauses the run until you decide.')));
}
function runs(v){
  v.append(node('h2',T('Runs')));
  if(!engine.data.runs.length)v.append(node('p',T('No runs yet. Run a saved workflow to see each step here.')));
  for(const r of engine.data.runs){
    const c=card();
    c.append(node('strong',r.name),node('p',T('status: ')+r.status+' · '+new Date(r.startedAt).toLocaleString()),node('pre',JSON.stringify({steps:r.steps,message:r.message},null,2)));
    if(['waiting_network','interrupted'].includes(r.status))c.append(btn(T('Resume'),async()=>{await engine.resume(r.id);draw();}));
    v.append(c);
  }
}
function approvals(v){
  v.append(node('h2',T('Approval queue')));
  const list=engine.data.approvals.filter(a=>a.status==='pending');
  if(!list.length)v.append(node('p',T('No pending approvals. Decisions are kept with the run.')));
  for(const a of list){
    const c=card();
    c.append(node('strong',a.title),node('pre',JSON.stringify(a.input,null,2)),btn(T('Approve and continue'),async()=>{await engine.decide(a.id,true);draw();}),document.createTextNode(' '),btn(T('Reject'),async()=>{await engine.decide(a.id,false);draw();},'danger'));
    v.append(c);
  }
}
function syncView(v){
  v.append(node('h2',T('Server sync')),node('p',T('Local work never needs sign-in. To copy workflows to your IDENT account, create a free account on the IDENT site and paste its API token below. No local data is uploaded until you tap Sync now.')));
  const [tl,token]=field(T('API token (kept only until this screen closes)'),'');token.type='password';
  v.append(tl,btn(T('Sync now'),async()=>{
    if(!token.value)throw Error(T('Enter your account API token'));
    if(!navigator.onLine)throw Error(T('Offline. Your local work is safe; sync when connected.'));
    notice(T('Syncing...'));
    const result=await new Promise((ok,no)=>{window.syncDone=(text)=>{try{const j=JSON.parse(text);j.error?no(Error(T(j.error))):ok(j);}catch(e){no(e);}};bridge.sync(token.value,JSON.stringify(engine.data.workflows.map(w=>({id:w.id,name:w.name,graph:w.graph,version:w.version,remoteId:engine.data.remote[w.id]||null}))));});
    for(const x of result.mappings||[])engine.data.remote[x.localId]=x.remoteId;
    for(const w of result.downloaded||[])if(!engine.data.workflows.some(x=>engine.data.remote[x.id]===w.id)){const local=engine.put({name:w.name,graph:w.graph});engine.data.remote[local.id]=w.id;}
    engine.data.syncAt=new Date().toISOString();engine.save();token.value='';
    notice(T('Synced workflows. Runs and approval decisions remain local.'));
  }));
  v.append(node('p',T('Last successful sync: ')+(engine.data.syncAt||T('Never'))),node('footer',T('Sync makes independent server copies. It does not auto-activate workflows, run them on the server, or upload local run payloads and approval decisions. Server workflows are imported as local copies, never used to overwrite unsynced local edits.')));
}
function backup(v){
  v.append(node('h2',T('Local backup')),node('p',T('Copy this JSON into a private file to keep workflows, run history and approvals. It can contain sensitive workflow data.')));
  const [bl,b]=field(T('Backup JSON'),engine.export(),'textarea');
  v.append(bl,btn(T('Select all'),()=>{b.focus();b.select();}),node('h3',T('Import workflows')));
  const [il,i]=field(T('Paste an IDENT local backup'),'','textarea');
  v.append(il,btn(T('Import as new workflows'),()=>{notice(T('Imported {n} workflows',{n:engine.import(i.value)}));tab='Workflows';draw();}));
}
window.addEventListener('online',()=>notice(T('Connected. Local work is ready; use Sync to copy workflows to your server.')));
window.addEventListener('offline',()=>notice(T('Offline · Workflows, runs and approvals stay on this device.')));
draw();
/* The app reports its own paint, and that report must not depend on an animation frame. On a real
   device the WebView stops producing frames during the launch hand-off: rAF callbacks stop arriving
   while timers keep running, so a report that waits for two frames never arrives and the mark sits
   until the backstop. The report goes out on a timer; a frame only makes it earlier if frames are
   actually arriving. */
try{(function(){var sent=false;function report(){if(sent)return;sent=true;try{window.__sentrixPaintedAt=Math.round(performance.now());}catch(e){}try{document.documentElement.setAttribute('data-sentrix-painted','1');}catch(e){}try{if(window.SentrixOpen&&window.SentrixOpen.done)window.SentrixOpen.done();}catch(e){}try{window.dispatchEvent(new Event('sentrix:painted'));}catch(e){}}setTimeout(report,60);try{requestAnimationFrame(function(){report();});}catch(e){}})();}catch(e){}
