/* Inside the Android shell the page keeps its own opening mark. The shell's starting window
   shows the icon and holds it until the page paints; if the page then paints a bare ground, the
   hand-over lands on an empty screen for as long as the first render takes, and that empty screen
   is what reads as "the app is not opening". «الاول في تطبيق المهدي لما كان بيفتح كان بيجيب
   الأيقونة مرة ويفتح ع طول» — so the mark stays on the ground, and it leaves the moment the first
   render lands. A browser visitor is untouched and keeps the page's opening exactly as it is. */
(function(){try{
  var inApp=!!(window.AlmahdyProbe)||/Almahdy-Android\//.test(navigator.userAgent||'');
  if(!inApp)return;
  window.__APPMODE=1;
  try{document.documentElement.classList.add('inapp')}catch(_){}
  var e=document.getElementById('spl');
  if(e){
    /* failsafe: a page that cannot finish loading must not leave the mark up forever */
    setTimeout(function(){try{if(e.parentNode)e.parentNode.removeChild(e)}catch(_){}},6000);
  }
}catch(_){}})();
</script>
<header><span class="lg"><i id="lgi"><img src="/logo-hdr.png?v=__BUILD__" alt="" style="width:100%;height:100%;display:block;object-fit:contain"></i>المهدي</span><span id="st"></span></header>
<div id="qb" role="alert"></div>
<main id="m"></main><nav id="nav"></nav><div id="md"></div><div id="tst"></div><div id="pr" style="display:none"></div>
<input id="pf" type="file" accept="image/*" multiple style="display:none" onchange="sendPhoto(this);this.value=''">
<input id="pf2" type="file" accept="image/*" multiple style="display:none" onchange="sendPaper(this);this.value=''">
<input id="vf" type="file" accept="image/*,audio/*,video/*" multiple style="display:none" onchange="sendFile(this);this.value=''">
<input id="pfC" type="file" accept="image/*" capture="environment" style="display:none" onchange="sendPhoto(this);this.value=''">
<input id="pf2C" type="file" accept="image/*" capture="environment" style="display:none" onchange="sendPaper(this);this.value=''">
<input id="vfC" type="file" accept="image/*" capture="environment" style="display:none" onchange="sendFile(this);this.value=''">
<script>/*boot-guard:start*/
/* A page that cannot finish loading must not be a blank page. 11 Dec 2026: one stray identifier at the
   top of the app's script threw while the page loaded, every definition after it never ran, and the yard
   got a header and an empty screen with nothing to act on. This block runs BEFORE the app, in its own
   script tag, and uses nothing the app defines - so a syntax error or a throw in the app cannot take it
   down with it. It paints only when the app has rendered nothing, so an error thrown later from a screen
   someone is using never wipes that screen. */
