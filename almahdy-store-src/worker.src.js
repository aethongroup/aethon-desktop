/*CORE-START (shared by server and app)*/
const R4=x=>Math.round(x*10000)/10000;
const uid=()=>crypto.randomUUID().replace(/-/g,'').slice(0,8);
const cairoDay=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Africa/Cairo'});
const cairoTime=()=>new Date().toLocaleTimeString('en-GB',{timeZone:'Africa/Cairo',hour:'2-digit',minute:'2-digit'});
const gid=(o,p)=>/^[a-z0-9]{6,24}$/i.test(String(o.id||''))?String(o.id):p+uid();
const loadsOf=(S,wid)=>{const o=[];for(const s of S.sales||[])for(const l of s.lines)if(l.wk&&l.wk==wid)o.push({sid:s.id,d:s.d,tm:s.tm||'',n:l.n,q:l.q,r:l.r||0,st:l.st||0});return o};
const lEarn=(S,wid)=>loadsOf(S,wid).reduce((a,x)=>a+x.q*x.r,0);
const nnum=x=>{x=+x;return isFinite(x)?x:0};
const dN=(n,u)=>{n=String(n||'');const hasS=/شكارة|شيكارة/.test(n),hasT=/\(طن\)/.test(n);const un=u||(hasS?'شكارة':hasT?'طن':'');if(!/أسمنت/.test(n)&&!hasS&&!hasT)return n;const base=n.replace(/أسمنت\s*/g,'').replace(/\((طن|شكارة|شيكارة)\)/g,'').replace(/\s+/g,' ').trim();return (un=='شكارة'?'ش ':un=='طن'?'طن ':'')+base};
const DATA_OPS=['addWorker','delWorker','log','delLog','exp','addCust','delCust','custClose','custOpen','custPay','sale','delSale','setPrice','addItem','stock','custDebt','hold','delHold','dayHead'];
const adj=(S,it,dq)=>{if(it.lk){const b=S.items.find(x=>x.id==it.lk);if(b){b.stock=R4(b.stock+dq/it.k);return}}it.stock=R4(it.stock+dq)};
const setQ=(S,it,q)=>{if(it.lk){const b=S.items.find(x=>x.id==it.lk);if(b){b.stock=R4(q/it.k);return}}it.stock=q};
const curStock=(S,it)=>{if(it.lk){const b=S.items.find(x=>x.id==it.lk);return Math.round((b?b.stock:0)*it.k*100)/100}return it.stock};
const viewS=S=>({...S,items:S.items.map(i=>{if(i.lk)return {...i,stock:curStock(S,i)};const bag=S.items.find(x=>x.lk==i.id);return bag?{...i,kb:bag.k}:i})});
function applyData(S,who,o){
 const A=t=>{S.act.unshift({t:o.at||(cairoDay()+' '+cairoTime()),by:who,x:t});S.act=S.act.slice(0,150)};
 const wn=id=>(S.workers.find(w=>w.id==id)||{}).n,cn=id=>(S.custs.find(c=>c.id==id)||{}).n;
 switch(o.type){
 case 'addWorker':{const n=String(o.n||'').trim();if(!n)throw 'n';const wid=gid(o,'w');if(S.workers.some(w=>w.id==wid))return;const w={id:wid,n,r:o.r||'عامل',day:nnum(o.day)};S.workers.push(w);S.users.push({id:'u'+wid.slice(1),name:n,role:'worker',wid:w.id,enr:Date.now()+48*3600*1000});A('أضاف عامل: '+n);break}
 case 'delWorker':{const n=wn(o.id);S.workers=S.workers.filter(w=>w.id!=o.id);S.users=S.users.filter(u=>u.wid!=o.id);S.log=S.log.filter(l=>l.w!=o.id);S.sales.forEach(s=>s.lines.forEach(l=>{if(l.wk==o.id){delete l.wk;delete l.r}}));if(n)A('حذف العامل: '+n);break}
 case 'log':{const a=nnum(o.a);if(!(a>0)||!['earn','adv','pay'].includes(o.t2||o.t))throw 'a';if(!S.workers.some(w=>w.id==o.w))throw 'noworker';S.log.push({id:gid(o,'l'),w:o.w,t:o.t2||o.t,a,d:o.d||cairoDay(),note:String(o.note||'').slice(0,100),by:who});A(({earn:'يومية/شغل',adv:'سلفة',pay:'دفع'})[o.t2||o.t]+' '+a+' لـ '+wn(o.w));break}
 case 'exp':{const a=nnum(o.a);if(!(a>0))throw 'a';const C=['جاز العزّائة','تغييرات العزّائة','بنزين التريسكل','تغييرات التريسكل','أخرى'];const cat=C.includes(o.cat)?o.cat:'أخرى';S.log.push({id:gid(o,'l'),t:'exp',cat,a,d:o.d||cairoDay(),note:String(o.note||'').slice(0,100),by:who});A('مصروف ('+cat+'): '+a);break}
 case 'delLog':{const l=S.log.find(x=>x.id==o.id);S.log=S.log.filter(x=>x.id!=o.id);if(l)A('حذف حركة '+l.a+' ('+(wn(l.w)||cn(l.c)||l.cat||'')+')');break}
 case 'addCust':{const n=String(o.n||'').trim();if(!n)throw 'n';const cid=gid(o,'c');if(S.custs.some(c=>c.id==cid))return;S.custs.push({id:cid,n,ph:String(o.ph||'')});A('أضاف عميل: '+n);break}
 case 'custClose':{const cu=S.custs.find(x=>x.id==o.id);if(cu){cu.cl=1;A('قفل حساب: '+cu.n)}break}
 case 'custDebt':{const a=nnum(o.a);if(!(a>0))throw 'a';if(!S.custs.some(x=>x.id==o.c))throw 'nocust';S.log.push({id:gid(o,'l'),c:o.c,t:'cdebt',a:-a,d:o.d||cairoDay(),note:String(o.note||'رصيد سابق').slice(0,100),by:who});A('سجّل متأخرات '+a+' على '+cn(o.c));break}
 case 'hold':{const it=S.items.find(i=>i.id==o.item);const q=nnum(o.q);if(!it||!(q>0))throw 'line';if(o.c&&!S.custs.some(x=>x.id==o.c))throw 'nocust';S.holds=S.holds||[];S.holds.push({id:gid(o,'h'),d:o.d||cairoDay(),c:o.c||'',item:it.id,n:dN(it.n,it.u),u:it.u,q,p:nnum(o.p),by:who});A('حجز '+q+' '+it.n+(o.c?' ('+cn(o.c)+')':''));break}
 case 'delHold':{S.holds=(S.holds||[]).filter(x=>x.id!=o.id);break}
 case 'custOpen':{const cu=S.custs.find(x=>x.id==o.id);if(cu){cu.cl=0;A('فتح حساب: '+cu.n)}break}
 case 'delCust':{const n=cn(o.id);S.custs=S.custs.filter(c=>c.id!=o.id);S.log=S.log.filter(l=>l.c!=o.id);S.sales.forEach(s=>{if(s.c==o.id)s.c=''});if(n)A('حذف العميل: '+n);break}
 case 'custPay':{const a=nnum(o.a);if(!(a>0))throw 'a';if(!S.custs.some(c=>c.id==o.c))throw 'nocust';/* الدفعة اللي الواحد بيبعتها مرتين على خط بطيء مش دفعتين: نفس الـid اللي العميل بعته يعني نفس الدفعة. لو قبلناها تاني الرصيد بيتحرك مرتين والغلط مش باين لحد ما العميل يشتكي، فبنرفضها والكارت بيقولها. */if(o.id&&(S.log||[]).some(function(l){return l.cid==String(o.id)}))throw 'dup';S.log.push({id:gid(o,'l'),cid:o.id?String(o.id):'',c:o.c,t:'cpay',a,d:o.d||cairoDay(),note:String(o.note||'').slice(0,100),by:who});A('استلم '+a+' من '+cn(o.c));break}
 case 'sale':{if(o.c&&!S.custs.some(c=>c.id==o.c))throw 'nocust';{const cu=S.custs.find(x=>x.id==o.c);if(cu&&cu.cl===1)delete cu.cl}const lines=[];for(const l of o.lines||[]){const it=S.items.find(i=>i.id==l.item);const q=nnum(l.q);if(!it||!(q>0))throw 'line';const pr=l.p===''||l.p==null?it.p:nnum(l.p);if(!(pr>0)&&!l.free)throw 'price';const ln={item:it.id,n:dN(it.n,it.u),u:it.u,q,p:pr};ln.a=lineAmt(q,pr,it.u,(+S.minch>0?+S.minch:MINCH));if(l.wk){const wkr=S.workers.find(w=>w.id==l.wk);if(wkr){ln.wk=wkr.id;ln.r=it.u=='حمولة'?nnum(wkr.rate):0}}lines.push(ln);if(!o.ns)adj(S,it,-q)}
  if(!lines.length)throw 'empty';const total=lines.reduce((a,l)=>a+(l.a!=null?+l.a:R2(l.q*l.p)),0);let paid=o.paid===''||o.paid==null?total:nnum(o.paid);if(paid>total)paid=total;if(!o.c&&paid<total)throw 'cust';
  let no=0;if(typeof IS_SRV!='undefined'){S.seq=Math.max(S.seq||0,...S.sales.map(x=>x.no||0))+1;no=S.seq}S.sales.push({id:gid(o,'s'),no,d:o.d||cairoDay(),tm:o.tm||cairoTime(),c:o.c||'',lines,total,paid,by:who,...(o.ns?{ns:1}:{})});A('بيع '+lines.map(l=>l.n+'×'+l.q).join('، ')+' = '+total+(o.c?' ('+cn(o.c)+')':''));break}
 case 'delSale':{const s=S.sales.find(x=>x.id==o.id);if(s){s.lines.forEach(l=>{const it=S.items.find(i=>i.id==l.item);if(it&&!s.ns)adj(S,it,l.q)});S.sales=S.sales.filter(x=>x.id!=o.id);A('ألغى فاتورة '+s.total)}break}
 case 'setMinch':{const v=nnum(o.v);if(!(v>0))throw 'a';S.minch=Math.min(100000,v);A('الحد الأدنى للحساب بقى '+S.minch);break}
 case 'setPrice':{const it=S.items.find(i=>i.id==o.id);if(!it)throw 'noitem';const p=nnum(o.p);if(o.exp!==undefined&&!o.force&&Math.abs(it.p-nnum(o.exp))>1e-9)throw {e:'conflict',cur:it.p};it.p=p;A('غيّر سعر '+it.n+' إلى '+it.p);break}
 case 'addItem':{const n=String(o.n||'').trim();if(!n)throw 'n';const iid=gid(o,'i');if(S.items.some(i=>i.id==iid))return;S.items.push({id:iid,n,p:nnum(o.p),u:o.u||'وحدة',stock:nnum(o.stock)});A('أضاف صنف: '+n);break}
 case 'stock':{const it=S.items.find(i=>i.id==o.id);if(!it)throw 'noitem';const q=nnum(o.q);if(o.mode=='set'){const cur=curStock(S,it);if(o.exp!==undefined&&!o.force&&Math.abs(cur-nnum(o.exp))>0.011)throw {e:'conflict',cur};setQ(S,it,q);A('جرد '+it.n+': '+q)}else{adj(S,it,q);it.inn=R4((it.inn||0)+q);S.log.push({id:gid(o,'l'),t:'in',i:it.id,q,d:o.d||cairoDay(),by:who});A('وارد '+q+' '+it.n)}break}
 case 'dayHead':{const d=String(o.d||cairoDay()).slice(0,10);const q1=x=>{if(x===''||x==null)return null;const v=+x;return isFinite(v)&&v>=0?v:null};const sd=q1(o.sold),nt=q1(o.net);if(sd==null&&nt==null)throw 'a';S.dayhead=S.dayhead||{};S.dayhead[d]={sold:sd,net:nt,by:who,at:(o.at||(cairoDay()+' '+cairoTime()))};A('خالص ومتباع '+d+' زي الورقة: متباع '+(sd==null?'—':sd)+' · خالص '+(nt==null?'—':nt));break}
 default:throw 'op'}}
