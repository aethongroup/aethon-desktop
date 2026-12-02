(function(){
'use strict';
var SK='eon_v1',PK='eon_keys_v1',LK='eon_lang',TK='eon_theme';
var $=function(s,r){return (r||document).querySelector(s)};
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
var lang=localStorage.getItem(LK)||'en';
var RTLS=['ar','he','fa','ur','ps','sd','ug','yi','dv'];
function L(en,ar){if(lang==='ar')return ar;var t=window.EONTR&&window.EONTR[lang];return(t&&t[en])||en}
function T(x){var t=window.EONTR&&window.EONTR[lang];return(t&&t[x])||x}
function loadLang(c,cb){if(c==='en'||(window.EONTR&&window.EONTR[c])){cb();return}var e=document.createElement('script');e.src='i18n/'+c+'.js?v=4';e.onload=cb;e.onerror=cb;document.head.appendChild(e)}
function openLangs(){if(document.getElementById('lgdlg'))return;var o=document.createElement('div');o.id='lgdlg';o.className='xo lo';o.setAttribute('role','dialog');o.setAttribute('aria-modal','true');
 var LG=window.EONLANGS||[['en','English',0],['ar','العربية',1]];
 o.innerHTML='<div class="xs ls"><h3>'+L('Language','اللغة')+'</h3><p>'+L('Machine translated. Some wording may be imperfect.','ترجمة آلية. قد تكون بعض الصياغات غير دقيقة.')+'</p><input id="lgq" type="search" placeholder="'+L('Search languages','ابحث عن لغة')+'" aria-label="'+L('Search languages','ابحث عن لغة')+'"><div class="ll" id="lgl"></div><div class="xb"><button class="xg" data-x="cancel">'+L('Cancel','إلغاء')+'</button></div></div>';
 function draw(q){q=(q||'').toLowerCase();document.getElementById('lgl').innerHTML=LG.filter(function(x){return !q||x[1].toLowerCase().indexOf(q)>=0||x[0].indexOf(q)>=0}).map(function(x){return '<button class="li'+(x[0]===lang?' on':'')+'" data-l="'+x[0]+'" lang="'+x[0]+'"><span>'+x[1]+'</span><em>'+x[0]+'</em></button>'}).join('')}
 function close(){o.classList.add('xc');setTimeout(function(){o.remove()},180)}
 o.addEventListener('click',function(e){var t=e.target,b=t.closest&&t.closest('[data-l]');if(b){var c=b.getAttribute('data-l');close();loadLang(c,function(){lang=c;localStorage.setItem(LK,c);render();try{window.dispatchEvent(new Event('eon-lang'))}catch(e){}});return}if(t===o||(t.closest&&t.closest('[data-x]')))close()});
 document.body.appendChild(o);draw('');var q=o.querySelector('#lgq');q.oninput=function(){draw(q.value)}}
document.addEventListener('keydown',function(e){var o=document.getElementById('lgdlg');if(o&&e.key==='Escape')o.remove()});
function theme(){var t=localStorage.getItem(TK)||'dark';return t==='system'?(matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'):t}
function applyTheme(){document.documentElement.setAttribute('data-theme',theme());document.documentElement.lang=lang;document.documentElement.dir=RTLS.indexOf(lang)>=0?'rtl':'ltr';var m=document.querySelector('meta[name=theme-color]');if(m)m.content=theme()==='light'?'#f3f5fb':'#06080f'}
/* ---------- store ---------- */
var VER='0.19';
var DB;
function load(){try{DB=JSON.parse(localStorage.getItem(SK)||'null')}catch(e){}if(!DB||!DB.entities)DB={entities:{},audit:[],msgs:[]};if(!DB.tomb)DB.tomb={};if(!DB.squads)DB.squads={};if(!DB.squpd)DB.squpd=0;DB.sig=DB.sig||{}}
var SIGS={};
function stamp(){Object.keys(DB.entities).forEach(function(i){var e=DB.entities[i],u=e.upd;delete e.upd;var j=JSON.stringify(e);if(SIGS[i]!==j){e.upd=(SIGS[i]===undefined&&u)?u:Date.now();SIGS[i]=j}else e.upd=u})}
function save(){stamp();try{localStorage.setItem(SK,JSON.stringify(DB))}catch(e){toast(L('Storage full','المساحة ممتلئة'))}schedPush()}
function keys(){try{return JSON.parse(localStorage.getItem(PK)||'{}')}catch(e){return {}}}
function saveKeys(k){localStorage.setItem(PK,JSON.stringify(k))}
function rid(p){var a=new Uint8Array(5);crypto.getRandomValues(a);return p+'_'+Array.from(a,function(x){return x.toString(16).padStart(2,'0')}).join('')}
function audit(eid,kind,text){DB.audit.unshift({ts:Date.now(),e:eid,k:kind,t:text});if(DB.audit.length>400)DB.audit.length=400}
function toast(t){var d=document.createElement('div');d.className='toast';d.textContent=t;document.body.appendChild(d);setTimeout(function(){d.remove()},2600)}
function ago(ts){var s=(Date.now()-ts)/1000;if(s<60)return L('now','الآن');if(s<3600)return Math.floor(s/60)+L('m','د');if(s<86400)return Math.floor(s/3600)+L('h','س');return Math.floor(s/86400)+L('d','ي')}

/* ---------- account + sync ---------- */
function tok(){return window.AethonAuth&&window.AethonAuth.token||''}
function hdr(){var h={'content-type':'application/json'};var t=tok();if(t)h.authorization='Bearer '+t;return h}
var pushT=null,syncing=false,syncState='';
function schedPush(){if(!tok())return;clearTimeout(pushT);pushT=setTimeout(function(){sync(false)},2500)}
function items(){var o=[];Object.keys(DB.entities).forEach(function(i){var e=DB.entities[i];o.push({k:'e:'+i,upd:e.upd||0,v:JSON.stringify(e)})});Object.keys(DB.tomb).forEach(function(i){o.push({k:'e:'+i,upd:DB.tomb[i],v:null})});
  if(Object.keys(DB.squads).length)o.push({k:'squads',upd:DB.squpd||0,v:JSON.stringify(DB.squads)});o.push({k:'audit',upd:DB.audit.length?DB.audit[0].ts:0,v:JSON.stringify(DB.audit.slice(0,150))});o.push({k:'msgs',upd:DB.msgs.length?DB.msgs[0].ts:0,v:JSON.stringify(DB.msgs.slice(0,100))});return o}
async function sync(pull){
  if(syncing||!tok())return;syncing=true;syncState='syncing';
  try{
    var changed=false,srv={};
    var r=await fetch('/api/sync',{headers:hdr()});if(r.status===401){syncState='auth';syncing=false;return}if(!r.ok)throw 0;
    var d=await r.json();(d.items||[]).forEach(function(it){srv[it.k]=it});
    Object.keys(srv).forEach(function(k){var it=srv[k];
      if(k.indexOf('e:')===0){var id=k.slice(2),loc=DB.entities[id],lu=loc?(loc.upd||0):(DB.tomb[id]||0);
        if(it.upd>lu){if(it.v==null){if(loc){delete DB.entities[id];delete SIGS[id];changed=true}DB.tomb[id]=it.upd}else{try{var e=JSON.parse(it.v);e.upd=it.upd;DB.entities[id]=e;delete DB.tomb[id];SIGS[id]=undefined;changed=true}catch(x){}}}}
      else if(k==='squads'){if(it.upd>(DB.squpd||0)){try{DB.squads=JSON.parse(it.v||'{}');DB.squpd=it.upd;changed=true}catch(x){}}}
      else if(k==='audit'||k==='msgs'){try{var a=JSON.parse(it.v||'[]'),cur=DB[k==='audit'?'audit':'msgs'],seen={};cur.forEach(function(x){seen[x.ts+(x.t||x.id||'')]=1});a.forEach(function(x){if(!seen[x.ts+(x.t||x.id||'')]){cur.push(x);changed=true}});cur.sort(function(x,y){return y.ts-x.ts});if(cur.length>400)cur.length=400}catch(x){}}});
    if(changed){stamp();try{localStorage.setItem(SK,JSON.stringify(DB))}catch(e){}}
    var up=items().filter(function(it){var s=srv[it.k];if(it.k==='squads')return !s||it.upd>s.upd;return !s||it.upd>s.upd||(it.k==='audit'||it.k==='msgs')&&(it.v!==s.v)});
    for(var i=0;i<up.length;i+=20){var pr=await fetch('/api/sync',{method:'PUT',headers:hdr(),body:JSON.stringify({items:up.slice(i,i+20)})});if(!pr.ok)throw 0}
    syncState='ok';if(changed&&pull!==false)render()
  }catch(e){syncState='err'}
  syncing=false
}
/* ---------- identity (Ed25519, fallback ECDSA) ---------- */
var ENC=new TextEncoder();
function b64(buf){var s='';new Uint8Array(buf).forEach(function(b){s+=String.fromCharCode(b)});return btoa(s)}
function ub64(s){var b=atob(s),a=new Uint8Array(b.length);for(var i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a}
function algo(alg){return alg==='Ed25519'?{name:'Ed25519'}:{name:'ECDSA',hash:'SHA-256'}}
async function newIdentity(){
  var alg='Ed25519',kp;
  try{kp=await crypto.subtle.generateKey({name:'Ed25519'},true,['sign','verify'])}
  catch(e){alg='ECDSA';kp=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify'])}
  var pub=await crypto.subtle.exportKey('jwk',kp.publicKey),priv=await crypto.subtle.exportKey('jwk',kp.privateKey);
  var raw=await crypto.subtle.exportKey('raw',kp.publicKey),h=await crypto.subtle.digest('SHA-256',raw);
  var fp=Array.from(new Uint8Array(h).slice(0,6),function(x){return x.toString(16).padStart(2,'0')}).join('');
  return {alg:alg,pub:pub,priv:priv,fp:fp}
}
async function sign(eid,text){
  var k=keys()[eid],e=DB.entities[eid];if(!k)throw new Error('no key');
  var imp=e.alg==='Ed25519'?{name:'Ed25519'}:{name:'ECDSA',namedCurve:'P-256'};
  var key=await crypto.subtle.importKey('jwk',k,imp,false,['sign']);
  return b64(await crypto.subtle.sign(algo(e.alg),key,ENC.encode(text)))
}
async function verify(eid,text,sig){
  var e=DB.entities[eid];if(!e)return false;
  var imp=e.alg==='Ed25519'?{name:'Ed25519'}:{name:'ECDSA',namedCurve:'P-256'};
  try{var key=await crypto.subtle.importKey('jwk',e.pub,imp,false,['verify']);return await crypto.subtle.verify(algo(e.alg),key,ub64(sig),ENC.encode(text))}catch(x){return false}
}
/* ---------- brain ---------- */
function gview(e){return {name:e.name,purpose:e.purpose,traits:e.traits,skills:e.skills,goals:e.goals,version:e.genome.version}}
async function think(payload){
  var r=await fetch('/api/think',{method:'POST',headers:hdr(),body:JSON.stringify(payload)});
  var d={};try{d=await r.json()}catch(e){}
  if(!r.ok||!d.ok){if(d.error==='anon_limit'||d.error==='daily_limit')toast(d.error==='anon_limit'?L('Daily free limit reached on this device. Sign in for more.','بلغت الحد المجاني اليومي. سجّل الدخول للمزيد.'):L('Daily account limit reached','بلغ حساب اليوم حده'));throw new Error(d.error||('http_'+r.status))}
  return d.out||{}
}
function budget(e){
  var day=new Date().toISOString().slice(0,10);if(!e.usage||e.usage.day!==day)e.usage={day:day,n:0};
  return e.usage.n<e.limits.daily_calls
}
function spend(e){budget(e);e.usage.n++}
function memPick(e,n){return e.mem.slice(0,n).map(function(m){return {type:m.type,text:m.text}})}
function addMem(e,type,text){text=String(text||'').trim().slice(0,300);if(!text)return;if(['episodic','semantic','procedural','working'].indexOf(type)<0)type='episodic';
  if(e.mem.some(function(m){return m.text===text}))return;e.mem.unshift({id:rid('mem'),type:type,text:text,ts:Date.now()});if(e.mem.length>120)e.mem.length=120}
/* ---------- lifecycle ---------- */
var STATES=['DRAFT','INITIALIZED','VALIDATING','ACTIVE','PAUSED','QUARANTINED','EVOLVING','ARCHIVED'];
function setState(e,s,why){var o=e.lifecycle;e.lifecycle=s;audit(e.id,'lifecycle',o+' → '+s+(why?' ('+why+')':''))}
function validate(e){
  var f=[];
  if(!e.name||e.name.length<2)f.push('name');
  if(!e.purpose||e.purpose.length<10)f.push('purpose');
  if(!e.skills.length)f.push('skills');
  if(!e.pub||!e.id)f.push('identity');
  if(e.perms.external_actions!==false)f.push('governance: external_actions must stay off in v0');
  if(!e.limits||e.limits.daily_calls<1||e.limits.daily_calls>200)f.push('limits');
  return f
}
function runValidation(e){
  setState(e,'VALIDATING');var f=validate(e);
  if(f.length){setState(e,'QUARANTINED','failed: '+f.join(', '))}else setState(e,'ACTIVE','validation passed');
  save();return f
}
async function createEntity(g,parent){
  var id=rid('eon'),idn=await newIdentity(),k=keys();k[id]=idn.priv;saveKeys(k);
  var e={id:id,species:'AETHON_EON',name:g.name,purpose:g.purpose,traits:g.traits,skills:g.skills,goals:g.goals,
    genome:{version:'1.0.0',history:[]},alg:idn.alg,pub:idn.pub,fp:idn.fp,owner:'local-owner',
    perms:{read_data:true,modify_data:false,external_actions:false},limits:{daily_calls:30},usage:{day:'',n:0},
    lifecycle:'DRAFT',autonomy:'bounded',mem:[],chat:[],proposals:[],parent:parent||null,created:Date.now()};
  DB.entities[id]=e;audit(id,'genesis',parent?'derived from '+parent:'created');
  setState(e,'INITIALIZED','identity '+idn.alg+' '+idn.fp);
  addMem(e,'semantic','My purpose: '+e.purpose);
  runValidation(e);return e
}
function list(){return Object.keys(DB.entities).map(function(k){return DB.entities[k]}).sort(function(a,b){return b.created-a.created})}
function ver(v,part){var p=v.split('.').map(Number);p[part]++;for(var i=part+1;i<3;i++)p[i]=0;return p.join('.')}
/* ---------- ui helpers ---------- */
function stPill(s){return '<span class="pill s-'+s+'">'+s+'</span>'}
function chips(a){return (a||[]).map(function(x){return '<span class="chip">'+esc(x)+'</span>'}).join('')}
var ICON={home:'<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',eon:'<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="9"/>',plus:'<path d="M12 5v14M5 12h14"/>',net:'<circle cx="5" cy="6" r="2"/><circle cx="19" cy="8" r="2"/><circle cx="12" cy="19" r="2"/><path d="M7 7l10 1M6 8l5 10M18 10l-5 8"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 8h.01M11 12h1v5h1"/>'};
function ic(n){return '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+ICON[n]+'</svg>'}
function shell(inner,route){
  var auth=window.AethonAuth;
  var nav=[['#/','home',L('Home','الرئيسية')],['#/entities','eon',L('Entities','الكيانات')],['#/new','plus',L('Create','إنشاء')],['#/net','net',L('Network','الشبكة')],['#/about','info',L('About','حول')]];
  return '<div class="wrap" data-r="'+route+'"><div class="top"><div class="logo"></div><div class="brand"><b>EON</b><small>by AETHON</small></div><div class="sp"></div>'+
   '<button class="ib" id="bT" title="'+L('Theme','المظهر')+'">'+(theme()==='light'?'☀':'☾')+'</button><button class="ib" id="bL">'+(lang==='ar'?'ع':lang.toUpperCase().slice(0,3))+'</button></div><div class="pg">'+inner+'</div></div>'+
   '<div class="nav">'+nav.map(function(n){return '<a href="'+n[0]+'" class="'+(route===n[0]?'on':'')+'">'+ic(n[1])+n[2]+'</a>'}).join('')+'</div>'
}
/* ---------- views ---------- */
var ACC=['#5fe3f7','#38bdf8','#a5f3fc','#7dd3fc','#2dd4bf'];
function accent(id){var h=0;for(var i=0;i<id.length;i++)h=(h*31+id.charCodeAt(i))>>>0;return ACC[h%ACC.length]}
function loadOf(e){var d=new Date().toISOString().slice(0,10);return Math.min(100,Math.round((e.usage&&e.usage.day===d?e.usage.n:0)/e.limits.daily_calls*100))}
var BRAIN='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="2.2"/><path d="M12 3.5a8.5 8.5 0 1 0 8.5 8.5"/><path d="M12 7.2a4.8 4.8 0 1 0 4.8 4.8"/></svg>';
function tagOf(k){k=String(k||'');if(/quarant|fail|denied|block|reject|limit/i.test(k))return [T('WARN'),'warn'];if(/evol|propos|derive|spawn|sign|msg/i.test(k))return [T('TIP'),'tip'];if(/live|chat|think/i.test(k))return [T('LIVE'),'live'];return [T('INFO'),'info']}
function ring(p,label,val){return '<div class="rg"><div class="ring" style="--p:'+p+'"><b>'+val+'</b></div><span>'+label+'</span></div>'}
function pnl(name,state,ok){return '<div class="pn"><span class="dot '+(ok?'ok':'off')+'"></span><b>'+name+'</b><em>'+state+'</em></div>'}
function vHome(){
  var es=list(),act=es.filter(function(e){return e.lifecycle==='ACTIVE'}).length,mems=es.reduce(function(a,e){return a+e.mem.length},0);
  var calls=es.reduce(function(a,e){return a+(e.usage&&e.usage.day===new Date().toISOString().slice(0,10)?e.usage.n:0)},0),cap=es.reduce(function(a,e){return a+e.limits.daily_calls},0)||1;
  var quar=es.filter(function(e){return e.lifecycle!=='ACTIVE'&&e.lifecycle!=='PAUSED'}).length;
  var feed=DB.audit.slice(0,6).map(function(a){var e=DB.entities[a.e],t=tagOf(a.k);return '<div class="fi"><span class="tg t-'+t[1]+'">'+t[0]+'</span><div><b>'+esc(e?e.name:'-')+' · '+esc(a.k)+'</b><small>'+esc(a.t)+'</small></div><em>'+ago(a.ts)+'</em></div>'}).join('')||'<div class="mu sm">'+L('Nothing yet. Create your first EON.','لا شيء بعد. أنشئ أول كيان.')+'</div>';
  var tl=DB.audit.slice(0,5).map(function(a,i){var e=DB.entities[a.e];return '<div class="tl"><i class="'+(i===0?'now':'')+'"></i><span>'+esc(e?e.name:'-')+' · '+esc(a.k)+'</span><em>'+ago(a.ts)+'</em></div>'}).join('')||'<div class="mu sm">'+L('No events yet.','لا أحداث بعد.')+'</div>';
  var cards=es.slice(0,6).map(agentCard).join('');
  var hasG=true;
  return '<div class="dh"><div class="dh-top"><div class="stbar"><span class="chip"><i class="dot '+(quar?'warn':'ok')+'"></i>'+L('SYSTEM STATUS','حالة النظام')+' · <b>'+(quar?L('ATTENTION','يحتاج انتباه'):L('OPTIMAL','ممتاز'))+'</b></span><span class="clk" id="clk">--:--</span></div>'+
   '<div class="hero core"><div class="orb"><i></i><i></i><i></i><img src="arcs-192.png" alt="" class="orbi"></div><div class="ct">E O N</div><div class="cs">'+L('DIGITAL ENTITY CORE','نواة الكيانات الرقمية')+' · v'+VER+'</div><div class="mu sm" style="margin-top:6px">'+L('Persistent entities with identity, memory and human governance.','كيانات مستمرة بهوية وذاكرة وحوكمة بشرية.')+'</div></div>'+
   '<div class="grid" style="margin:12px 0"><div class="stat"><span class="si">'+BRAIN+'</span><b>'+es.length+'</b><span>'+L('Entities','الكيانات')+'</span></div><div class="stat"><span class="si">'+ic('net')+'</span><b>'+act+'</b><span>'+L('Active','نشطة')+'</span></div><div class="stat"><span class="si">'+ic('info')+'</span><b>'+mems+'</b><span>'+L('Memories','ذكريات')+'</span></div><div class="stat"><span class="si">'+ic('plus')+'</span><b>'+DB.msgs.length+'</b><span>'+L('EONP messages','رسائل EONP')+'</span></div></div></div>'+
   '<div class="dh-a"><div class="sec"><h3>'+L('Active consciousness','الكيانات النشطة')+'</h3><span class="live"><i class="dot ok"></i>'+L('LIVE','مباشر')+'</span></div>'+(cards||'<div class="card mu sm">'+L('No entities yet. Create the first one.','لا كيانات بعد. أنشئ أول كيان.')+'</div>')+
   '<div class="row" style="margin:4px 0 12px"><a class="btn" href="#/new" style="text-decoration:none">'+L('Create an EON','أنشئ كيان')+'</a><a class="btn g" href="#/net" style="text-decoration:none">'+L('Open network','افتح الشبكة')+'</a></div>'+
   '</div><div class="dh-b"><div class="card"><div class="sec" style="margin:0 0 8px"><h3 style="margin:0">'+L('Live intelligence feed','تدفق المعلومات المباشر')+'</h3><span class="live"><i class="dot ok"></i>'+L('LIVE','مباشر')+'</span></div>'+feed+'</div>'+
   '<div class="card"><h3>'+L('System monitor','مراقب النظام')+'</h3><div class="rings">'+ring(Math.min(100,Math.round(calls/cap*100)),L('Brain calls','طلبات العقل'),Math.min(100,Math.round(calls/cap*100))+'%')+ring(es.length?Math.round(act/es.length*100):0,L('Active','النشطة'),act+'/'+es.length)+ring(Math.min(100,mems*5),L('Memory','الذاكرة'),mems)+'</div></div>'+
   '<div class="card"><h3>'+L('Mission timeline','الخط الزمني')+'</h3>'+tl+'</div>'+
   '</div><div class="dh-c"><div class="card"><h3>'+L('Quick commands','أوامر سريعة')+'</h3><a class="qc" href="#/new">'+ic('plus')+L('Create a new entity','إنشاء كيان جديد')+'</a><a class="qc" href="#/entities">'+ic('eon')+L('Open all entities','كل الكيانات')+'</a><a class="qc" href="#/net">'+ic('net')+L('Show the network graph','عرض الشبكة')+'</a><a class="qc" href="#/squads">'+ic('net')+L('Squads: teams of entities on a mission','الفرق: كيانات تعمل معاً على مهمة')+'</a><a class="qc" href="#/market">'+ic('plus')+L('Marketplace: community templates','السوق: قوالب المجتمع')+'</a><a class="qc" href="#/about" id="qdp">'+ic('info')+L('Device access and permissions','صلاحيات الجهاز')+'</a><a class="qc" href="#/dev">'+ic('info')+L('Developer API and keys','واجهة المطورين والمفاتيح')+'</a><a class="qc" href="#/about">'+ic('info')+L('What is built and what is not','ما تم بناؤه وما لم يتم')+'</a></div>'+
   '<div class="card"><h3>'+L('Core status','حالة النواة')+'</h3><div class="pns">'+pnl(L('Brain','العقل'),L('EON AI','EON AI')+' · '+L('online','متصل'),true)+pnl(L('Sync','المزامنة'),tok()?L('account','حساب'):L('device only','الجهاز فقط'),!!tok())+pnl(L('Signing','التوقيع'),'Ed25519',true)+pnl(L('Governance','الحوكمة'),L('human approval','موافقة بشرية'),true)+pnl(L('Marketplace','السوق'),L('not built','غير مبني'),false)+pnl(L('Tools','الأدوات'),L('not built','غير مبني'),false)+'</div></div>'+
   acct()+'</div></div>'
}
function acct(){
  var si=!!tok();
  return '<div class="card"><h3>'+L('Account and sync','الحساب والمزامنة')+'</h3>'+(si?'<div class="sm">'+L('Signed in as','مسجل باسم')+' <b>'+esc(window.AethonAuth.email||'')+'</b></div><div class="mu sm" style="margin-top:4px">'+({ok:L('Synced to your AETHON account (entities, memory, audit).','متزامن مع حساب AETHON (الكيانات والذاكرة والسجل).'),syncing:L('Syncing...','جارٍ المزامنة...'),err:L('Sync failed, will retry on the next change.','فشلت المزامنة، ستتكرر عند التعديل التالي.'),auth:L('Session expired, sign in again.','انتهت الجلسة، سجّل الدخول مجدداً.')}[syncState]||L('Sync pending.','المزامنة قيد الانتظار.'))+'</div><div class="mu sm" style="margin-top:4px">'+L('Private keys stay on this device. On another device an entity can chat but cannot sign EONP messages.','المفاتيح الخاصة تبقى على هذا الجهاز. على جهاز آخر يمكن للكيان المحادثة لكن لا يوقّع رسائل EONP.')+'</div><div class="row" style="margin-top:8px"><button class="btn g" id="syn">'+L('Sync now','زامن الآن')+'</button><button class="btn g" id="sgo">'+L('Sign out','تسجيل الخروج')+'</button></div>':
   '<div class="sm mu">'+L('Without an account your entities live only on this device and the brain has a small daily limit. Sign in to sync them to the cloud and get a higher limit.','بدون حساب كياناتك على هذا الجهاز فقط وللعقل حد يومي صغير. سجّل الدخول للمزامنة السحابية وحد أعلى.')+'</div><div class="row" style="margin-top:8px"><button class="btn" id="sgn">'+L('Sign in with AETHON','تسجيل الدخول بـ AETHON')+'</button></div>')+'</div>'
}
function agentCard(e){
  var ac=accent(e.id),ld=loadOf(e),tr=(e.traits&&e.traits[0])||(e.skills&&e.skills[0])||'entity';
  return '<div class="ag" style="--ac:'+ac+'"><div class="agh"><span class="agi">'+BRAIN+(e.lifecycle==='ACTIVE'?'<i class="pu"></i>':'')+'</span><div class="agn"><b>'+esc(e.name)+'</b><small>'+esc(String(tr).toUpperCase())+'</small></div>'+stPill(e.lifecycle)+'</div>'+
   '<div class="agl"><span>'+L('NEURAL LOAD','الحمل العصبي')+'</span><span>'+ld+'%</span></div><div class="bar"><i style="width:'+Math.max(ld,2)+'%"></i></div>'+
   '<div class="agb"><a href="#/e/'+e.id+'" data-go="'+e.id+':chat">'+L('CHAT','محادثة')+'</a><a href="#/e/'+e.id+'" data-go="'+e.id+':mem">'+L('MEMORY','الذاكرة')+'</a><a href="#/e/'+e.id+'" data-go="'+e.id+':aud">'+L('LOG','السجل')+'</a></div></div>'
}
function entCard(e){return agentCard(e)}
function vEntities(){var es=list();return '<h1>'+L('Entities','الكيانات')+'</h1>'+'<div class="eg">'+(es.map(entCard).join('')||'<div class="card mu">'+L('No entities yet.','لا توجد كيانات بعد.')+' <a href="#/new" style="color:var(--c1)">'+L('Create one','أنشئ واحداً')+'</a></div>')+'</div>'}
var draft={name:'',purpose:'',traits:'',skills:'',goals:''};
function vNew(){
  return '<h1>'+L('Genesis','التكوين')+'</h1><div class="mu sm">'+L('Describe what you want and let the brain draft a genome, or fill it by hand.','صف ما تريده ليكتب العقل مسودة التكوين، أو املأه يدوياً.')+'</div>'+
  '<div class="card" style="margin-top:12px"><h3>'+L('Describe it','صفه')+'</h3><textarea id="gd" placeholder="'+L('A research assistant that tracks AI papers and explains them simply','مساعد بحث يتابع أبحاث الذكاء الاصطناعي ويشرحها ببساطة')+'"></textarea><div class="row" style="margin-top:8px"><button class="btn g" id="gAI">'+L('Draft genome with AI','اكتب التكوين بالذكاء')+'</button><span id="gS" class="mu sm"></span></div></div>'+
  '<div class="card"><h3>'+L('Genome','التكوين')+'</h3><label>'+L('Name','الاسم')+'</label><input id="fn" maxlength="24" value="'+esc(draft.name)+'"><label>'+L('Purpose','الغرض')+'</label><textarea id="fp">'+esc(draft.purpose)+'</textarea><label>'+L('Traits (comma separated)','السمات (بفواصل)')+'</label><input id="ft" value="'+esc(draft.traits)+'"><label>'+L('Skills (comma separated)','المهارات (بفواصل)')+'</label><input id="fs" value="'+esc(draft.skills)+'"><label>'+L('Goals (one per line)','الأهداف (هدف بكل سطر)')+'</label><textarea id="fg">'+esc(draft.goals)+'</textarea>'+
  '<div class="note" style="margin-top:10px">'+L('Defaults: bounded autonomy, read data on, modify data off, external actions off, 30 brain calls per day.','الافتراضي: استقلالية محدودة، قراءة البيانات مفعلة، التعديل وإجراءات الخارج مغلقة، 30 طلب يومياً.')+'</div><div class="row" style="margin-top:12px"><button class="btn" id="gGo">'+L('Create and validate','أنشئ وتحقق')+'</button></div></div>'
}
function bindNew(){
  function rd(){draft={name:$('#fn').value,purpose:$('#fp').value,traits:$('#ft').value,skills:$('#fs').value,goals:$('#fg').value}}
  ['fn','fp','ft','fs','fg'].forEach(function(i){$('#'+i).oninput=rd});
  $('#gAI').onclick=async function(){var d=$('#gd').value.trim();if(!d)return;$('#gS').textContent=L('Thinking...','أفكر...');
    try{var o=await think({mode:'genesis',message:d});draft={name:String(o.name||'').slice(0,24),purpose:String(o.purpose||''),traits:(o.traits||[]).join(', '),skills:(o.skills||[]).join(', '),goals:(o.goals||[]).join('\n')};render()}
    catch(e){$('#gS').textContent=L('Brain unavailable, fill by hand.','العقل غير متاح، املأ يدوياً.')}};
  $('#gGo').onclick=async function(){rd();var sp=function(s){return s.split(/[,\n،]/).map(function(x){return x.trim()}).filter(Boolean).slice(0,10)};
    var g={name:draft.name.trim(),purpose:draft.purpose.trim(),traits:sp(draft.traits),skills:sp(draft.skills),goals:draft.goals.split('\n').map(function(x){return x.trim()}).filter(Boolean).slice(0,6)};
    if(!g.name||g.purpose.length<10){toast(L('Name and a purpose (10+ chars) are required','الاسم والغرض (10 أحرف+) مطلوبان'));return}
    $('#gGo').disabled=true;var e=await createEntity(g);draft={name:'',purpose:'',traits:'',skills:'',goals:''};toast(e.lifecycle==='ACTIVE'?L('Validated. Entity is ACTIVE.','تم التحقق. الكيان نشط.'):L('Quarantined. See audit.','عُزل. راجع السجل.'));location.hash='#/e/'+e.id}
}

/* ---------- squads (v0.5): organizations of entities ---------- */
var sqSel={name:'',mission:'',members:{},run:null,busy:false};
function vSquads(){
  var es=list().filter(function(e){return e.lifecycle==='ACTIVE'}),sq=Object.keys(DB.squads).map(function(k){return DB.squads[k]}).sort(function(a,b){return b.ts-a.ts});
  var mem=es.map(function(e){return '<label class="mk"><input type="checkbox" data-m="'+e.id+'"'+(sqSel.members[e.id]?' checked':'')+'> <span>'+esc(e.name)+'</span></label>'}).join('');
  var list_=sq.map(function(q){var last=q.runs&&q.runs[0];return '<div class="card"><div class="row"><b>'+esc(q.name)+'</b><span class="sp"></span><span class="chip">'+q.members.length+' '+L('members','أعضاء')+'</span></div><div class="mu sm" style="margin:4px 0 8px">'+esc(q.mission)+'</div>'+
    q.members.map(function(m){var e=DB.entities[m];return '<span class="chip" style="border-color:'+(e?accent(e.id):'var(--line)')+'">'+esc(e?e.name:'?')+(m===q.lead?' ★':'')+'</span>'}).join('')+
    (last?'<div class="sm" style="margin-top:10px"><b>'+L('Last result','آخر نتيجة')+' · '+ago(last.ts)+'</b><div style="white-space:pre-wrap;margin-top:4px">'+esc(last.result)+'</div><details style="margin-top:6px"><summary class="mu sm">'+L('Steps','الخطوات')+' ('+last.steps.length+')</summary>'+last.steps.map(function(x){return '<div class="sm" style="margin-top:6px"><b>'+esc(x.name)+'</b> <span class="mu">'+(x.sig?'✓ '+L('signed','موقّع'):'')+'</span><div style="white-space:pre-wrap">'+esc(x.text)+'</div></div>'}).join('')+'</details></div>':'')+
    '<div class="row" style="margin-top:10px"><button class="btn" data-run="'+q.id+'"'+(sqSel.busy?' disabled':'')+'>'+L('Run mission','شغّل المهمة')+'</button><button class="btn d" data-del="'+q.id+'">'+L('Delete','حذف')+'</button><span class="mu sm" id="sqS_'+q.id+'"></span></div></div>'}).join('');
  return '<h1>'+L('Squads','الفرق')+'</h1><div class="mu sm">'+L('A squad is a team of ACTIVE entities. The lead splits the mission, each member answers over a signed EONP message, then the lead writes the result.','الفريق مجموعة كيانات نشطة. القائد يقسّم المهمة وكل عضو يرد عبر رسالة EONP موقّعة ثم يكتب القائد النتيجة.')+'</div>'+
   '<div class="card" style="margin-top:12px"><h3>'+L('New squad','فريق جديد')+'</h3>'+(es.length<2?'<div class="note">'+L('You need at least two ACTIVE entities.','تحتاج كيانين نشطين على الأقل.')+'</div>':
   '<label>'+L('Name','الاسم')+'</label><input id="qn" maxlength="30" value="'+esc(sqSel.name)+'"><label>'+L('Mission','المهمة')+'</label><textarea id="qm">'+esc(sqSel.mission)+'</textarea><label>'+L('Members (2 to 4, the first one ticked leads)','الأعضاء (2 إلى 4، أول من تختاره يقود)')+'</label><div class="mks">'+mem+'</div><div class="note" style="margin-top:8px">'+L('Read-only: squads cannot modify data or take external actions in v0.','للقراءة فقط: الفرق لا تعدّل بيانات ولا تنفذ إجراءات خارجية في v0.')+'</div><div class="row" style="margin-top:10px"><button class="btn" id="qc">'+L('Create squad','أنشئ الفريق')+'</button></div>')+'</div>'+(list_||'<div class="card mu sm">'+L('No squads yet.','لا فرق بعد.')+'</div>')
}
function bindSquads(){
  function keep(){if(!$('#qn'))return;sqSel.name=$('#qn').value;sqSel.mission=$('#qm').value;document.querySelectorAll('[data-m]').forEach(function(c){if(c.checked){if(!sqSel.members[c.dataset.m])sqSel.members[c.dataset.m]=Date.now()}else delete sqSel.members[c.dataset.m]})}
  if($('#qn')){$('#qn').oninput=$('#qm').oninput=keep;document.querySelectorAll('[data-m]').forEach(function(c){c.onchange=keep})}
  if($('#qc'))$('#qc').onclick=function(){keep();var ids=Object.keys(sqSel.members).sort(function(a,b){return sqSel.members[a]-sqSel.members[b]});
    if(!sqSel.name.trim()||sqSel.mission.trim().length<10){toast(L('Name and a mission (10+ chars) are required','الاسم ومهمة (10 أحرف+) مطلوبان'));return}
    if(ids.length<2||ids.length>4){toast(L('Pick 2 to 4 members','اختر من 2 إلى 4 أعضاء'));return}
    var id=rid('sq');DB.squads[id]={id:id,name:sqSel.name.trim().slice(0,30),mission:sqSel.mission.trim().slice(0,400),members:ids,lead:ids[0],runs:[],ts:Date.now()};DB.squpd=Date.now();
    audit(ids[0],'squad','squad "'+DB.squads[id].name+'" created with '+ids.length+' members');sqSel={name:'',mission:'',members:{},run:null,busy:false};save();render()};
  document.querySelectorAll('[data-del]').forEach(function(b){b.onclick=function(){delete DB.squads[b.dataset.del];DB.squpd=Date.now();save();render()}});
  document.querySelectorAll('[data-run]').forEach(function(b){b.onclick=function(){runSquad(b.dataset.run)}})
}
async function runSquad(id){
  var q=DB.squads[id];if(!q||sqSel.busy)return;var st=function(t){var el=document.getElementById('sqS_'+id);if(el)el.textContent=t};
  var ms=q.members.map(function(m){return DB.entities[m]}).filter(function(e){return e&&e.lifecycle==='ACTIVE'});
  if(ms.length<2){toast(L('Not enough ACTIVE members','لا يكفي أعضاء نشطين'));return}
  for(var i=0;i<ms.length;i++)if(!budget(ms[i])){toast(ms[i].name+': '+L('daily limit reached','بلغ الحد اليومي'));return}
  sqSel.busy=true;var steps=[],lead=ms[0],kk=keys(),ctx='';
  try{
    for(var i=1;i<ms.length;i++){
      var e=ms[i];st(L('Asking ','أسأل ')+e.name+'...');
      var task='Squad "'+q.name+'" mission: '+q.mission+(ctx?'\nWhat the squad has so far:\n'+ctx:'')+'\nGive your part of the work in under 120 words.';
      var o=await think({mode:'eonp',genome:gview(e),memory:memPick(e,10),permissions:{read_data:true,modify_data:false,external_actions:false},sender:lead.name,message:task});
      var txt=String(o.reply||'').slice(0,900),sg=false;
      if(kk[e.id]){try{var sig=await sign(e.id,txt);sg=await verify(e.id,txt,sig)}catch(x){}}
      DB.msgs.unshift({ts:Date.now(),id:rid('msg'),type:'squad_reply',sender:e.id,recipient:lead.id,t:'squad '+q.name});
      spend(e);steps.push({e:e.id,name:e.name,text:txt,sig:sg});ctx+='- '+e.name+': '+txt+'\n';if(o.learn)(o.learn||[]).slice(0,1).forEach(function(l){addMem(e,l.type,l.text)})
    }
    st(L('Lead is writing the result...','القائد يكتب النتيجة...'));
    var fo=await think({mode:'eonp',genome:gview(lead),memory:memPick(lead,10),permissions:{read_data:true,modify_data:false,external_actions:false},sender:'squad "'+q.name+'"',message:'You lead squad "'+q.name+'". Mission: '+q.mission+'\nMember reports:\n'+ctx+'Write the final combined result in under 160 words.'});
    spend(lead);q.runs=q.runs||[];q.runs.unshift({ts:Date.now(),steps:steps,result:String(fo.reply||'').slice(0,1200)});q.runs.length=Math.min(q.runs.length,3);DB.squpd=Date.now();
    audit(lead.id,'squad','mission run for "'+q.name+'" finished ('+steps.length+' member replies)');
  }catch(x){toast(L('Run failed: ','فشل التشغيل: ')+(x&&x.message||x))}
  sqSel.busy=false;save();render()
}

/* ---------- developer API (v0.7) ---------- */
var devSt={keys:null,fresh:'',err:'',busy:false};
async function devLoad(){if(!tok()){devSt.keys=null;return}try{var r=await fetch('/api/keys',{headers:hdr()});var d=await r.json();devSt.keys=d.ok?d.keys:[];devSt.err=d.ok?'':(d.error||'')}catch(e){devSt.err='network'}render()}
function vDev(){
  var base=location.origin,si=!!tok();
  var keys=(devSt.keys||[]).map(function(k){return '<div class="tg"><div><b class="sm">'+esc(k.label)+'</b><div class="mu sm">'+esc(k.prefix)+'… · '+ago(k.created)+(k.last?' · '+L('used','استُخدم')+' '+ago(k.last):' · '+L('never used','لم يُستخدم'))+'</div></div><button class="btn d" data-rk="'+k.id+'">'+L('Revoke','إلغاء')+'</button></div>'}).join('')||'<div class="mu sm">'+L('No keys yet.','لا مفاتيح بعد.')+'</div>';
  var ex='curl '+base+'/api/v1/entities \\\n  -H "Authorization: Bearer eonk_YOUR_KEY"\n\ncurl -X POST '+base+'/api/v1/entities/ENTITY_ID/chat \\\n  -H "Authorization: Bearer eonk_YOUR_KEY" \\\n  -H "content-type: application/json" \\\n  -d \'{"message":"Summarize your purpose"}\'';
  return '<h1>'+L('Developer API','واجهة المطورين')+'</h1><div class="mu sm">'+L('Use your synced entities from your own apps. Read entity identity and chat with ACTIVE entities. Chat is stateless and read-only: it never changes memory or takes actions.','استخدم كياناتك المتزامنة من تطبيقاتك. اقرأ هوية الكيان وتحدث مع الكيانات النشطة. المحادثة بلا حالة وللقراءة فقط: لا تغيّر الذاكرة ولا تنفذ إجراءات.')+'</div>'+
  '<div class="card" style="margin-top:12px"><h3>'+L('API keys','مفاتيح API')+'</h3>'+(!si?'<div class="note">'+L('Sign in with your AETHON account to create keys. Your entities are read from your synced account.','سجّل الدخول بحساب AETHON لإنشاء مفاتيح. تُقرأ كياناتك من حسابك المتزامن.')+'</div><div class="row" style="margin-top:10px"><button class="btn" id="dsg">'+L('Sign in','تسجيل الدخول')+'</button></div>':
   (devSt.fresh?'<div class="note" style="border-style:solid;border-color:var(--ok);margin-bottom:10px"><b>'+L('Copy it now, it is shown once:','انسخه الآن، يظهر مرة واحدة:')+'</b><pre style="user-select:all;word-break:break-all;white-space:pre-wrap">'+esc(devSt.fresh)+'</pre><button class="btn g" id="dcp">'+L('Copy','نسخ')+'</button></div>':'')+keys+
   '<div class="row" style="margin-top:12px"><input id="dl" placeholder="'+L('Key name (optional)','اسم المفتاح (اختياري)')+'" style="flex:1;min-width:160px" maxlength="30"><button class="btn" id="dk"'+(devSt.busy?' disabled':'')+'>'+L('Create key','أنشئ مفتاحاً')+'</button></div>'+(devSt.err?'<div class="sm" style="color:var(--bad);margin-top:6px">'+esc(devSt.err)+'</div>':'')+'<div class="mu sm" style="margin-top:8px">'+L('Up to 5 keys. Sync first so your entities are in the cloud (Home, Sync now).','حتى 5 مفاتيح. زامن أولاً حتى تكون كياناتك في السحابة.')+'</div>')+'</div>'+
  '<div class="card"><h3>'+L('Endpoints','نقاط الوصول')+'</h3><div class="sm"><code>GET /api/v1/entities</code><br><code>GET /api/v1/entities/{id}</code><br><code>POST /api/v1/entities/{id}/chat</code></div><div class="mu sm" style="margin-top:8px">'+L('Limit: 100 chats per key per day. Entity JSON includes id, name, purpose, traits, skills, goals, lifecycle, version, public key and fingerprint. Private keys never leave the device.','الحد: 100 محادثة لكل مفتاح يومياً. يتضمن JSON الكيان المعرف والاسم والغرض والسمات والمهارات والأهداف والحالة والنسخة والمفتاح العام والبصمة. المفاتيح الخاصة لا تغادر الجهاز.')+'</div></div>'+
  '<div class="card"><h3>'+L('Example','مثال')+'</h3><pre dir="ltr" style="white-space:pre;overflow:auto">'+esc(ex)+'</pre></div>'
}
function bindDev(){
  if(!tok())setTimeout(function(){if(tok()&&location.hash==='#/dev')render()},1200);
  if(devSt.keys===null&&tok())devLoad();
  if($('#dsg'))$('#dsg').onclick=function(){window.AethonAuth&&window.AethonAuth.open()};
  if($('#dcp'))$('#dcp').onclick=function(){try{navigator.clipboard.writeText(devSt.fresh);toast(L('Copied','تم النسخ'))}catch(e){toast(L('Select and copy manually','حدده وانسخه يدوياً'))}};
  if($('#dk'))$('#dk').onclick=async function(){devSt.busy=true;devSt.err='';var lab=$('#dl').value;try{var r=await fetch('/api/keys',{method:'POST',headers:hdr(),body:JSON.stringify({label:lab})});var d=await r.json();if(d.ok){devSt.fresh=d.key;devSt.keys=null}else devSt.err=d.error==='max_keys'?L('You already have 5 keys. Revoke one first.','لديك 5 مفاتيح. ألغِ واحداً أولاً.'):(d.error||'error')}catch(e){devSt.err='network'}devSt.busy=false;if(devSt.keys===null)await devLoad();else render()};
  document.querySelectorAll('[data-rk]').forEach(function(b){b.onclick=async function(){try{await fetch('/api/keys?id='+b.dataset.rk,{method:'DELETE',headers:hdr()})}catch(e){}devSt.keys=null;devSt.fresh='';await devLoad()}})
}

/* ---------- marketplace (v0.8): free community templates ---------- */
var mkSt={items:null,mine:null,err:'',busy:false,sel:''};
async function mkLoad(){try{var r=await fetch('/api/market');var d=await r.json();mkSt.items=d.ok?d.items:[]}catch(e){mkSt.items=[];mkSt.err='network'}
  if(tok()){try{var r2=await fetch('/api/market?mine=1',{headers:hdr()});var d2=await r2.json();mkSt.mine=d2.ok?d2.items:[]}catch(e){mkSt.mine=[]}}else mkSt.mine=[];render()}
function mkCard(t,mine){return '<div class="card"><div class="row"><b>'+esc(t.name)+'</b><span class="sp"></span><span class="chip">'+t.installs+' '+L('installs','تثبيت')+'</span></div><div class="mu sm" style="margin:4px 0 8px">'+esc(t.purpose)+'</div>'+chips(t.skills.slice(0,4))+chips(t.traits.slice(0,3))+'<div class="mu sm" style="margin-top:6px">'+esc(t.author)+' · '+ago(t.created)+'</div><div class="row" style="margin-top:10px">'+(mine?'<button class="btn d" data-un="'+t.id+'">'+L('Unpublish','إلغاء النشر')+'</button>':'<button class="btn" data-in="'+t.id+'">'+L('Install','تثبيت')+'</button>')+'</div></div>'}
function vMarket(){
  var si=!!tok(),mine=mkSt.mine||[],own=list().filter(function(e){return e.lifecycle==='ACTIVE'});
  var cards=(mkSt.items||[]).map(function(t){return mkCard(t,false)}).join('')||'<div class="card mu sm">'+(mkSt.items===null?L('Loading...','جار التحميل...'):L('No templates yet. Publish the first one.','لا قوالب بعد. انشر أول قالب.'))+'</div>';
  return '<h1>'+L('Marketplace','السوق')+'</h1><div class="mu sm">'+L('Free community templates. A template is only a genome (name, purpose, traits, skills, goals). Installing creates a brand new entity on your device with its own keys, empty memory and all permissions off.','قوالب مجتمع مجانية. القالب مجرد جينوم (اسم وغرض وسمات ومهارات وأهداف). التثبيت ينشئ كياناً جديداً على جهازك بمفاتيحه وذاكرة فارغة وكل الصلاحيات مغلقة.')+'</div>'+
  '<div class="card" style="margin-top:12px"><h3>'+L('Publish a template','انشر قالباً')+'</h3>'+(!si?'<div class="note">'+L('Sign in with your AETHON account to publish. Browsing and installing are open to everyone.','سجّل الدخول لتنشر. التصفح والتثبيت متاحان للجميع.')+'</div><div class="row" style="margin-top:10px"><button class="btn" id="msg">'+L('Sign in','تسجيل الدخول')+'</button></div>':
   (own.length?'<label>'+L('Choose one of your ACTIVE entities','اختر أحد كياناتك النشطة')+'</label><select id="mse">'+own.map(function(e){return '<option value="'+e.id+'"'+(mkSt.sel===e.id?' selected':'')+'>'+esc(e.name)+'</option>'}).join('')+'</select><div class="note" style="margin-top:8px">'+L('Only the genome is shared. Memory, chat, keys and your account email are never published; you appear as an anonymous "Builder" label. Max 5 per day.','يُشارَك الجينوم فقط. الذاكرة والمحادثة والمفاتيح وبريدك لا تُنشر أبداً؛ تظهر باسم مجهول "Builder". حتى 5 يومياً.')+'</div><div class="row" style="margin-top:10px"><button class="btn" id="mpb"'+(mkSt.busy?' disabled':'')+'>'+L('Publish','نشر')+'</button></div>':'<div class="note">'+L('You need an ACTIVE entity to publish.','تحتاج كياناً نشطاً للنشر.')+'</div>')+(mkSt.err?'<div class="sm" style="color:var(--bad);margin-top:6px">'+esc(mkSt.err)+'</div>':''))+'</div>'+
  (mine.length?'<div class="sec"><h3>'+L('Your listings','قوائمك')+'</h3></div><div class="eg">'+mine.map(function(t){return mkCard(t,true)}).join('')+'</div>':'')+
  '<div class="sec"><h3>'+L('Community templates','قوالب المجتمع')+'</h3></div><div class="eg">'+cards+'</div>'
}
function bindMarket(){
  if(mkSt.items===null)mkLoad();else if(tok()&&mkSt.mine&&!mkSt.mine.length&&!mkSt.chk){mkSt.chk=1;mkLoad()}
  if(!tok())setTimeout(function(){if(tok()&&location.hash==='#/market'){mkSt.chk=0;render()}},1200);
  if($('#msg'))$('#msg').onclick=function(){window.AethonAuth&&window.AethonAuth.open()};
  if($('#mse'))$('#mse').onchange=function(){mkSt.sel=$('#mse').value};
  if($('#mpb'))$('#mpb').onclick=async function(){var id=$('#mse').value,e=DB.entities[id];if(!e)return;mkSt.busy=true;mkSt.err='';render();
    try{var r=await fetch('/api/market',{method:'POST',headers:hdr(),body:JSON.stringify({genome:{name:e.name,purpose:e.purpose,traits:e.traits,skills:e.skills,goals:e.goals}})});var d=await r.json();
      if(d.ok){toast(L('Published','تم النشر'));mkSt.items=null}else mkSt.err=({content_not_allowed:L('Template text contains links or instruction-like phrases and cannot be published.','نص القالب يحتوي روابط أو عبارات تشبه التعليمات ولا يمكن نشره.'),publish_limit:L('Daily publish limit reached.','بلغت حد النشر اليومي.'),max_listings:L('Listing limit reached.','بلغت حد القوائم.')})[d.error]||d.error||'error'}catch(x){mkSt.err='network'}
    mkSt.busy=false;if(mkSt.items===null)mkLoad();else render()};
  document.querySelectorAll('[data-in]').forEach(function(b){b.onclick=async function(){b.disabled=true;
    try{var r=await fetch('/api/market?install='+b.dataset.in,{method:'POST',headers:hdr(),body:'{}'});var d=await r.json();if(!d.ok){toast(d.error==='daily_limit'?L('Daily install limit reached','بلغت حد التثبيت اليومي'):L('Install failed','فشل التثبيت'));b.disabled=false;return}
      var g=d.genome,e=await createEntity({name:g.name,purpose:g.purpose,traits:g.traits,skills:g.skills,goals:g.goals});audit(e.id,'market','installed from template "'+g.name+'" by '+g.author);save();toast(L('Installed. Entity is ','تم التثبيت. الكيان ')+e.lifecycle);location.hash='#/e/'+e.id}catch(x){toast(L('Install failed','فشل التثبيت'));b.disabled=false}}});
  document.querySelectorAll('[data-un]').forEach(function(b){b.onclick=async function(){try{await fetch('/api/market?id='+b.dataset.un,{method:'DELETE',headers:hdr()})}catch(e){}mkSt.items=null;mkLoad()}})
}
var tab='chat',busy=false;
function vEntity(id){
  var e=DB.entities[id];if(!e)return '<div class="card">'+L('Not found','غير موجود')+'</div>';
  var T=[['chat',L('Chat','محادثة')],['mem',L('Memory','الذاكرة')],['gen',L('Genome','التكوين')],['evo',L('Evolution','التطور')],['gov',L('Governance','الحوكمة')],['aud',L('Audit','التدقيق')]];
  var head='<div class="card ag" style="--ac:'+accent(e.id)+'"><div class="row"><h2 style="margin:0">'+esc(e.name)+'</h2><span class="sp"></span>'+stPill(e.lifecycle)+'</div><div class="mu sm" style="margin-top:4px">'+esc(e.purpose)+'</div><div class="mu sm" style="margin-top:6px">'+e.id+' · '+e.alg+' · '+e.fp+' · v'+e.genome.version+(e.parent&&DB.entities[e.parent]?' · '+L('from','من')+' <a href="#/e/'+e.parent+'" style="color:var(--c1)">'+esc(DB.entities[e.parent].name)+'</a>':'')+'</div><div class="agl" style="margin-top:10px"><span>'+L('NEURAL LOAD','الحمل العصبي')+'</span><span>'+loadOf(e)+'%</span></div><div class="bar"><i style="width:'+Math.max(loadOf(e),2)+'%"></i></div></div>';
  var tabs='<div class="tabs">'+T.map(function(t){return '<div class="tab '+(tab===t[0]?'on':'')+'" data-tab="'+t[0]+'">'+t[1]+'</div>'}).join('')+'</div>';
  var body='';
  if(tab==='chat'){
    var can=e.lifecycle==='ACTIVE';
    body='<div class="card"><div class="chat" id="chat">'+(e.chat.slice(-30).map(function(m){return '<div class="m '+(m.role==='user'?'u':'e')+'">'+esc(m.text)+'</div>'}).join('')||'<div class="mu sm">'+L('Say hello. It will remember what matters.','قل مرحباً. سيتذكر ما يهم.')+'</div>')+'</div>'+
     (can?'<div class="row"><input id="cm" placeholder="'+L('Message or task...','رسالة أو مهمة...')+'" style="flex:1"><button class="btn" id="cs">'+L('Send','إرسال')+'</button></div><div class="mu sm" style="margin-top:6px">'+L('Calls today','طلبات اليوم')+': '+(e.usage.day===new Date().toISOString().slice(0,10)?e.usage.n:0)+' / '+e.limits.daily_calls+'</div>':'<div class="note">'+L('Entity is not ACTIVE. Activate it in Governance.','الكيان غير نشط. فعّله من الحوكمة.')+'</div>')+'</div>'
  }
  if(tab==='mem'){
    var order=['semantic','episodic','procedural','working'];
    body=order.map(function(ty){var ms=e.mem.filter(function(m){return m.type===ty});return '<div class="card"><h3>'+T(ty)+' ('+ms.length+')</h3>'+(ms.slice(0,12).map(function(m){return '<div class="tg"><span class="sm">'+esc(m.text)+'</span><button class="ib" data-delm="'+m.id+'">✕</button></div>'}).join('')||'<span class="mu sm">-</span>')+'</div>'}).join('')+
     '<div class="row"><button class="btn g" id="mx">'+L('Export memory','تصدير الذاكرة')+'</button><button class="btn d" id="mw">'+L('Delete all memory','حذف كل الذاكرة')+'</button></div>'
  }
  if(tab==='gen'){
    body='<div class="card"><h3>'+L('Genome','التكوين')+' v'+e.genome.version+'</h3><div class="sm"><b>'+L('Traits','السمات')+'</b><br>'+chips(e.traits)+'<br><b>'+L('Skills','المهارات')+'</b><br>'+chips(e.skills)+'<br><b>'+L('Goals','الأهداف')+'</b>'+(e.goals.map(function(g){return '<div>• '+esc(g)+'</div>'}).join('')||' -')+'</div></div>'+
     '<div class="card"><h3>'+L('Lineage','النسب')+'</h3><div class="mu sm">'+L('Create a derived entity with its own identity, resources and a record of where it came from.','أنشئ كياناً مشتقاً بهوية وموارد مستقلة وسجل أصله.')+'</div><div class="row" style="margin-top:8px"><button class="btn g" id="dv">'+L('Derive a new EON','اشتق كياناً')+'</button></div></div>'+
     '<div class="card"><h3>'+L('Public identity (JWK)','الهوية العامة')+'</h3><pre>'+esc(JSON.stringify({entity_id:e.id,species:e.species,genome_version:e.genome.version,alg:e.alg,public_key:e.pub.x||e.pub.y,lifecycle:e.lifecycle},null,1))+'</pre><button class="btn g" id="gx">'+L('Export genome','تصدير التكوين')+'</button></div>'
  }
  if(tab==='evo'){
    var ps=e.proposals.slice(0,6);
    body='<div class="card"><h3>'+L('Evolution engine','محرك التطور')+'</h3><div class="mu sm">'+L('It proposes small genome changes. Nothing applies without your approval, a validation pass and a saved rollback point.','يقترح تعديلات صغيرة على التكوين. لا شيء يُطبق دون موافقتك وفحص ونقطة رجوع.')+'</div><div class="row" style="margin-top:8px"><button class="btn" id="ev"'+(e.lifecycle==='ACTIVE'?'':' disabled')+'>'+L('Propose improvement','اقترح تحسيناً')+'</button><span class="mu sm" id="evS"></span></div></div>'+
     ps.map(function(p){return '<div class="card"><div class="row"><b class="sm">'+esc(p.summary)+'</b><span class="sp"></span><span class="pill">'+p.status+'</span></div><div class="mu sm">'+esc(p.rationale)+'</div><pre>'+esc(JSON.stringify(p.changes,null,1))+'</pre>'+(p.status==='pending'?'<div class="row"><button class="btn" data-ap="'+p.id+'">'+L('Approve','موافقة')+'</button><button class="btn g" data-rj="'+p.id+'">'+L('Reject','رفض')+'</button></div>':'')+'</div>'}).join('')+
     (e.genome.history.length?'<div class="card"><h3>'+L('Versions','الإصدارات')+'</h3><div class="mu sm">v'+e.genome.version+' ('+L('current','الحالي')+'), '+e.genome.history.map(function(h){return 'v'+h.version}).join(', ')+'</div><button class="btn g" id="rb" style="margin-top:8px">'+L('Roll back one version','ارجع إصداراً')+'</button></div>':'')
  }
  if(tab==='gov'){
    function tg(k,lock){return '<div class="tg"><div><b class="sm">'+k+'</b><div class="mu sm">'+({read_data:L('May read shared data in tasks','يقرأ البيانات المشتركة'),modify_data:L('May modify data','يعدل البيانات'),external_actions:L('Real-world actions (locked in v0)','إجراءات خارجية (مقفلة في v0)')}[k])+'</div></div><button class="sw'+(e.perms[k]?' on':'')+(lock?' lock':'')+'" data-perm="'+k+'" '+(lock?'disabled':'')+'></button></div>'}
    body='<div class="card"><h3>'+L('Permissions','الصلاحيات')+'</h3>'+tg('read_data')+tg('modify_data')+tg('external_actions',true)+'</div>'+
     '<div class="card"><h3>'+L('Resource limit','حد الموارد')+'</h3><label>'+L('Brain calls per day','طلبات العقل يومياً')+': <b id="lv">'+e.limits.daily_calls+'</b></label><input type="range" id="lim" min="5" max="100" step="5" value="'+e.limits.daily_calls+'"></div>'+
     '<div class="card"><h3>'+L('Lifecycle','دورة الحياة')+'</h3><div class="row">'+
      (e.lifecycle==='ACTIVE'?'<button class="btn g" data-st="PAUSED">'+L('Pause','إيقاف مؤقت')+'</button><button class="btn d" data-st="QUARANTINED">'+L('Quarantine','عزل')+'</button>':'')+
      (e.lifecycle==='PAUSED'?'<button class="btn" data-st="ACTIVE">'+L('Resume','استئناف')+'</button>':'')+
      (e.lifecycle==='QUARANTINED'||e.lifecycle==='INITIALIZED'?'<button class="btn" id="rv">'+L('Re-validate','إعادة الفحص')+'</button>':'')+
      (e.lifecycle==='ARCHIVED'?'<button class="btn g" data-st="PAUSED">'+L('Restore','استعادة')+'</button>':'<button class="btn g" data-st="ARCHIVED">'+L('Archive','أرشفة')+'</button>')+
      '</div></div><div class="card"><button class="btn d" id="del">'+L('Delete entity and its keys','حذف الكيان ومفاتيحه')+'</button></div>'
  }
  if(tab==='aud'){
    body='<div class="card"><div class="log">'+(DB.audit.filter(function(a){return a.e===e.id}).slice(0,50).map(function(a){return '<div><em>'+new Date(a.ts).toLocaleString((lang==='ar'?'ar-EG':lang==='en'?'en-GB':lang),{hour12:false,month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})+'</em> '+esc(a.k)+' · '+esc(a.t)+'</div>'}).join('')||'-')+'</div></div>'
  }
  return '<div class="ed"><div class="ed-l">'+head+tabs+'</div><div class="ed-r">'+body+'</div></div>'
}
function bindEntity(id){
  var e=DB.entities[id];if(!e)return;
  document.querySelectorAll('[data-tab]').forEach(function(t){t.onclick=function(){tab=t.dataset.tab;render()}});
  var ch=$('#chat');if(ch)ch.scrollTop=ch.scrollHeight;
  if($('#cs')){var go=async function(){var v=$('#cm').value.trim();if(!v||busy)return;
    if(!budget(e)){audit(e.id,'limit','daily brain limit reached');save();toast(L('Daily limit reached for this entity','تم بلوغ الحد اليومي'));return}
    busy=true;e.chat.push({role:'user',text:v,ts:Date.now()});e.usage.n++;save();render();
    try{var o=await think({mode:'chat',genome:gview(e),memory:memPick(e,20),history:e.chat.slice(-9,-1).map(function(m){return {role:m.role,text:m.text}}),permissions:e.perms,message:v});
      var rep=String(o.reply||'...');e.chat.push({role:'entity',text:rep,ts:Date.now()});if(e.chat.length>80)e.chat.splice(0,e.chat.length-80);
      addMem(e,'episodic',L('Owner said: ','المالك قال: ')+v.slice(0,120));
      (o.learn||[]).slice(0,2).forEach(function(l){addMem(e,l&&l.type,l&&l.text)});
      if(o.goal&&typeof o.goal==='string'&&e.goals.length<8){e.goals.push(o.goal.slice(0,120));audit(e.id,'goal','added: '+o.goal.slice(0,60))}
      audit(e.id,'task','chat turn')}
    catch(x){e.chat.push({role:'entity',text:L('My brain is unreachable right now. Try again in a moment.','عقلي غير متاح الآن. جرّب بعد قليل.'),ts:Date.now()});audit(e.id,'error','brain: '+x.message)}
    busy=false;save();render()};
    $('#cs').onclick=go;$('#cm').onkeydown=function(k){if(k.key==='Enter')go()}}
  document.querySelectorAll('[data-delm]').forEach(function(b){b.onclick=function(){e.mem=e.mem.filter(function(m){return m.id!==b.dataset.delm});audit(e.id,'memory','item deleted');save();render()}});
  if($('#mw'))$('#mw').onclick=function(){if(confirm(L('Delete all memory?','حذف كل الذاكرة؟'))){e.mem=[];e.chat=[];audit(e.id,'memory','all memory deleted by owner');save();render()}};
  if($('#mx'))$('#mx').onclick=function(){dl(e.name+'-memory.json',e.mem)};
  if($('#gx'))$('#gx').onclick=function(){dl(e.name+'-genome.json',{entity_id:e.id,species:e.species,genome_version:e.genome.version,identity:{name:e.name,public_key:e.pub},purpose:e.purpose,traits:e.traits,skills:e.skills,goals:e.goals,governance:{autonomy:e.autonomy,permissions:e.perms,limits:e.limits},lineage:e.parent})};
  if($('#dv'))$('#dv').onclick=async function(){var g={name:(e.name+' II').slice(0,24),purpose:e.purpose,traits:e.traits.slice(),skills:e.skills.slice(),goals:e.goals.slice()};var c=await createEntity(g,e.id);audit(e.id,'lineage','derived '+c.id);save();toast(L('Derived entity created','تم إنشاء كيان مشتق'));location.hash='#/e/'+c.id};
  if($('#ev'))$('#ev').onclick=async function(){if(!budget(e)){toast(L('Daily limit reached','بلغت الحد اليومي'));return}e.usage.n++;$('#evS').textContent=L('Thinking...','أفكر...');
    try{var o=await think({mode:'evolve',genome:gview(e),memory:memPick(e,16),history:e.chat.slice(-10).map(function(m){return {role:m.role,text:m.text}})});var c=o.changes||{};
      var ch={};if(typeof c.purpose==='string'&&c.purpose.length>=10)ch.purpose=c.purpose.slice(0,400);['traits','skills','goals'].forEach(function(k){var a=c['add_'+k];if(Array.isArray(a)&&a.length)ch['add_'+k]=a.slice(0,3).map(function(x){return String(x).slice(0,120)})});
      if(!Object.keys(ch).length){$('#evS').textContent=L('No change proposed.','لا تعديل مقترح.');save();return}
      e.proposals.unshift({id:rid('prp'),summary:String(o.summary||'Improvement').slice(0,160),rationale:String(o.rationale||'').slice(0,300),changes:ch,status:'pending',ts:Date.now()});audit(e.id,'evolution','proposal created');save();notify(e.name,L('An evolution proposal needs your approval.','اقتراح تطوير يحتاج موافقتك.'));render()}
    catch(x){$('#evS').textContent=L('Brain unavailable.','العقل غير متاح.')}};
  document.querySelectorAll('[data-ap]').forEach(function(b){b.onclick=function(){var p=e.proposals.find(function(x){return x.id===b.dataset.ap});if(!p)return;
    setState(e,'EVOLVING','testing '+p.id);var snap=JSON.parse(JSON.stringify({version:e.genome.version,purpose:e.purpose,traits:e.traits,skills:e.skills,goals:e.goals}));
    var c=p.changes;if(c.purpose)e.purpose=c.purpose;if(c.add_traits)e.traits=e.traits.concat(c.add_traits).slice(0,12);if(c.add_skills)e.skills=e.skills.concat(c.add_skills).slice(0,14);if(c.add_goals)e.goals=e.goals.concat(c.add_goals).slice(0,8);
    var f=validate(e);if(f.length){e.purpose=snap.purpose;e.traits=snap.traits;e.skills=snap.skills;e.goals=snap.goals;p.status='failed';setState(e,'ACTIVE','change rejected by tests: '+f.join(','));toast(L('Failed tests, not applied','فشل الفحص، لم يُطبق'))}
    else{e.genome.history.unshift(snap);if(e.genome.history.length>10)e.genome.history.length=10;e.genome.version=ver(e.genome.version,c.purpose?1:2);p.status='applied';addMem(e,'procedural','Evolved to v'+e.genome.version+': '+p.summary);audit(e.id,'evolution','applied '+p.id+' → v'+e.genome.version);setState(e,'ACTIVE','new version deployed');toast(L('Applied as v','طُبق كإصدار v')+e.genome.version)}
    save();render()}});
  document.querySelectorAll('[data-rj]').forEach(function(b){b.onclick=function(){var p=e.proposals.find(function(x){return x.id===b.dataset.rj});if(p){p.status='rejected';audit(e.id,'evolution','rejected '+p.id);save();render()}}});
  if($('#rb'))$('#rb').onclick=function(){var h=e.genome.history.shift();if(!h)return;e.purpose=h.purpose;e.traits=h.traits;e.skills=h.skills;e.goals=h.goals;audit(e.id,'evolution','rolled back v'+e.genome.version+' → v'+h.version);e.genome.version=h.version;save();render()};
  document.querySelectorAll('[data-perm]').forEach(function(b){b.onclick=function(){var k=b.dataset.perm;if(k==='external_actions')return;e.perms[k]=!e.perms[k];audit(e.id,'governance',k+' = '+e.perms[k]);save();render()}});
  if($('#lim')){$('#lim').oninput=function(){$('#lv').textContent=this.value};$('#lim').onchange=function(){e.limits.daily_calls=+this.value;audit(e.id,'governance','daily limit '+this.value);save()}}
  document.querySelectorAll('[data-st]').forEach(function(b){b.onclick=function(){setState(e,b.dataset.st,'by owner');save();render()}});
  if($('#rv'))$('#rv').onclick=function(){var f=runValidation(e);toast(f.length?L('Still failing: ','ما زال يفشل: ')+f.join(', '):L('ACTIVE','نشط'));render()};
  if($('#del'))$('#del').onclick=function(){if(!confirm(L('Delete this entity permanently?','حذف الكيان نهائياً؟')))return;var k=keys();delete k[e.id];saveKeys(k);Object.keys(DB.entities).forEach(function(i){if(DB.entities[i].parent===e.id)DB.entities[i].parent=null});delete DB.entities[e.id];delete SIGS[e.id];DB.tomb[e.id]=Date.now();audit(e.id,'delete','entity deleted');save();location.hash='#/entities'}
}
function dl(name,obj){var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(obj,null,2)],{type:'application/json'}));a.download=name.replace(/[^\w.-]+/g,'_');a.click()}
/* network */
var netSel={from:'',to:'',task:'',rp:{read_data:false,modify_data:false}},lastEnv=null;
function vNet(){
  var es=list(),W=520,H=330,cx=W/2,cy=H/2,R=Math.min(cx,cy)-46,pos={};
  es.forEach(function(e,i){var a=es.length===1?0:i/es.length*Math.PI*2-Math.PI/2;pos[e.id]=[cx+(es.length===1?0:R*Math.cos(a)),cy+(es.length===1?0:R*Math.sin(a))]});
  var edges='',used={};
  es.forEach(function(e){if(e.parent&&pos[e.parent])edges+='<line x1="'+pos[e.parent][0]+'" y1="'+pos[e.parent][1]+'" x2="'+pos[e.id][0]+'" y2="'+pos[e.id][1]+'" stroke="var(--c2)" stroke-dasharray="4 4" opacity=".7"/>'});
  DB.msgs.slice(0,30).forEach(function(m){if(m.type!=='task_request'||!pos[m.sender]||!pos[m.recipient])return;var k=m.sender+m.recipient;if(used[k])return;used[k]=1;edges+='<line x1="'+pos[m.sender][0]+'" y1="'+pos[m.sender][1]+'" x2="'+pos[m.recipient][0]+'" y2="'+pos[m.recipient][1]+'" stroke="var(--c1)" stroke-width="2" opacity=".85"/>'});
  var nodes=es.map(function(e){var p=pos[e.id],col=e.lifecycle==='ACTIVE'?accent(e.id):e.lifecycle==='QUARANTINED'?'var(--bad)':'var(--mu)';return '<a href="#/e/'+e.id+'"><circle cx="'+p[0]+'" cy="'+p[1]+'" r="24" fill="'+col+'" opacity=".14" class="nh"/><circle cx="'+p[0]+'" cy="'+p[1]+'" r="16" fill="var(--bg2)" stroke="'+col+'" stroke-width="2"/><circle cx="'+p[0]+'" cy="'+p[1]+'" r="6" fill="'+col+'"/><text x="'+p[0]+'" y="'+(p[1]+31)+'" text-anchor="middle">'+esc(e.name.slice(0,14))+'</text></a>'}).join('');
  var kk=keys(),act=es.filter(function(e){return e.lifecycle==='ACTIVE'&&kk[e.id]});
  var opts=function(sel){return act.map(function(e){return '<option value="'+e.id+'"'+(sel===e.id?' selected':'')+'>'+esc(e.name)+'</option>'}).join('')};
  var disc=es.map(function(e){return '<div class="tg"><div><b class="sm">'+esc(e.name)+'</b><div class="mu sm">'+chips(e.skills.slice(0,4))+'</div></div>'+stPill(e.lifecycle)+'</div>'}).join('')||'<span class="mu sm">-</span>';
  return '<h1>'+L('EON Network','شبكة EON')+'</h1><div class="row" style="margin-bottom:10px"><span class="chip">'+es.length+' '+L('nodes','عقد')+'</span><span class="chip">'+DB.msgs.length+' EONP</span><a class="chip" href="#/squads" style="text-decoration:none;color:var(--c1)">'+L('Squads →','الفرق ←')+'</a></div><div class="ng"><div class="ng-l"><div class="card"><svg viewBox="0 0 '+W+' '+H+'" width="100%">'+(es.length?edges+nodes:'<text x="'+cx+'" y="'+cy+'" text-anchor="middle">'+L('No entities yet','لا كيانات بعد')+'</text>')+'</svg><div class="mu sm">'+L('Dashed: lineage. Solid: EONP task links.','المتقطع: النسب. المتصل: روابط مهام EONP.')+'</div></div>'+
  '</div><div class="ng-r"><div class="card"><h3>EONP · '+L('Task negotiation','التفاوض على مهمة')+'</h3>'+(act.length<2?'<div class="note">'+L('You need two ACTIVE entities to exchange tasks.','تحتاج كيانين نشطين لتبادل المهام.')+'</div>':
   '<label>'+L('From','من')+'</label><select id="nf">'+opts(netSel.from)+'</select><label>'+L('To','إلى')+'</label><select id="nt">'+opts(netSel.to||(act[1]&&act[1].id))+'</select><label>'+L('Task','المهمة')+'</label><textarea id="nk">'+esc(netSel.task)+'</textarea>'+
   '<div class="tg"><span class="sm">read_data</span><button class="sw'+(netSel.rp.read_data?' on':'')+'" data-rp="read_data"></button></div><div class="tg"><span class="sm">modify_data</span><button class="sw'+(netSel.rp.modify_data?' on':'')+'" data-rp="modify_data"></button></div><div class="tg"><span class="sm">external_actions</span><button class="sw lock" disabled></button></div>'+
   '<div class="row" style="margin-top:10px"><button class="btn" id="ns">'+L('Sign and send','وقّع وأرسل')+'</button><span class="mu sm" id="nS"></span></div>')+'</div>'+
  (lastEnv?'<div class="card"><h3>'+L('Last exchange','آخر تبادل')+'</h3><div class="sm"><b>'+L('Signature check','فحص التوقيع')+':</b> '+lastEnv.sig+'<br><b>'+L('Result','النتيجة')+':</b> '+esc(lastEnv.reply)+'</div><pre>'+esc(JSON.stringify(lastEnv.env,null,1))+'</pre></div>':'')+
  '<div class="card"><h3>'+L('Discovery','الاكتشاف')+'</h3>'+disc+'</div></div></div>'
}
function bindNet(){
  document.querySelectorAll('[data-rp]').forEach(function(b){b.onclick=function(){keep();netSel.rp[b.dataset.rp]=!netSel.rp[b.dataset.rp];render()}});
  function keep(){if($('#nf')){netSel.from=$('#nf').value;netSel.to=$('#nt').value;netSel.task=$('#nk').value}}
  if($('#nf')){$('#nf').onchange=$('#nt').onchange=keep}
  if($('#ns'))$('#ns').onclick=async function(){keep();var S=DB.entities[netSel.from||$('#nf').value],R=DB.entities[netSel.to||$('#nt').value],task=netSel.task.trim();
    var st=function(t){$('#nS').textContent=t};
    if(!S||!R||S.id===R.id){st(L('Pick two different entities','اختر كيانين مختلفين'));return}if(!task){st(L('Write a task','اكتب مهمة'));return}
    if(!budget(R)){st(L('Recipient hit its daily limit','المستلم بلغ حده اليومي'));audit(R.id,'limit','EONP request refused: daily limit');save();return}
    var env={protocol:'EONP/1.0',message_id:rid('msg'),sender:S.id,recipient:R.id,type:'task_request',task:{description:task.slice(0,600),deadline:null},permissions:{read_data:!!netSel.rp.read_data,modify_data:!!netSel.rp.modify_data,external_actions:false},ts:new Date().toISOString()};
    var body=JSON.stringify(env);st(L('Signing...','أوقع...'));env.signature=await sign(S.id,body);
    var ok=await verify(S.id,body,env.signature),sigtxt=ok?'valid':'INVALID';
    audit(S.id,'eonp','sent '+env.message_id+' to '+R.name);DB.msgs.unshift({id:env.message_id,type:'task_request',sender:S.id,recipient:R.id,ts:Date.now()});
    if(!ok){audit(R.id,'security','rejected message with bad signature');save();st(L('Rejected: bad signature','رُفض: توقيع غير صالح'));return}
    var granted={read_data:env.permissions.read_data&&R.perms.read_data,modify_data:env.permissions.modify_data&&R.perms.modify_data,external_actions:false};
    audit(R.id,'eonp','accepted '+env.message_id+' from '+S.name+' (granted '+Object.keys(granted).filter(function(k){return granted[k]}).join(',')+')');
    st(L('Recipient is thinking...','المستلم يفكر...'));R.usage.n++;
    var reply;try{var o=await think({mode:'eonp',genome:gview(R),memory:memPick(R,12),permissions:granted,sender:S.name,message:task});reply=String(o.reply||'')}catch(x){reply=L('(brain unavailable)','(العقل غير متاح)')}
    var re={protocol:'EONP/1.0',message_id:rid('msg'),sender:R.id,recipient:S.id,type:'result',in_reply_to:env.message_id,result:{text:reply.slice(0,1200)},ts:new Date().toISOString()};
    re.signature=await sign(R.id,JSON.stringify(re));var ok2=await verify(R.id,JSON.stringify({protocol:re.protocol,message_id:re.message_id,sender:re.sender,recipient:re.recipient,type:re.type,in_reply_to:re.in_reply_to,result:re.result,ts:re.ts}),re.signature);
    DB.msgs.unshift({id:re.message_id,type:'result',sender:R.id,recipient:S.id,ts:Date.now()});audit(S.id,'eonp','received result '+re.message_id+' ('+(ok2?'valid':'invalid')+')');
    addMem(S,'episodic','Asked '+R.name+': '+task.slice(0,100));addMem(R,'episodic','Did a task for '+S.name+': '+task.slice(0,100));
    lastEnv={sig:sigtxt+' / '+(ok2?'valid':'INVALID'),reply:reply,env:env};save();render()}
}
function vAbout(){
  var layers=[['EXPERIENCE','dashboard, chat, network map','live'],['IDENTITY','Ed25519 keys, signed messages','live'],['GENESIS','genome, validation, lineage','live'],['COGNITION','free AI chain, bounded','live'],['MEMORY','4 types, export and delete','live'],['RUNTIME','per-entity limits, pause, quarantine','partial'],['NETWORK','EONP/1.0 tasks and results','live'],['EVOLUTION','proposals, tests, rollback','live'],['GOVERNANCE','permissions, audit, human approval','live']];
  return '<h1>'+L('What is v0','ما هي النسخة v0')+'</h1><div class="card"><div class="sm">'+L('EON turns an AI into a persistent entity: its own identity, a genome that defines it, memory that grows, and rules set by a human. This first version runs entirely in your browser and a small free cloud function.','EON تحوّل الذكاء الاصطناعي إلى كيان مستمر: هوية خاصة، تكوين يعرّفه، ذاكرة تنمو، وقواعد يضعها إنسان. هذه النسخة الأولى تعمل في متصفحك ودالة سحابية مجانية صغيرة.')+'</div></div>'+
  '<div class="card"><h3>'+L('Nine layers','تسع طبقات')+'</h3>'+layers.map(function(l,i){return '<div class="tg"><div><b class="sm">0'+(i+1)+' '+T(l[0])+'</b><div class="mu sm">'+T(l[1])+'</div></div><span class="pill '+(l[2]==='live'?'s-ACTIVE':'s-PAUSED')+'">'+T(l[2])+'</span></div>'}).join('')+'</div>'+
  '<div class="card"><h3>'+L('Not yet','لم يُنفذ بعد')+'</h3><div class="sm mu">'+L('Selling in the marketplace (it is free templates only), ownership transfer, real tool use by entities (all external actions are locked), multi-user organizations. The charter separates proven tech from research goals; so does this page: nothing here claims consciousness or real autonomy.','البيع في السوق (القوالب مجانية فقط)، نقل الملكية، استخدام أدوات حقيقية (الإجراءات الخارجية مقفلة)، مؤسسات متعددة المستخدمين. لا شيء هنا يدّعي وعياً أو استقلالية حقيقية.')+'</div></div>'+
  '<div class="card"><h3>'+L('Your data','بياناتك')+'</h3><div class="sm mu">'+L('Entities, keys and memory live in this browser. Clearing site data deletes them. Messages you send to an entity go to the EON AI brain to get a reply.','الكيانات والمفاتيح والذاكرة في هذا المتصفح. مسح بيانات الموقع يحذفها. رسائلك للكيان تُرسل لعقل EON AI للحصول على رد.')+'</div></div>'+vPerm()
}

/* ---------- device access (notifications, durable storage, network) ---------- */
var PS={n:'default',st:'unknown'};
function isAnd(){try{return !!(window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform())}catch(e){return false}}
function LN(){return window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.LocalNotifications}
async function permRead(){
  try{if(isAnd()&&LN()){var r=await LN().checkPermissions();PS.n=r.display==='granted'?'granted':r.display==='denied'?'denied':'default'}
  else PS.n=window.Notification?Notification.permission:'unsupported'}catch(e){PS.n='unsupported'}
  try{PS.st=navigator.storage&&navigator.storage.persisted?(await navigator.storage.persisted()?'granted':'default'):'unsupported'}catch(e){PS.st='unsupported'}
  if(isAnd()||window.aethonDesktop&&window.aethonDesktop.info)PS.st='granted'; /* app storage is private and permanent */
}
async function permAsk(k){
  try{if(k==='n'){if(isAnd()&&LN())await LN().requestPermissions();else if(window.Notification)await Notification.requestPermission()}
  else if(k==='st'&&navigator.storage&&navigator.storage.persist)await navigator.storage.persist()}catch(e){}
  await permRead();if(location.hash==='#/about')render()
}
function permSettings(){
  if(window.eonAndroid&&window.eonAndroid.openSettings){window.eonAndroid.openSettings();return}
  if(window.aethonDesktop&&window.aethonDesktop.openSettings){window.aethonDesktop.openSettings();return}
  toast(L('Open your browser site settings for this page and allow Notifications.','افتح إعدادات الموقع في المتصفح واسمح بالإشعارات.'))
}
async function notify(title,body,force){
  await permRead();if(PS.n!=='granted')return false;
  if(!force&&!document.hidden&&document.hasFocus())return false;
  try{if(isAnd()&&LN())await LN().schedule({notifications:[{id:Math.floor(Math.random()*2e9),title:title,body:body}]});else new Notification(title,{body:body,icon:'icon-192.png'});return true}catch(e){return false}
}
function vPerm(){
  var n=PS.n,chip=function(on,t){return '<span class="pill" style="color:var(--'+(on?'ok':'mu')+')">'+t+'</span>'};
  var nb=n==='granted'?'<button class="btn g" id="pT">'+L('Send test','إرسال تجربة')+'</button>':n==='denied'?'<button class="btn g" id="pS">'+L('Open settings','فتح الإعدادات')+'</button><button class="btn g" id="pN">'+L('Retry','إعادة المحاولة')+'</button>':n==='unsupported'?'':'<button class="btn" id="pN">'+L('Allow','سماح')+'</button>';
  var stb=PS.st==='default'?'<button class="btn" id="pK">'+L('Keep my data','حفظ بياناتي')+'</button>':'';
  var net=navigator.onLine;
  var row=function(a,b,c,d){return '<div class="tg"><div><b class="sm">'+a+'</b><div class="mu sm">'+b+'</div></div><div class="row" style="gap:8px;align-items:center">'+c+d+'</div></div>'};
  return '<div class="card" id="dp"><h3>'+L('Device access','صلاحيات الجهاز')+'</h3>'+
   row(L('Notifications','الإشعارات'),L('Optional. Tells you when an entity proposal needs your approval while the app is in the background.','اختياري. ينبهك عندما يحتاج اقتراح كيان موافقتك وانت خارج التطبيق.'),chip(n==='granted',n==='granted'?L('ON','مفعّل'):n==='denied'?L('OFF (blocked)','مقفل (محظور)'):n==='unsupported'?L('not available','غير متاح'):L('OFF','مقفل')),nb)+
   row(L('Keep data on this device','حفظ البيانات على الجهاز'),L('Stops the system from clearing your entities and keys when space is low.','يمنع النظام من مسح كياناتك ومفاتيحك عند نقص المساحة.'),chip(PS.st==='granted',PS.st==='granted'?L('ON','مفعّل'):PS.st==='unsupported'?L('not available','غير متاح'):L('OFF','مقفل')),stb)+
   row(L('Network','الشبكة'),L('Needed only for the AI brain, sync and marketplace. Everything else works offline.','مطلوبة فقط للعقل والمزامنة والسوق. الباقي يعمل بدون إنترنت.'),chip(net,net?L('ON','مفعّل'):L('OFFLINE','غير متصل')),'')+
   row(L('Files','الملفات'),L('Backups use the system file picker. No permission is needed.','النسخ الاحتياطي يستخدم منتقي الملفات. لا يحتاج صلاحية.'),chip(true,L('no permission needed','لا يحتاج صلاحية')),'')+pxRows()+'</div>'
}
function bindPerm(){
  var g=function(i){return document.getElementById(i)};
  if(g('pN'))g('pN').onclick=function(){permAsk('n')};if(g('pK'))g('pK').onclick=function(){permAsk('st')};if(g('pS'))g('pS').onclick=permSettings;
  if(g('pT'))g('pT').onclick=async function(){var ok=await notify('EON',L('Notifications are working.','الإشعارات تعمل.'),true);toast(ok?L('Sent.','تم الإرسال.'):L('Could not send. Check settings.','تعذر الإرسال. راجع الإعدادات.'))};
  permRead().then(function(){var o=PS.n+'|'+PS.st;if(o!==bindPerm.o&&location.hash==='#/about'){bindPerm.o=o;render()}})
}
window.addEventListener('online',function(){if(location.hash==='#/about')render()});window.addEventListener('offline',function(){if(location.hash==='#/about')render()});

/* ---------- extra device permissions (web: camera, mic, location; app: the full Android/desktop list) ---------- */
var PX={};
var XD=[['camera',['Camera','الكاميرا'],['Not used yet. Listed so you control it.','غير مستخدمة حالياً. معروضة للتحكم بها.'],'web'],
 ['mic',['Microphone','الميكروفون'],['Not used yet. Listed so you control it.','غير مستخدم حالياً. معروض للتحكم به.'],'web'],
 ['geo',['Location','الموقع'],['Not used yet. Listed so you control it.','غير مستخدم حالياً. معروض للتحكم به.'],'web'],
 ['contacts',['Contacts','جهات الاتصال'],['Not used yet. Android only.','غير مستخدمة حالياً. أندرويد فقط.'],'and'],
 ['media',['Photos, media and files','الصور والوسائط والملفات'],['Not used yet. Android only.','غير مستخدمة حالياً. أندرويد فقط.'],'and'],
 ['allfiles',['All files access','الوصول لكل الملفات'],['Not used yet. Android only.','غير مستخدم حالياً. أندرويد فقط.'],'and'],
 ['notifaccess',['Notification access','الوصول للإشعارات'],['Not used yet. Android only.','غير مستخدم حالياً. أندرويد فقط.'],'and'],
 ['overlay',['Display over other apps','العرض فوق التطبيقات'],['Not used yet. Android only.','غير مستخدم حالياً. أندرويد فقط.'],'and'],
 ['battery',['Battery optimization off','تجاهل توفير البطارية'],['Not used yet. Android only.','غير مستخدم حالياً. أندرويد فقط.'],'and'],
 ['usage',['Usage access','الوصول لاستخدام التطبيقات'],['Not used yet. Android only.','غير مستخدم حالياً. أندرويد فقط.'],'and'],
 ['home',['Default home app','تطبيق الشاشة الرئيسية'],['Not used. Android only.','غير مستخدم. أندرويد فقط.'],'and']];
function isDesk(){return !!(window.aethonDesktop&&window.aethonDesktop.permStatus)}
async function pxRead(){
  var m={};
  try{
    if(window.eonAndroid&&window.eonAndroid.status){m=JSON.parse(window.eonAndroid.status())}
    else if(isDesk()){m=await window.aethonDesktop.permStatus()}
    else if(navigator.permissions){
      var q=[['camera','camera'],['mic','microphone'],['geo','geolocation']];
      for(var i=0;i<q.length;i++){try{var r=await navigator.permissions.query({name:q[i][1]});m[q[i][0]]=r.state==='prompt'?'default':r.state}catch(e){m[q[i][0]]='default'}}
    }
  }catch(e){}
  PX=m
}
async function pxAsk(id){
  try{
    if(window.eonAndroid&&window.eonAndroid.request){window.eonAndroid.request(id);await new Promise(function(r){setTimeout(r,1500)})}
    else if(isDesk()){await window.aethonDesktop.permRequest(id)}
    else if(id==='camera'||id==='mic'){var st=await navigator.mediaDevices.getUserMedia(id==='camera'?{video:true}:{audio:true});st.getTracks().forEach(function(t){t.stop()})}
    else if(id==='geo'){await new Promise(function(res){navigator.geolocation.getCurrentPosition(res,res,{timeout:8000})})}
  }catch(e){}
  await pxRead();if(location.hash==='#/about')render()
}
function pxOpen(id){
  if(window.eonAndroid&&window.eonAndroid.open){window.eonAndroid.open(id);return}
  if(isDesk()&&window.aethonDesktop.openSettings){window.aethonDesktop.openSettings(id);return}
  toast(L('Open your browser site settings for this page and change it there.','افتح إعدادات الموقع في المتصفح وغيّرها من هناك.'))
}
function pxRows(){
  var app=!!(window.eonAndroid||isDesk());
  return XD.filter(function(d){return d[3]==='web'||(d[3]==='and'&&!!window.eonAndroid)}).map(function(d){
    var st=PX[d[0]]||'default';
    var chip='<span class="pill" style="color:var(--'+(st==='granted'?'ok':'mu')+')">'+(st==='granted'?L('ON','مفعّل'):st==='denied'?L('OFF (blocked)','مقفل (محظور)'):L('OFF','مقفل'))+'</span>';
    var special=['allfiles','notifaccess','overlay','battery','usage','home'].indexOf(d[0])>=0;
    var b=st==='granted'?'<button class="btn g" data-px="open:'+d[0]+'">'+L('Settings','الإعدادات')+'</button>':
      (special?'<button class="btn" data-px="open:'+d[0]+'">'+L('Open settings','فتح الإعدادات')+'</button>':
      st==='denied'?'<button class="btn g" data-px="open:'+d[0]+'">'+L('Open settings','فتح الإعدادات')+'</button><button class="btn g" data-px="ask:'+d[0]+'">'+L('Retry','إعادة المحاولة')+'</button>':
      '<button class="btn" data-px="ask:'+d[0]+'">'+L('Allow','سماح')+'</button>');
    return '<div class="tg"><div><b class="sm">'+L(d[1][0],d[1][1])+'</b><div class="mu sm">'+L(d[2][0],d[2][1])+'</div></div><div class="row" style="gap:8px;align-items:center">'+chip+b+'</div></div>'}).join('')
}
function pxBind(){
  document.querySelectorAll('[data-px]').forEach(function(b){b.onclick=function(){var a=b.dataset.px.split(':');if(a[0]==='ask')pxAsk(a[1]);else pxOpen(a[1])}});
  pxRead().then(function(){var o=JSON.stringify(PX);if(o!==pxBind.o&&location.hash==='#/about'){pxBind.o=o;render()}})
}
document.addEventListener('visibilitychange',function(){if(!document.hidden&&location.hash==='#/about'){pxRead().then(function(){render()})}});
/* ---------- router ---------- */
function render(){
  applyTheme();var h=location.hash||'#/',app=$('#app'),inner,route=h,m;
  if(h.indexOf('#/e/')===0){var id=h.slice(4);inner=vEntity(id);route='#/entities'}
  else if(h==='#/entities')inner=vEntities();else if(h==='#/new')inner=vNew();else if(h==='#/net')inner=vNet();else if(h==='#/squads')inner=vSquads();else if(h==='#/dev')inner=vDev();else if(h==='#/market')inner=vMarket();else if(h==='#/about')inner=vAbout();else{inner=vHome();route='#/'}
  var sc=window.scrollY;app.innerHTML=shell(inner,route);
  $('#bT').onclick=function(){var c=localStorage.getItem(TK)||'system';localStorage.setItem(TK,theme()==='light'?'dark':'light');render()};
  $('#bL').onclick=openLangs;
  if($('#sgn'))$('#sgn').onclick=function(){window.AethonAuth&&window.AethonAuth.open()};if($('#sgo'))$('#sgo').onclick=function(){window.AethonAuth&&window.AethonAuth.signOut();toast(L('Signed out.','تم تسجيل الخروج.'));render()};if($('#syn'))$('#syn').onclick=function(){sync(true)};if(h==='#/new')bindNew();if(h==='#/net')bindNet();if(h==='#/squads')bindSquads();if(h==='#/dev')bindDev();if(h==='#/market')bindMarket();if(h==='#/about'){bindPerm();pxBind()}if($('#qdp'))$('#qdp').onclick=function(){setTimeout(function(){var d=$('#dp');if(d)d.scrollIntoView()},300)};if(h.indexOf('#/e/')===0)bindEntity(h.slice(4));
  window.scrollTo(0,h.indexOf('#/e/')===0?sc:sc)
}
document.addEventListener('click',function(ev){var a=ev.target.closest&&ev.target.closest('[data-go]');if(a){tab=a.getAttribute('data-go').split(':')[1]}});
setInterval(function(){var c=document.getElementById('clk');if(c)c.textContent=new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'})},1000);

load();window.addEventListener('hashchange',function(){window.scrollTo(0,0);render()});
matchMedia('(prefers-color-scheme: light)').addEventListener('change',render);
window.addEventListener('aethon-auth',function(){sync(true);render()});setTimeout(function(){if(tok())sync(true)},1200);

/* translate the shared sign-in popup text (its own file only knows EN/AR) */
(function(){var busy=0;function fix(){if(busy||lang==='en')return;busy=1;try{document.querySelectorAll('[class*="aeth"]').forEach(function(r){var w=document.createTreeWalker(r,NodeFilter.SHOW_TEXT),n;while(n=w.nextNode()){var v=n.textContent,k=v.trim();if(k){var t=T(k);if(t!==k)n.textContent=v.replace(k,t)}}r.querySelectorAll('[aria-label],[title]').forEach(function(e){['aria-label','title'].forEach(function(a){var v=e.getAttribute(a);if(v&&T(v)!==v)e.setAttribute(a,T(v))})})})}catch(e){}busy=0}
new MutationObserver(function(){fix()}).observe(document.documentElement,{childList:true,subtree:true,characterData:false});window.addEventListener('eon-lang',fix);document.addEventListener('DOMContentLoaded',fix)})();
loadLang(lang,function(){render();try{window.dispatchEvent(new Event('eon-lang'))}catch(e){}});
window.__EON={DB:function(){return DB},create:createEntity,sign:sign,verify:verify};
})();