(function(){
  var shown=false;
  function trim(w){w=String(w==null?'':w);return w.length>240?w.slice(0,240)+'…':w}
  function paint(why){
    try{
      if(shown)return;
      var m=document.getElementById('m');
      if(!m){if(document.readyState==='loading'){document.addEventListener('DOMContentLoaded',function(){paint(why)},{once:true});}return}
      if(m.children.length&&m.innerHTML.replace(/\s+/g,'').length>40)return; /* something did render: leave it alone */
      shown=true;
      try{var sp=document.getElementById('spl');if(sp&&sp.parentNode)sp.parentNode.removeChild(sp)}catch(_){}
      try{var ef=document.getElementById('efade');if(ef&&ef.parentNode)ef.parentNode.removeChild(ef)}catch(_){}
      var c=document.createElement('div');c.className='card';c.id='bootfail';c.setAttribute('role','alert');
      var h=document.createElement('h3');h.textContent='التطبيق ما فتحش';
      var p=document.createElement('p');p.textContent='حصل خطأ والتطبيق وقف قبل ما يجهّز، فالصفحة فاضية. اضغط «حدّث الصفحة». لو رجع تاني، ابعت الرسالة اللي تحت للمهندس.';
      var q=document.createElement('p');q.className='mut';q.style.cssText='font-size:12px;overflow-wrap:anywhere';q.textContent=trim(why);
      var b=document.createElement('button');b.className='btn';b.type='button';b.textContent='حدّث الصفحة';b.onclick=function(){location.reload()};
      c.appendChild(h);c.appendChild(p);c.appendChild(q);c.appendChild(b);
      try{m.innerHTML=''}catch(_){}
      m.appendChild(c);
    }catch(_){}
  }
  window.addEventListener('error',function(e){
    try{if(e&&e.target&&e.target!==window&&e.target.nodeType)return}catch(_){}
    try{paint((e&&e.message)||'خطأ غير معروف')}catch(_){}
  });
  window.addEventListener('unhandledrejection',function(e){
    try{var r=e&&e.reason;paint((r&&(r.message||r))||'وعد فشل')}catch(_){}
  });
  window.__bootFail=paint;
})();
/*boot-guard:end*/</script>
<script>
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
 case 'addWorker':{const n=String(o.n||'').trim();if(!n)throw 'n';const wid=gid(o,'w');if(S.workers.some(w=>w.id==wid))return;const w={id:wid,n,r:o.r||'عامل',day:nnum(o.day)};S.workers.push(w);S.users.push({id:'u'+wid.slice(1),name:n,role:'worker',wid:w.id});A('أضاف عامل: '+n);break}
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
 case 'custPay':{const a=nnum(o.a);if(!(a>0))throw 'a';if(!S.custs.some(c=>c.id==o.c))throw 'nocust';S.log.push({id:gid(o,'l'),c:o.c,t:'cpay',a,d:o.d||cairoDay(),note:String(o.note||'').slice(0,100),by:who});A('استلم '+a+' من '+cn(o.c));break}
 case 'sale':{if(o.c&&!S.custs.some(c=>c.id==o.c))throw 'nocust';{const cu=S.custs.find(x=>x.id==o.c);if(cu&&cu.cl===1)delete cu.cl}const lines=[];for(const l of o.lines||[]){const it=S.items.find(i=>i.id==l.item);const q=nnum(l.q);if(!it||!(q>0))throw 'line';const pr=l.p===''||l.p==null?it.p:nnum(l.p);if(!(pr>0)&&!l.free)throw 'price';const ln={item:it.id,n:dN(it.n,it.u),u:it.u,q,p:pr};if(l.wk){const wkr=S.workers.find(w=>w.id==l.wk);if(wkr){ln.wk=wkr.id;ln.r=it.u=='حمولة'?nnum(wkr.rate):0}}lines.push(ln);if(!o.ns)adj(S,it,-q)}
  if(!lines.length)throw 'empty';const total=lines.reduce((a,l)=>a+l.q*l.p,0);let paid=o.paid===''||o.paid==null?total:nnum(o.paid);if(paid>total)paid=total;if(!o.c&&paid<total)throw 'cust';
  let no=0;if(typeof IS_SRV!='undefined'){S.seq=Math.max(S.seq||0,...S.sales.map(x=>x.no||0))+1;no=S.seq}S.sales.push({id:gid(o,'s'),no,d:o.d||cairoDay(),tm:o.tm||cairoTime(),c:o.c||'',lines,total,paid,by:who,...(o.ns?{ns:1}:{}),...(o.geo?{geo:{lat:nnum(o.geo.lat),lon:nnum(o.geo.lon),acc:nnum(o.geo.acc),at:String(o.geo.at||'')}}:{})});A('بيع '+lines.map(l=>l.n+'×'+l.q).join('، ')+' = '+total+(o.c?' ('+cn(o.c)+')':''));break}
 case 'delSale':{const s=S.sales.find(x=>x.id==o.id);if(s){s.lines.forEach(l=>{const it=S.items.find(i=>i.id==l.item);if(it&&!s.ns)adj(S,it,l.q)});S.sales=S.sales.filter(x=>x.id!=o.id);A('ألغى فاتورة '+s.total)}break}
 case 'setPrice':{const it=S.items.find(i=>i.id==o.id);if(!it)throw 'noitem';const p=nnum(o.p);if(o.exp!==undefined&&!o.force&&Math.abs(it.p-nnum(o.exp))>1e-9)throw {e:'conflict',cur:it.p};it.p=p;A('غيّر سعر '+it.n+' إلى '+it.p);break}
 case 'addItem':{const n=String(o.n||'').trim();if(!n)throw 'n';const iid=gid(o,'i');if(S.items.some(i=>i.id==iid))return;const lp=nnum(o.lpm);S.items.push({id:iid,n,p:nnum(o.p),u:o.u||'وحدة',stock:nnum(o.stock),lpm:lp>0?lp:0});A('أضاف صنف: '+n);break}
 /* الحمولة كام متر: رقم بيكتبه هو، ومفيش رقم افتراضي. صفر معناه "لسه ما اتحددش"، والبرنامج
    بيعرض الكمية بالمتر وما بيضربهاش في حاجة لحد ما هو يكتبه. */
 case 'setLpm':{const it=S.items.find(i=>i.id==o.id);if(!it)throw 'noitem';const v=nnum(o.v);if(!(v>=0&&v<=60))throw 'lpm';it.lpm=v>0?v:0;A(v>0?('حمولة '+it.n+': '+v+' متر'):('شال حمولة '+it.n));break}
 case 'stock':{const it=S.items.find(i=>i.id==o.id);if(!it)throw 'noitem';const q=nnum(o.q);if(o.mode=='set'){const cur=curStock(S,it);if(o.exp!==undefined&&!o.force&&Math.abs(cur-nnum(o.exp))>0.011)throw {e:'conflict',cur};setQ(S,it,q);A('جرد '+it.n+': '+q)}else{adj(S,it,q);it.inn=R4((it.inn||0)+q);S.log.push({id:gid(o,'l'),t:'in',i:it.id,q,d:o.d||cairoDay(),by:who});A('وارد '+q+' '+it.n)}break}
 case 'dayHead':{const d=String(o.d||cairoDay()).slice(0,10);const q1=x=>{if(x===''||x==null)return null;const v=+x;return isFinite(v)&&v>=0?v:null};const sd=q1(o.sold),nt=q1(o.net);if(sd==null&&nt==null)throw 'a';S.dayhead=S.dayhead||{};S.dayhead[d]={sold:sd,net:nt,by:who,at:(o.at||(cairoDay()+' '+cairoTime()))};A('خالص ومتباع '+d+' زي الورقة: متباع '+(sd==null?'—':sd)+' · خالص '+(nt==null?'—':nt));break}
 default:throw 'op'}}
/*CORE-END*/