/*CORE-END*/

const MODELS=['@cf/meta/llama-3.2-11b-vision-instruct'];
/* كل نداء برة بيقف على ميعاد: مفيش طلب يفضل معلّق للأبد، والرد بيرجع دايمًا */
const GTO=14000,GBUD=18000,CTO=10000;
const TO=ms=>new Promise((_,rej)=>setTimeout(()=>rej(new Error('timeout '+ms)),ms));
const FIXM='@cf/meta/llama-3.1-8b-instruct';

const J=(o,s=200,h)=>new Response(JSON.stringify(o),{status:s,headers:Object.assign({'content-type':'application/json','cache-control':'no-store'},h||{})});
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Africa/Cairo'});
const now=()=>new Date().toLocaleTimeString('en-GB',{timeZone:'Africa/Cairo',hour:'2-digit',minute:'2-digit'});
const nxMo=m=>{let[y,x]=m.split('-').map(Number);x++;if(x>12){x=1;y++}return y+'-'+String(x).padStart(2,'0')};
const PERM_OP={addWorker:'work',delWorker:'work',log:'work',delLog:'work',addCust:'cust',delCust:'cust',custClose:'cust',custOpen:'cust',custPay:'cust',custDebt:'cust',hold:'sell',delHold:'sell',sale:'sell',delSale:'sell',setPrice:'stock',addItem:'stock',stock:'stock',dayHead:'daily'};
const PK=['tot','sell','stock','cust','work','daily','act','users','settings','photo'];
const can=(u,k)=>u.role=='admin'&&!!(u.perm&&u.perm[k]);
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
const hash=async(p,s)=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s+':'+p)));
const ITEMS=[['أسمنت أسود (طن)',4200,'طن'],['أسمنت أسود (شكارة)',220,'شكارة'],['أسمنت أبيض (طن)',6500,'طن'],['أسمنت أبيض (شكارة)',250,'شكارة'],['جبس (طن)',3600,'طن'],['جبس (شكارة)',100,'شكارة'],['طوب مخصوص',4200,'ألف'],['طوب صغير (20)',2500,'ألف'],['طوب (25)',3800,'ألف'],['طوب أحمر عادي',2200,'ألف'],['طوب فاروق',2400,'ألف'],['زلط - حمولة عزائة',1200,'حمولة'],['زلط - حمولة جرار',2400,'حمولة'],['رمل مصر - حمولة عزائة',700,'حمولة'],['رمل جبل - حمولة عزائة',500,'حمولة'],['رمل مصر - حمولة جرار',1400,'حمولة'],['رمل جبل - حمولة جرار',1100,'حمولة']].map((x,i)=>({id:'i'+i,n:x[0],p:x[1],u:x[2],stock:0})).map(i=>({i1:['i0',20],i3:['i2',33],i5:['i4',33]}[i.id]?{...i,lk:{i1:'i0',i3:'i2',i5:'i4'}[i.id],k:{i1:20,i3:33,i5:33}[i.id]}:i));
const CMATS=[{k:'sack',n:'شكاير',u:'شكارة',item:'',per:1,presets:[]},{k:'sand',n:'رملة',u:'م³',item:'',per:4,presets:[{n:'عزائة',v:2},{n:'جرار',v:4}]},{k:'gravel',n:'زلط',u:'م³',item:'',per:4,presets:[{n:'عزائة',v:2},{n:'جرار',v:4}]},{k:'brick',n:'طوب',u:'طوبة',item:'',per:1,presets:[{n:'طوبة',v:1},{n:'طوبتين',v:2}]}];
const init=()=>({v:1,theme:7,
 users:[{id:'u7',name:'المدير',role:'admin',su:true,photo:true},{id:'u4',name:'عامل ١',role:'worker',wid:'w1'},{id:'u5',name:'عامل ٢',role:'worker',wid:'w2'}],
 workers:[{id:'w1',n:'عامل ١',r:'عزّائة',day:0},{id:'w2',n:'عامل ٢',r:'تريسكل',day:0}],
 items:ITEMS,custs:[],sales:[],log:[],act:[],imported:false});
