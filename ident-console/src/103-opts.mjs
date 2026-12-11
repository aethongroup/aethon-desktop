const opts=['en','ar'].concat(PACKS.slice().sort((a,b)=>nm(a).localeCompare(nm(b))));
for(const c of opts){const o=document.createElement('option');o.value=c;o.textContent=c==='ar'?'\u0639\u0631\u0628\u064A':nm(c);if(c===cur)o.selected=true;sel.append(o)}
document.querySelector('header').append(sel);
if(TL&&PACKS.includes(TL)){
 const SKIP=/^(SCRIPT|STYLE|CODE|PRE|TEXTAREA|NOSCRIPT|SVG)$/,ATTR=['placeholder','title','aria-label'];
 const skipEl=e=>{for(;e&&e!==document.documentElement;e=e.parentElement){if(SKIP.test(e.tagName)||e.getAttribute('translate')==='no'||(e.classList&&e.classList.contains('mono')))return true}return false};
 const keep=s=>/\\p{L}/u.test(s)&&s.length<400;
 const collect=root=>{const out=[];const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n;while(n=w.nextNode()){const t=n.nodeValue.trim();if(t&&keep(t)&&!skipEl(n.parentElement))out.push({n,t})}
  const els=root.nodeType===1?[root,...root.querySelectorAll('*')]:[...root.querySelectorAll('*')];
  for(const e of els)for(const a of ATTR){const v=e.getAttribute&&e.getAttribute(a);if(v&&keep(v.trim())&&!skipEl(e))out.push({e,a,t:v.trim()})}return out};
 let P=null;
 const apply=items=>{if(!P)return;for(const it of items){const tr=P[it.t];if(!tr||tr===it.t)continue;
  if(it.n){if(it.n.parentNode)it.n.nodeValue=it.n.nodeValue.replace(it.t,tr)}else it.e.setAttribute(it.a,tr)}};
 let busy=false,again=false;
 const run=root=>{if(busy){again=true;return}busy=true;try{apply(collect(root||document.body))}finally{busy=false;if(again){again=false;setTimeout(()=>run(),50)}}};
 let tm=0;const mo=new MutationObserver(()=>{clearTimeout(tm);tm=setTimeout(()=>run(),150)});
 const go=async()=>{
  /* The picker only offers the packs that ship, so a language left in storage by an older build is cleared here
     instead of raising an error banner on every load. A pack that ships but fails to load still says so. */
  {const pk0=document.getElementById('sx-packs');const have0=pk0?Object.keys(JSON.parse(pk0.textContent)):[];if(TL&&have0.indexOf(TL)<0){try{localStorage.removeItem('sx-tl')}catch(e){}document.documentElement.lang='en';document.documentElement.dir='ltr';return}}
  document.documentElement.dir=RTLS.includes(TL)?'rtl':'ltr';document.documentElement.lang=TL;
  try{
   const pk=document.getElementById('sx-packs');
   const j=pk?JSON.parse(pk.textContent)[TL]:null;
   if(!j)throw new Error('this build has no '+TL+' pack');
   P=j.strings||{};
   if(!Object.keys(P).length)throw new Error('the pack is empty');
  }catch(e){
   /* No pack, no pretence: say so on the page instead of showing English under a foreign label. */
   P=null;document.documentElement.lang='en';document.documentElement.dir='ltr';
   const b=document.createElement('div');b.textContent='The '+nm(TL)+' language pack did not load ('+e.message+'). Showing English.';
   b.style.cssText='position:fixed;top:0;inset-inline:0;z-index:100;background:#c81e43;color:#fff;padding:8px;text-align:center;font-size:13px';document.body.append(b);
   /* push the page down instead of covering the header's own controls */
   document.body.style.paddingTop=(b.offsetHeight+4)+'px';
   return;
  }
  mo.observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:ATTR});
  run();
  const note=document.createElement('div');note.textContent='Machine translation, not reviewed by a person. Workflow names and code stay as written.';
  note.style.cssText='position:fixed;bottom:8px;inset-inline:8px;z-index:99;padding:6px 10px;border-radius:10px;background:rgba(10,14,26,.72);color:#dfe6ff;font-size:12px;text-align:center;pointer-events:none';
  document.body.append(note);
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',go);else setTimeout(go,50);
}
})();