const mixQ=t=>{t=String(t||'').replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));const W={'واحد':1,'واحدة':1,'اتنين':2,'اثنين':2,'تلاتة':3,'ثلاثة':3,'اربعة':4,'أربعة':4,'خمسة':5,'ستة':6,'سبعة':7,'تمانية':8,'ثمانية':8,'تسعة':9,'عشرة':10};t=t.replace(/(واحد|واحدة|اتنين|اثنين|تلاتة|ثلاثة|اربعة|أربعة|خمسة|ستة|سبعة|تمانية|ثمانية|تسعة|عشرة)(?=\s*(?:جرار|جرارات|عزائة|عزايز))/g,m=>W[m]);
 t=t.replace(/(\d+(?:\.\d+)?)\s*(جرار(?:ات)?)\s*(?:و\s*)?(?:(\d+(?:\.\d+)?)\s*)?(عزائتين|عزايتين|عزائ[ةه]|عزاي[ةه]|عزايز|عزاءة)/g,(m,n,j,k,e)=>{const c=/تين$/.test(e)?2:(k?+k:1);return (+n+c*0.5)+' '+j});
 t=t.replace(/(^|\s)(جرار)\s*(?:و\s*)?(عزائتين|عزايتين|عزائ[ةه]|عزاي[ةه])/g,(m,a,j,e)=>a+(1+(/تين$/.test(e)?2:1)*0.5)+' '+j);
 t=t.replace(/(\d+(?:\.\d+)?)\s*و\s*(?:نص|نصف)(?=\s|$)/g,(m,n)=>(+n+0.5));return t};
const R2=x=>Math.round((+x||0)*100)/100;
const MINCH=100;
/* الحد الأدنى للحساب: رقم بيغيّره هو من الشاشة، والافتراضي 100. بيخص السطر اللي وحدته متر أو حمولة
   (المتر والعزائة)، مش الطوب (بالألف) ولا الشكاير ولا الطن. */
const minUnit=u=>u=='حمولة'||u=='م³'||u=='م3';
const lineAmt=(q,p,u,minch)=>Math.max(R2((+q||0)*(+p||0)),minUnit(u)?(+minch||MINCH):0);
const pub=(S,u)=>{const base={v:S.v,theme:S.theme,minch:(+S.minch>0?+S.minch:MINCH),me:{id:u.id,name:u.name,role:u.role,photo:can(u,'photo'),perm:u.perm||{},su:!!u.su,owner:!!u.owner,start:u.start||'',th:u.th||0,md:u.md||'',gr:u.gr||0,sea:(u.sea===undefined?'auto':u.sea),lk:(u.lk||{})}};
 if(u.role=='worker'){const w=S.workers.find(x=>x.id==u.wid);return {...base,worker:w,log:S.log.filter(l=>l.w==u.wid),loads:loadsOf(S,u.wid),notes:(S.notes||[]).filter(n=>n.w==u.wid),setts:(S.setts||[]).filter(x=>x.w==u.wid),custs:S.custs.map(c=>({id:c.id,n:c.n}))}}
 const p=k=>can(u,k),su=!!u.su;const seeSales=p('tot')||p('daily')||p('cust'),seeCust=p('cust')||p('sell')||p('daily')||p('tot'),seeW=p('work')||p('sell')||p('tot')||p('daily');
 return {...base,...((u.su||u.owner)?{wel:{to:u.name,from:'عبده'}}:{}),holds:(p('sell')||su)?(S.holds||[]):[],users:(su||p('users'))?S.users.map(x=>({id:x.id,name:x.name,role:x.role,wid:x.wid,hasPin:!!x.hash,ph:x.ph||'',su:!!x.su,start:x.start||'',perm:su?(x.perm||{}):undefined})):[],
  workers:seeW?S.workers:[],setts:(p('work')||su)?(S.setts||[]):[],items:(p('sell')||p('stock'))?S.items:[],custs:seeCust?S.custs:[],sales:seeSales?S.sales:[],
  log:S.log.filter(l=>l.w?(p('work')||p('tot')):(p('cust')||p('tot')||p('daily'))),act:p('act')?S.act:[],notes:p('work')?(S.notes||[]):[],imported:S.imported,
  cams:(p('stock')||su)?(S.cams||[]):[],mats:(p('stock')||su)?(S.mats||[]):[],cnt:(p('stock')||su)?(S.cnt||[]).slice(-300):[],camauto:!!S.camauto,camkey:su?(S.camkey||''):undefined}};
const IS_SRV=1;
const CONFLICT={conflict:1};const WIPED={wiped:1};
const GD="(SELECT v FROM meta WHERE k='ver')=?";
let TBL=0;
const CH=200;
const splitS=S=>{const o={},core={};for(const k in S){if(k!='sales'&&k!='log')core[k]=S[k]}o['core']=JSON.stringify(core);for(const f of ['sales','log']){const a=S[f]||[];const n=Math.max(1,Math.ceil(a.length/CH));for(let i=0;i<n;i++)o[f+':'+String(i).padStart(5,'0')]=JSON.stringify(a.slice(i*CH,(i+1)*CH))}return o};
const joinS=rows=>{const S=JSON.parse(rows.core);S.sales=[];S.log=[];for(const k of Object.keys(rows).sort()){if(k.startsWith('sales:'))S.sales.push(...JSON.parse(rows[k]));else if(k.startsWith('log:'))S.log.push(...JSON.parse(rows[k]))}return S};
async function dbLoad(env,CT){const D=env.LEDGER;
 if(!TBL){await D.batch([D.prepare('CREATE TABLE IF NOT EXISTS doc(k TEXT PRIMARY KEY,j TEXT NOT NULL)'),D.prepare('CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY,v INTEGER NOT NULL)')]);TBL=1}
 const r=await D.batch([D.prepare("SELECT k,v FROM meta"),D.prepare("SELECT k,j FROM doc WHERE k!='bak0'")]);
 if(r[0].results.some(x=>x.k=='wiped'))throw WIPED;
 const m=r[0].results.find(x=>x.k=='ver');
 if(!m){const old=await env.DB.get('state');CT.lv=0;CT.docs={};CT.bak=old;const S0=old?JSON.parse(old):init();await save(env,S0,CT);return dbLoad(env,CT)}
 const rows={};for(const x of r[1].results)rows[x.k]=x.j;
 CT.lv=m.v;CT.docs=rows;return joinS(rows)}
async function save(env,S,CT){const D=env.LEDGER;const nd=splitS(S);const lv=CT.lv;
 const st=[D.prepare("INSERT OR IGNORE INTO meta(k,v) VALUES('ver',0)")];
 if(CT.bak){st.push(D.prepare("INSERT OR IGNORE INTO doc(k,j) SELECT 'bak0',? WHERE "+GD).bind(CT.bak,lv))}
 let n=0;for(const k in nd){if(CT.docs[k]!==nd[k]){n++;st.push(D.prepare("INSERT INTO doc(k,j) SELECT ?,? WHERE "+GD+" ON CONFLICT(k) DO UPDATE SET j=excluded.j").bind(k,nd[k],lv))}}
 for(const k in CT.docs){if(!(k in nd)){n++;st.push(D.prepare("DELETE FROM doc WHERE k=? AND "+GD).bind(k,lv))}}
 if(!n&&!CT.bak)return;
 st.push(D.prepare("UPDATE meta SET v=v+1 WHERE k='ver' AND v=?").bind(lv));
 const res=await D.batch(st);
 if(res[res.length-1].meta.changes!==1)throw CONFLICT;
 CT.lv=lv+1;CT.docs=nd;CT.bak=null;
 try{await env.DB.put('snap',JSON.stringify({v:lv+1,t:Date.now(),s:S}))}catch(_){/* a cache that fails to write must never fail the write */}}
const load=async(env,CT,ro)=>{
 /* THE SNAPSHOT. Main's three properties, 2026-12-22: it matches the current version or it falls back loudly; it is
    written on every save and proved against a full load; it is discarded on any disagreement.
    Read from a GET only. A write never runs on a snapshot - it assembles from the rows - so a stale snapshot can put a
    wrong number on a screen for one refresh, but it can never be saved back. At 13,768 bytes today this is a growth
    guard, not a speed fix: the log and sales rows are what multiply, and this collapses them to one read.
    CT.snap records the hit so the response can say so; CT.snapBad records a disagreement that was thrown away. */
 if(ro){
  try{const raw=await env.DB.get('snap');
   if(raw){const o=JSON.parse(raw);
    const m=await env.LEDGER.prepare("SELECT k,v FROM meta WHERE k IN ('ver','wiped')").all();
    const rows=(m&&m.results)||[];
    if(rows.some(x=>x.k=='wiped'))throw WIPED;
    const mv=rows.find(x=>x.k=='ver');
    /* THE SNAPSHOT IS AN OBJECT. save() stores {v,t,s:S} with S the state object, so o.s is already parsed; parsing it
       again threw on every read and the catch below deleted the snapshot, which is why x-snap was 0 on every read
       since it shipped. Proved by run 52163102748 step 14 on 2026-12-27 - assertion 1 saw x-snap=1 on the write,
       assertion 2 saw x-snap=0 on the read - and by reading the code the check tests. */
    if(mv&&o&&o.s&&o.v===mv.v){CT.snap=1;return o.s}
    CT.snapBad=1;await env.DB.delete('snap')}
  }catch(e){if(e===WIPED)throw e;CT.snapErr=1;try{await env.DB.delete('snap')}catch(_){}}}
 const S=(await dbLoad(env,CT))||init();
 /* NO WRITES ON A READ. The migrations below each end in save(), so a GET could carry three writes before it answered -
    and on the first request after a deploy that is exactly when it happens. A read now skips them; the next write (a
    login, an op) runs them, and until then the document is served as it stands. */
 if(ro)return S;
 if(!S.mig7b){const all={};PK.forEach(k=>all[k]=true);S.users.forEach(u=>{if(u.role!='admin')return;u.perm=u.perm||all;if(u.su&&!u.owner)u.owner=true});if(!S.users.some(u=>u.su)){const o=S.users.find(u=>u.role=='admin');if(o)o.su=true}S.mig7b=1;S.v=(S.v||1)+1;await save(env,S,CT)}
 if(!S.mig23){if(!S.camkey)S.camkey=(uid()+uid()+uid()).slice(0,24);if(!Array.isArray(S.cams))S.cams=[];if(!Array.isArray(S.cnt))S.cnt=[];if(!Array.isArray(S.mats)||!S.mats.length)S.mats=CMATS.map(x=>JSON.parse(JSON.stringify(x)));if(S.camauto===undefined)S.camauto=false;S.mig23=1;S.v=(S.v||1)+1;await save(env,S,CT)}
 {let sc=0;const cm=today().slice(0,7);for(const w of S.workers){if(!w.sal||!w.salM)continue;let m=w.salM,n=0;while(m<=cm&&n<240){if(!S.log.some(l=>l.sal===1&&l.w==w.id&&(l.d||'').slice(0,7)==m)){S.log.push({id:'l'+uid(),w:w.id,t:'earn',a:w.sal,d:m+'-01',note:'مرتب شهر '+m,by:'تلقائي',sal:1});sc++}m=nxMo(m);n++}}
  if(sc){S.act.unshift({t:today()+' '+now(),by:'تلقائي',x:'اتسجل '+sc+' مرتب شهري'});S.act=S.act.slice(0,150);S.v=(S.v||1)+1;await save(env,S,CT)}}
 return S};
export default{async fetch(req,env){
 if(new URL(req.url).pathname.startsWith('/api/')&&!env.LEDGER)return J({error:'no-db'},500);
 for(let i=0;i<30;i++){try{return await handle(req.clone(),env)}catch(e){if(e===WIPED)return J({error:'wiped'},410);if(e===CONFLICT){await new Promise(r=>setTimeout(r,5+Math.random()*(10+15*Math.min(i,10))));continue}throw e}}
 return J({error:'busy'},503)}};
async function handle(req,env){
 const CT={};const url=new URL(req.url),p=url.pathname;
 if(!p.startsWith('/api/')){const r=await env.ASSETS.fetch(req);const ext=(p.split('.').pop()||'').toLowerCase();const T={css:'text/css; charset=utf-8',woff2:'font/woff2',html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',png:'image/png',json:'application/json; charset=utf-8',webmanifest:'application/manifest+json'};const ty=(p.endsWith('/')||!p.includes('.'))?'text/html; charset=utf-8':T[ext];if(!ty||r.status!=200)return r;const h=new Headers(r.headers);h.set('content-type',ty);if(ext=='js'||ext=='json')h.set('cache-control','no-store');return new Response(r.body,{status:r.status,headers:h})}
 if(!env.DB)return J({error:'no-db'},500);
 /* فحص الحياة: مسار عام بيرد ok وبس، قبل أي قراية للحالة - مفيش KV ولا داتابيز، فما ينفعش
    يتعرف منه على أي حاجة. من غيره /api/health بياخد 401 من بوابة الجلسة، والمونيتور ما يفرّقش
    بين "واقع" و"مش مسموح". */
 if(p=='/api/health')return J({ok:1});
 if(p=='/api/fresh'&&req.method=='POST'){
  const b=await req.json().catch(()=>({}));const D=env.LEDGER;
  const chk=await D.batch([D.prepare("SELECT k FROM meta WHERE k='wiped'"),D.prepare('SELECT COUNT(*) AS c FROM doc')]);
  if(!chk[0].results.length||!(chk[1].results[0].c===0))return J({error:'no'},409);
  const nm=String(b.name||'').trim().slice(0,40),pin=String(b.pin||'');
  if(nm.length<2)return J({error:'name'},400);
  if(pin.length<4)return J({error:'short'},400);
  const S2=init();for(let i=1;i<=40;i++)S2['mig'+i]=1;S2.seq=0;S2.v=1;S2.sales=[];S2.log=[];S2.act=[];S2.custs=[];
  S2.camkey=(uid()+uid()+uid()).slice(0,24);S2.cams=[];S2.cnt=[];S2.camauto=false;S2.mats=CMATS.map(x=>JSON.parse(JSON.stringify(x)));
  const salt=uid()+uid();const ALLP={};PK.forEach(k=>ALLP[k]=true);
  S2.users=[{id:'u1',name:nm,role:'admin',su:true,owner:true,perm:ALLP,salt:salt,fails:0,hash:await hash(pin,salt)}];
  await D.prepare('DELETE FROM meta').run();
  await save(env,S2,{lv:0,docs:{},bak:null});
  const tk=uid()+uid()+uid();await env.DB.put('s:'+tk,'u1',{expirationTtl:60*60*24*120});return J({ok:1,token:tk})}
 /* AN ANONYMOUS REQUEST MUST NOT READ THE LEDGER. Until 2026-12-22 every /api/* call loaded the whole document before it
    looked at the token, so a 401 cost a full read. The token is a KV key: if it is not there, the answer is 401 and the
    document is never touched. */
 if(p=='/api/state'){const tk0=(req.headers.get('authorization')||'').replace(/^Bearer\s+/i,'');if(!tk0||!(await env.DB.get('s:'+tk0)))return J({error:'auth'},401)}
 let S=await load(env,CT,req.method==='GET');
 /* نافذة التسجيل: الحساب اللي لسه ماعملش رمز يقدر يعمله بس لو التسجيل مفتوح له ولسه ماخلصش.
    أول تشغيل بعد التحديث بيفتحها 48 ساعة للحسابات اللي ملهاش رمز، وبعد كده بتتقفل لوحدها. */
 if(!S.enrSeed){const _now=Date.now(),_un=_now+48*3600*1000;S.enrUntil=_un;for(const u of S.users){if(!u.hash&&!u.enr)u.enr=_un}S.enrSeed=1;S.v++;await save(env,S,CT)}
 /* تمديد نافذة التسجيل بسبب انقطاع الخدمة: الخميس ١٠ ديسمبر ٢٢:٠٠ بتوقيت القاهرة */
 if(!S.enrExt1){const _x=Date.parse('2026-12-10T20:00:00Z');if((S.enrUntil||0)<_x)S.enrUntil=_x;for(const u of S.users){if(!u.hash&&(u.enr||0)<_x)u.enr=_x}S.enrExt1=1;S.v++;await save(env,S,CT)}
 if(p=='/api/enr')return J({until:S.enrUntil||0});
 if(p=='/api/count'&&req.method=='POST'){
  const b=await req.json().catch(()=>({}));
  const key=String(req.headers.get('x-cam-key')||b.key||'');
  if(!S.camkey||key.length<16||key!==S.camkey)return J({error:'auth'},401);
  const cam=String(b.cam||'').trim().toLowerCase().slice(0,32);
  const c=(S.cams||[]).find(x=>x.id==cam);
  if(!c)return J({error:'cam'},400);
  const mat=(S.mats||[]).find(m=>m.k==String(b.mat||''));
  if(!mat)return J({error:'mat'},400);
  const dir=b.dir=='in'?'in':'out';
  const q=Math.round((+b.qty||0)*10000)/10000;
  if(!(q>0)||q>1000000)return J({error:'qty'},400);
  const eid=String(b.eid||'').slice(0,64);
  if(eid&&(S.cnt||[]).some(x=>x.eid==eid))return J({ok:1,dup:1});
  let d=today(),tm=now();
  if(b.ts){const dt=new Date(String(b.ts));if(!isNaN(dt)){d=dt.toLocaleDateString('en-CA',{timeZone:'Africa/Cairo'});tm=dt.toLocaleTimeString('en-GB',{timeZone:'Africa/Cairo',hour:'2-digit',minute:'2-digit'})}}
  const qf=Array.isArray(b.flags)?b.flags.map(x=>String(x).slice(0,40)).slice(0,4):[];
  const ev={id:'e'+uid(),eid,ts:b.ts?String(b.ts).slice(0,32):new Date().toISOString(),d,tm,cam,cn:String(c.n||cam),dir,mat:mat.k,mn:mat.n,u:mat.u,q,item:mat.item||'',st:'sug',qf,dec:null,fix:null};
  S.cnt.push(ev);if(S.cnt.length>2000)S.cnt=S.cnt.slice(-2000);
  S.act.unshift({t:d+' '+tm,by:'كاميرا '+(c.n||cam),x:'عدّ '+q+' '+(mat.u||'')+' '+mat.n+(dir=='out'?' (خارج)':' (داخل)')+' — مستني مراجعة'});
  S.act=S.act.slice(0,150);S.v++;await save(env,S,CT);
  return J({ok:1,id:ev.id})}
 if(p=='/api/login'){const b=await req.json().catch(()=>({}));
  /* الدخول بالاسم والرمز: مفيش قايمة أسماء علنية، والرد واحد سواء الاسم مش موجود أو الرمز غلط */
  const _nm=s=>String(s||'').trim().replace(/\s+/g,' ').toLowerCase();
  let u=b.id?S.users.find(x=>x.id==b.id):null;
  if(!u&&b.name){const q=_nm(b.name);const hit=S.users.filter(x=>_nm(x.name)==q);if(hit.length==1)u=hit[0]}
  if(!u)return J({error:'wrong'},400);
  if(u.lock&&u.lock>Date.now())return J({error:'locked'},429);
  const pin=String(b.pin||'');if(pin.length<4)return J({error:'short'},400);
  if(!u.hash){if(!(u.enr&&Date.now()<u.enr))return J({error:'wrong'},400);/* مقفول: نفس رد الرمز الغلط بالظبط */u.salt=uid()+uid();u.hash=await hash(pin,u.salt);u.fails=0;delete u.lock;delete u.enr;S.v++;await save(env,S,CT)}
  else{const hh=await hash(pin,u.salt);if(hh!==u.hash){u.fails=(u.fails||0)+1;if(u.fails>=5){u.lock=Date.now()+10*60*1000;u.fails=0}S.v++;await save(env,S,CT);return J({error:'wrong'},400)}u.fails=0;delete u.lock;S.v++;await save(env,S,CT)}
  const tk=uid()+uid()+uid();await env.DB.put('s:'+tk,u.id,{expirationTtl:60*60*24*120});
  return J({token:tk,id:u.id,name:u.name,role:u.role})}

 const tk=(req.headers.get('authorization')||'').replace(/^Bearer\s+/i,'');
 const meId=tk?await env.DB.get('s:'+tk):null;
 const me=meId?S.users.find(x=>x.id==meId):null;
 if(!me)return J({error:'auth'},401);
 if(p=='/api/users'){if(me.role!='admin'||!(me.su||(me.perm&&me.perm.users)))return J({error:'forbidden'},403);return J(S.users.map(x=>({id:x.id,name:x.name,role:x.role,wid:x.wid,hasPin:!!x.hash,enr:x.enr||0})))}
 if(p=='/api/state'){const H=CT.snap?{'x-snap':'1'}:{'x-snap':'0'};if(url.searchParams.get('v')==String(S.v))return J({same:true},200,H);return J(pub(S,me),200,H)}
async function jsonish(env,tx){const pick=s=>{const m=String(s||'').match(/\{[\s\S]*\}/);if(!m)return '';try{JSON.parse(m[0]);return /\d/.test(m[0])?m[0]:''}catch(e){return ''}};
 const a=pick(tx);if(a)return a;if(!/\d/.test(String(tx)))return '';
 try{const r=await env.AI.run(FIXM,{messages:[{role:'system',content:'بتحوّل نص لـ JSON بس. ممنوع أي كلام برة الـ JSON، وممنوع تألّف أرقام أو أسماء مش موجودة في النص.'},{role:'user',content:'حوّل النص ده لـ JSON بالشكل ده بالظبط:\n'+String(tx).slice(0,4000)+'\n\nالشكل: {"kind":"paper","rows":[{"type":"sale","name":"","item":"","qty":0,"price":0,"amount":0}],"unclear":[]}'}]});
  const x=r.response!==undefined?r.response:r.description;const s=typeof x==='object'?JSON.stringify(x):String(x||'');return pick(s)}catch(e){return ''}}
async function readImage(env,s,mode){const PR=mode=='stock'?PRM.stock:mode=='paper'?PRM.paper:PRM.auto;
 let gq=0,gm='',graw='';
 const bin=Uint8Array.from(atob(s),c=>c.charCodeAt(0));
 let last='',raw='';
 const T1=Date.now();
 for(const M of MODELS){if(Date.now()-T1>CTO){last='timeout ai';break}try{const r=await Promise.race([env.AI.run(M,{image:[...bin],max_tokens:1600,prompt:PR}),TO(CTO)]);const x=r.response!==undefined?r.response:r.description;const tx=typeof x==='object'?JSON.stringify(x):String(x||'');if(!tx.trim()){last='empty-response';continue}raw=tx;const jj=await jsonish(env,tx);if(jj)return {ok:1,text:jj,model:M};last='not-json'}catch(e){const em=String((e&&e.message)||e);if(/quota|allocation|neuron|\b429\b|4006/i.test(em)){gq=1;gm=em.slice(0,300)}last=em.slice(0,300)}}
 return {ok:0,quota:gq,gerr:gm,err:last,raw:String(graw||raw).slice(0,700)}}
 if(p=='/api/photo'&&req.method=='POST'){
  if(!can(me,'photo')&&!me.su)return J({error:'forbidden'},403);
  if(!env.AI)return J({error:'noai'},501);
  const b=await req.json();if(!b.cloud)return J({error:'noconsent'},400);const s=String(b.img||'').split(',').pop();if(s.length<100||s.length>8000000)return J({error:'img'},400);
  const bin=Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  const R=await readImage(env,s,String(b.mode||''));
  if(R.ok)return J({text:R.text,m:R.model});
  if(R.quota)return J({error:'quota',msg:R.gerr||'quota'},429);
  if(/timeout/i.test(String(R.err||'')+String(R.gerr||'')))return J({error:'timeout',msg:(R.err||R.gerr||'timeout'),gerr:R.gerr||''},504);
  return J({error:'ai',msg:(R.err||R.gerr||'fail'),gerr:R.gerr||'',raw:R.raw},502)}
 if(p=='/api/voice'&&req.method=='POST'){
  if(!can(me,'photo'))return J({error:'forbidden'},403);
  if(!env.AI)return J({error:'noai'},501);
  const b=await req.json();const s=String(b.audio||'').split(',').pop();if(s.length<100||s.length>4000000)return J({error:'audio'},400);
  const bin=Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  let said='';
  /* THE ALLOWANCE IS NOT AN UNREADABLE RECORDING. This route used to answer every whisper failure as
     'stt', and a refused llama step as a 200 carrying {"rows":[]} - so the page, which already has its
     own sentence for a spent allowance, never received the code that reaches it, and a man at the yard
     was told his speech was unclear. /api/photo has classified this correctly for weeks; this route now
     answers the same shape for the same fact. */
  const QRE=/quota|allocation|neuron|\b4006\b|\b429\b/i;
  try{const w=await env.AI.run('@cf/openai/whisper',{audio:[...bin],language:'ar'});said=String((w&&w.text)||'').trim()}catch(e){const em=String((e&&e.message)||e);if(QRE.test(em))return J({error:'quota',code:'4006',msg:em.slice(0,200)},429);return J({error:'stt',msg:em.slice(0,200)},502)}
  said=mixQ(said);
  if(said.length<2)return J({error:'empty'},422);
  const md=['paper','inv','cust'].includes(b.mode)?b.mode:'paper';
  let out='';
  try{const r=await env.AI.run('@cf/meta/llama-3.1-8b-instruct',{prompt:PRM.voice(md)+'\n\nالكلام: '+said,max_tokens:900});out=String((r&&r.response)||'').trim()}
  catch(e){const em=String((e&&e.message)||e);if(QRE.test(em))return J({error:'quota',code:'4006',msg:em.slice(0,200)},429);return J({error:'ai',code:em.slice(0,80),msg:em.slice(0,200)},502)}
  /* A MODEL THAT ANSWERED NOTHING IS NOT A RECORDING WITH NO ROWS. It used to arrive as {"rows":[]} with a
     200, which the page can only read as "nothing was in what he said". */
  if(!out)return J({error:'ai',code:'empty-answer',msg:'the model returned nothing'},502);
  return J({text:out,said})}
 if(p=='/api/export'&&req.method=='GET'){
  if(!can(me,'tot')&&!me.su)return J({error:'forbidden'},403);
  return J({sales:S.sales,log:S.log,custs:S.custs,workers:S.workers,items:S.items})}
 if(p=='/api/wipe'&&req.method=='POST'){
  if(!me.su)return J({error:'forbidden'},403);
  const b=await req.json().catch(()=>({}));
  if(String(b.phrase||'').trim()!=='امسح كل البيانات')return J({error:'phrase'},400);
  const D=env.LEDGER;await D.batch([D.prepare('DELETE FROM doc'),D.prepare('DELETE FROM meta'),D.prepare("INSERT INTO meta(k,v) VALUES('wiped',1)")]);
  try{const L=await env.DB.list({prefix:'s:'});for(const k of (L.keys||[]))await env.DB.delete(k.name)}catch(e){}
  return J({ok:1})}
 if((p=='/api/op'||p=='/api/ops')&&req.method=='POST'){
  let OB;{const body=await req.json();if(me.role!='admin'){if(p=='/api/op'&&body.type=='setTheme'){const tn=+body.t|0;if(tn>=1&&tn<=17){const tu=S.users.find(x=>x.id==me.id);if(tu)tu.th=tn;S.v++;await save(env,S,CT)}return J(pub(S,me))}
if(p=='/api/op'&&body.type=='setMode'){const mm=body.m=='lt'?'lt':'dk';const tu=S.users.find(x=>x.id==me.id);if(tu)tu.md=mm;S.v++;await save(env,S,CT);return J(pub(S,me))}
if(p=='/api/op'&&body.type=='setSea'){const ss=String(body.s||'').slice(0,10);const tu=S.users.find(x=>x.id==me.id);if(tu)tu.sea=ss;S.v++;await save(env,S,CT);return J(pub(S,me))}
if(p=='/api/op'&&body.type=='col'&&me.wid){const c=S.custs.find(x=>x.id==body.c);const ca=+body.a||0;if(!c||!(ca>0))return J({error:'bad'},400);S.log.push({id:'l'+uid(),t:'col',w:me.wid,c:c.id,a:ca,d:String(body.d||today()).slice(0,10),note:String(body.note||'').slice(0,100),by:me.name});S.act.unshift({t:today()+' '+now(),by:me.name,x:'تحصيل '+ca+' من '+c.n+' (السواق '+me.name+')'});S.act=S.act.slice(0,150);S.v++;await save(env,S,CT);return J(pub(S,me))}
if(p=='/api/op'&&body.type=='note'&&me.wid){const tx=String(body.x||'').trim().slice(0,300);if(!tx)return J({error:'n'},400);const kk=['ملاحظة','مشكلة','طلب'].includes(body.k)?body.k:'ملاحظة';S.notes=S.notes||[];S.notes.unshift({id:'n'+uid(),w:me.wid,n:me.name,k:kk,x:tx,d:today(),tm:now(),done:0});S.notes=S.notes.slice(0,200);S.act.unshift({t:today()+' '+now(),by:me.name,x:'بلّغ ('+kk+'): '+tx.slice(0,40)});S.act=S.act.slice(0,150);S.v++;await save(env,S,CT);return J(pub(S,me))}return J({error:'forbidden'},403)}const list=p=='/api/ops'?(Array.isArray(body.ops)?body.ops.slice(0,300):[]):[body];
  if(p=='/api/ops'||DATA_OPS.includes(body.type)){S.done=S.done||[];const results=[];let changed=false;
   for(const o of list){if(!DATA_OPS.includes(o.type)){results.push({cid:o.cid,ok:false,err:'op'});continue}
    if(o.type=='exp'||(o.type=='delLog'&&(S.log.find(x=>x.id==o.id)||{}).t=='exp')){if(!(can(me,'tot')||can(me,'daily'))){results.push({cid:o.cid,ok:false,err:'forbidden'});continue}}
    else if(PERM_OP[o.type]&&!can(me,PERM_OP[o.type])&&!(o.type=='dayHead'&&me.su)){results.push({cid:o.cid,ok:false,err:'forbidden'});continue}
    if(o.cid&&S.done.includes(o.cid)){results.push({cid:o.cid,ok:true,dup:true});continue}
    try{const T=JSON.parse(JSON.stringify(S));applyData(T,me.name,o);S=T;S.done=S.done||[];if(o.cid)S.done.push(o.cid);changed=true;results.push({cid:o.cid,ok:true})}
    catch(e){const er=typeof e=='string'?e:(e&&e.e)||'err';results.push({cid:o.cid,ok:false,err:er,cur:e&&e.cur})}}
   if(changed){S.v++;S.done=S.done.slice(-2000);await save(env,S,CT)}
   if(p=='/api/ops')return J({state:pub(S,me),results});
   if(!results[0].ok)return J({error:results[0].err},400);return J(pub(S,me))}
  OB=body}
  if(p=='/api/ops')return J({error:'op'},400);
  const o=OB;const admin=me.role=='admin';
  const NP={noteDone:'work',delNote:'work',setVis:'work',setRate:'work',setSal:'work',settle:'work',importLegacy:'settings'};
  if(['addUser','delUser','setPerm','setStart'].includes(o.type)){if(!me.su)return J({error:'forbidden'},403)}
  else if(['addCam','delCam','setMat','cntOk','cntNo','cntFix'].includes(o.type)){if(!can(me,'stock')&&!me.su)return J({error:'forbidden'},403)}
  else if(o.type=='resetPin'){const tu=S.users.find(x=>x.id==o.id);if(!tu||(tu.role=='admin'&&!me.su)||(tu.role!='admin'&&!can(me,'users')&&!me.su))return J({error:'forbidden'},403)}
  else if(NP[o.type]&&!can(me,NP[o.type]))return J({error:'forbidden'},403);
  const A=t=>{S.act.unshift({t:today()+' '+now(),by:me.name,x:t});S.act=S.act.slice(0,150)};
  const num=x=>{x=+x;return isFinite(x)?x:0};
  const wn=id=>(S.workers.find(w=>w.id==id)||{}).n,cn=id=>(S.custs.find(c=>c.id==id)||{}).n;
  switch(o.type){
  case 'addUser':{const n=String(o.n||'').trim();if(!n)return J({error:'n'},400);S.users.push({id:'u'+uid(),name:n,role:'admin',perm:{sell:true,cust:true,stock:true},enr:Date.now()+48*3600*1000});A('أضاف مستخدم: '+n);break}
  case 'delUser':{if(o.id==me.id)return J({error:'self'},400);const u=S.users.find(x=>x.id==o.id);if(u&&u.role=='admin'&&!u.su){S.users=S.users.filter(x=>x.id!=o.id);A('حذف مستخدم: '+u.name)}break}
  case 'setPerm':{const u=S.users.find(x=>x.id==o.id);if(u&&u.role=='admin'&&!u.su&&PK.includes(o.k)){u.perm=u.perm||{};u.perm[o.k]=!!o.on;A('صلاحية '+({tot:'الأرقام والإجماليات',sell:'البيع',stock:'المخزن والأسعار',cust:'العملاء',work:'العمال',daily:'اليومية',act:'آخر التغييرات',users:'تصفير الرموز',settings:'الإعدادات',photo:'عدّ المخزن بالصورة'}[o.k]||o.k)+(o.on?' ✓ ':' ✗ ')+u.name)}break}
  case 'setStart':{const u=S.users.find(x=>x.id==o.id);if(u){const V=u.role=='admin'?['','home','inv','sell','stock','work','cust','more','daily','cashin','cashout']:['','mine','days','adv','stmt','note','more'];const k=String(o.k||'');if(V.includes(k)){if(k)u.start=k;else delete u.start;A('صفحة البداية لـ '+u.name+': '+(k?({home:'الرئيسية',inv:'الفواتير',sell:'البيع',stock:'المخزن',work:'العمال',cust:'العملاء',more:'المزيد',daily:'اليومية',cashin:'الداخل',cashout:'الطالع',mine:'حسابي',days:'اليومية',adv:'السلف',stmt:'الكشف',note:'البلاغ'}[k]||k):'الافتراضية'))}}break}
  case 'resetPin':{const u=S.users.find(x=>x.id==o.id);if(u){delete u.hash;delete u.salt;u.fails=0;delete u.lock;u.enr=Date.now()+48*3600*1000;A('صفّر رمز '+u.name+' (التسجيل مفتوح 48 ساعة)')}break}
  case 'setRate':{const wk=S.workers.find(x=>x.id==o.w);if(wk){wk.rate=Math.max(0,Math.min(100000,num(o.r)));A('أجر الحمولة للعامل '+wk.n+': '+wk.rate)}break}
  case 'setSal':{const wk=S.workers.find(x=>x.id==o.w);if(wk){const s=Math.max(0,Math.min(1000000,num(o.r)));if(s>0){if(!wk.sal)wk.salM=today().slice(0,7);wk.sal=s}else{delete wk.sal;delete wk.salM}A('مرتب شهري للعامل '+wk.n+': '+(s||'بدون'))}break}
  case 'settle':{const wk=S.workers.find(x=>x.id==o.w);if(!wk)return J({error:'noworker'},400);const cm=today();const prev=(S.setts||[]).filter(x=>x.w==wk.id).map(x=>x.to).sort().pop()||'';let net=0;for(const l of S.log){if(l.w!=wk.id||l.st)continue;if((l.d||'')<=prev)continue;if(l.t=='earn'||l.t=='pay'||l.t=='adv')net+=(l.t=='earn'?l.a:-l.a);l.st=1}
   S.setts=S.setts||[];S.setts.push({id:'st'+uid(),w:wk.id,from:prev,to:cm,amt:Math.round(net*100)/100,d:cm,by:me.name});A('تصفية أسبوع '+wk.n+': '+Math.round(net*100)/100);break}
  case 'setVis':{const wk=S.workers.find(x=>x.id==o.w);if(wk&&['days','adv','stmt','note'].includes(o.k)){const h=new Set(wk.hide||[]);if(o.on)h.delete(o.k);else h.add(o.k);wk.hide=[...h];A((o.on?'أظهر ':'أخفى ')+({days:'اليومية',adv:'السلف',stmt:'الكشف',note:'البلاغ'})[o.k]+' للعامل '+wk.n)}break}
  case 'noteDone':{const n=(S.notes||[]).find(x=>x.id==o.id);if(n)n.done=1;break}
  case 'delNote':{S.notes=(S.notes||[]).filter(x=>x.id!=o.id);break}
  case 'setTheme':{const tn=+o.t|0;if(tn>=1&&tn<=17){const tu=S.users.find(x=>x.id==me.id);if(tu)tu.th=tn}break}
  case 'setMode':{const mm=o.m=='lt'?'lt':o.m=='cl'?'cl':'dk';const tu=S.users.find(x=>x.id==me.id);if(tu)tu.md=mm;break}
  case 'setSea':{const ss=String(o.s||'').slice(0,10);const tu=S.users.find(x=>x.id==me.id);if(tu)tu.sea=ss;break}
  case 'setLook':{const st=String(o.st||'').slice(0,12),nn=Math.max(1,Math.min(3,+o.n||1));const tu=S.users.find(x=>x.id==me.id);if(tu){tu.lk=tu.lk||{};tu.lk[st]=nn}break}
  case 'addCam':{const id=String(o.id||'').trim().toLowerCase();if(!/^[a-z0-9_-]{2,32}$/.test(id))return J({error:'n'},400);if((S.cams||[]).some(x=>x.id==id))return J({error:'dup'},400);S.cams=S.cams||[];S.cams.push({id,n:String(o.n||id).trim().slice(0,40),at:today()});A('ضاف كاميرا: '+(o.n||id));break}
  case 'delCam':{const c=(S.cams||[]).find(x=>x.id==o.id);S.cams=(S.cams||[]).filter(x=>x.id!=o.id);if(c)A('حذف كاميرا: '+(c.n||c.id));break}
  case 'setMat':{const m=(S.mats||[]).find(x=>x.k==o.k);if(!m)return J({error:'nom',},400);if(o.item!==undefined)m.item=String(o.item||'');if(o.u!==undefined)m.u=String(o.u||'').slice(0,12);if(o.presets!==undefined)m.presets=(Array.isArray(o.presets)?o.presets:[]).map(x=>({n:String(x.n||'').slice(0,16),v:num(x.v)})).filter(x=>x.n&&x.v>0).slice(0,8);if(o.per!==undefined)m.per=Math.max(0.01,num(o.per));A('ظبط صنف العدّ: '+m.n);break}
  case 'cntOk':{const e=(S.cnt||[]).find(x=>x.id==o.id);if(!e)return J({error:'noev'},404);if(e.st!='sug')return J({ok:1,dup:1});
   const it=e.item?S.items.find(x=>x.id==e.item):null;const mat=(S.mats||[]).find(m=>m.k==e.mat)||{};const per=+mat.per>0?+mat.per:1;
   let mode=String(o.mode||'');
   if(!mode&&it&&e.dir=='out'){const need=Math.round((e.q/per)*10000)/10000;const dup=S.sales.find(s=>s.d==e.d&&(s.lines||[]).some(l=>l.item==it.id&&Math.abs(l.q-need)<=Math.max(0.5,need*0.15)));if(dup){return J({error:'dupsale',sale:{no:dup.no,tm:dup.tm,total:dup.total}},409)}}
   if(mode=='dup'){e.st='dup'}else{e.st='ok';if(it&&S.camauto){const dq=Math.round((e.q/per)*10000)/10000;adj(S,it,e.dir=='out'?-dq:dq);e.moved=dq}}
   e.dec={by:me.name,at:today()+' '+now()};A('قبل سطر عدّ '+e.q+' '+(e.u||'')+' '+e.mn);break}
  case 'cntNo':{const e=(S.cnt||[]).find(x=>x.id==o.id);if(!e)return J({error:'noev'},404);if(e.st!='sug')return J({ok:1,dup:1});e.st='no';e.dec={by:me.name,at:today()+' '+now()};A('رفض سطر عدّ '+e.q+' '+(e.u||'')+' '+e.mn);break}
  case 'cntFix':{const e=(S.cnt||[]).find(x=>x.id==o.id);if(!e)return J({error:'noev'},404);if(e.st!='ok')return J({error:'notok'},400);const it=e.item?S.items.find(x=>x.id==e.item):null;const mat=(S.mats||[]).find(m=>m.k==e.mat)||{};const per=+mat.per>0?+mat.per:1;const q=Math.round(num(o.q)*10000)/10000;if(!(q>=0))return J({error:'qty'},400);if(it&&S.camauto){const dd=Math.round(((e.q-q)/per)*10000)/10000;adj(S,it,e.dir=='out'?dd:-dd)}e.fix={by:me.name,at:today()+' '+now(),from:e.q,to:q};e.q=q;A('صحّح عدّ '+e.mn+': من '+e.fix.from+' لـ '+q+' ('+me.name+')');break}
  case 'importLegacy':{const D=o.D||{};const wm={},cm={};
   for(const w of D.workers||[]){const n={id:'w'+uid(),n:String(w.n),r:w.r||'عامل',day:num(w.day)};wm[w.id]=n.id;S.workers.push(n);S.users.push({id:'u'+uid(),name:n.n,role:'worker',wid:n.id})}
   for(const c of D.custs||[]){const n={id:'c'+uid(),n:String(c.n),ph:String(c.ph||'')};cm[c.id]=n.id;S.custs.push(n)}
   for(const s of D.sales||[]){S.seq=(S.seq||0)+1;S.sales.push({id:'s'+uid(),no:S.seq,d:s.d,tm:'',c:cm[s.c]||'',lines:(s.lines||[]).map(l=>({item:'',n:l.n,u:'',q:num(l.q),p:num(l.p)})),total:num(s.total),paid:num(s.paid),by:'استيراد'})}
   for(const l of D.log||[]){S.log.push({id:'l'+uid(),w:wm[l.w],c:cm[l.c],t:l.t,a:num(l.a),d:l.d,note:l.note||'',by:'استيراد'})}
   S.imported=true;A('استورد بيانات النسخة القديمة');break}
  default:return J({error:'op'},400)}
  S.v++;await save(env,S,CT);return J(pub(S,me))}
 return J({error:'nf'},404)}
const PRM={voice:md=>({paper:'حوّل كلام صاحب التشوينة لسطور JSON. الأنواع: sale (بيع لعميل), payment (تحصيل من عميل), stock_in (وارد للمخزن), adv (سلفة لعامل), pay (دفع لعامل). رد بـ JSON بس بالشكل ده {"rows":[{"type":"sale","name":"","worker":"","item":"","qty":0,"price":0,"amount":0,"note":""}]}.',inv:'حوّل الكلام لفاتورة. رد بـ JSON بس بالشكل ده {"invoice":{"customer":"","date":"","paid":0,"rows":[{"item":"","qty":0,"price":0}]}}.',cust:'حوّل الكلام لسطور حساب عميل. رد بـ JSON بس بالشكل ده {"kind":"cust","rows":[{"type":"sale","date":"","item":"","qty":0,"price":0},{"type":"payment","date":"","amount":0}]}.'})[md],
 paper:'اقرا الصورة دي من تشوينة مواد بناء مصرية. الورقة ممكن تكون مكتوبة بإيد، وده عادي: اقرا اللي مكتوب زي ما هو. الأسماء والأرقام تنزل زي ما هي مكتوبة، والأرقام العربي تتحول لأرقام إنجليزي. لو في الورقة عمود سعر مكتوب، اقرا السعر منه في "price" — ولو مفيش عمود سعر سيب "price" صفر ومتستنتجش سعر من المبلغ. السطر المشطوب أو الملغي تجاهله واذكره في unclear. لو حاجة مش واضحة خالص، او لو رقم مش مقروء، حطها في unclear بوصف قصير بالعربي (مثال: "اسم العميل في السطر التالت") ومتخمنش رقم ولا اسم من عندك. لو فاتورة بيع واحدة رد بـ {"kind":"invoice","invoice":{"customer":"","date":"","paid":0,"rows":[{"item":"","qty":0,"price":0}]},"unclear":[]}. لو صفحة حساب عميل رد بـ {"kind":"cust","rows":[{"type":"sale","date":"","item":"","qty":0,"price":0},{"type":"payment","date":"","amount":0}],"unclear":[]}. لو ورقة يومية فيها حركات مختلفة رد بـ {"kind":"paper","rows":[{"type":"sale","name":"","worker":"","item":"","qty":0,"price":0,"amount":0,"note":""}],"unclear":[]}. رد بـ JSON بس.',
 stock:'اقرا الصورة دي من شونة مواد بناء. عد اللي شايفه: شكاير الأسمنت، أكوام الطوب، عدد الطوب التقريبي، أكوام الزلط. لو مش شايف حاجة قول 0. متخمنش. رد بـ JSON بس بالشكل ده: {"cement_bags":0,"brick_stacks":0,"bricks_estimate":0,"gravel_piles":0}',
 auto:'اقرا الصورة من تشوينة مواد بناء مصرية. لو فاتورة بيع واحدة رد بـ {"kind":"invoice","invoice":{"customer":"","date":"","paid":0,"rows":[{"item":"","qty":0,"price":0}]}}. لو صفحة حساب عميل رد بـ {"kind":"cust","rows":[{"type":"sale","date":"","item":"","qty":0,"price":0},{"type":"payment","date":"","amount":0}]}. لو ورقة يومية فيها حركات مختلفة رد بـ {"kind":"paper","rows":[{"type":"sale","name":"","worker":"","item":"","qty":0,"price":0,"amount":0,"note":""}]}. الأرقام العربي تتحول لأرقام إنجليزي. المشطوب يتجاهل. رد بـ JSON بس.'};
