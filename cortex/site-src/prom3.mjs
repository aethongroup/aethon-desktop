import puppeteer from 'puppeteer-core';
const URL_=process.argv[2]||'https://cortex-datum.pages.dev/';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
await p.setRequestInterception(true);
p.on('request',async r=>{ const u=r.url(); if(/app\.js|cortex-open\.js/.test(u)){ await new Promise(x=>setTimeout(x,1500)); } r.continue().catch(()=>{}); });
const nav=p.goto(URL_+'?cb='+Date.now(),{waitUntil:'domcontentloaded'});
let out=null;
for(let i=0;i<60 && !out;i++){
  await new Promise(r=>setTimeout(r,60));
  try{
    out=await p.evaluate(()=>{
      const cover=document.getElementById('cortexboot')||[...document.querySelectorAll('body > div')].find(e=>{const s=getComputedStyle(e);return s.position==='fixed'&&parseFloat(s.zIndex||0)>1000&&e.getBoundingClientRect().height>200;});
      if(!cover) return null;
      const ds=[...cover.querySelectorAll('*')];
      const isProm=d=>{const s=getComputedStyle(d);
        const t=s.transform||'';
        return {tag:d.tagName+(d.id?'#'+d.id:''), wc:s.willChange||'', persp:s.perspective, ts:s.transformStyle,
          filter:s.filter, threeD:/matrix3d/.test(t)||/rotate[XY]|translateZ/.test(t), tr:s.transitionProperty,
          reason:[(s.willChange&&s.willChange!=='auto')?'will-change':'', s.perspective!=='none'?'perspective':'', s.transformStyle!=='flat'?'transform-style':'', (s.filter&&s.filter!=='none')?'filter':'', (/matrix3d/.test(t)||/rotate[XY]|translateZ/.test(t))?'3d':'', (s.transitionProperty&&/opacity|filter/.test(s.transitionProperty))?'transition':''].filter(Boolean).join('+')};
      };
      const nodes=ds.map(isProm).filter(x=>x.reason);
      const mark=cover.querySelector('img');
      const chain=[]; let n=mark; while(n&&n!==cover){ chain.push(n.tagName+(n.id?'#'+n.id:'')); n=n.parentElement; }
      return {cover:cover.id||String(cover.className).slice(0,10), kids:ds.length, promoted:nodes.length, nodes:nodes.slice(0,8), chainToMark:chain};
    });
  }catch(e){}
}
console.log('probe:',JSON.stringify(out));
// control: a filtered child must make the probe read at least 1, or the probe is broken
if(out){ const c=await p.evaluate(()=>{const cover=document.getElementById('cortexboot')||document.querySelector('body > div'); const d=document.createElement('div'); d.style.cssText='position:absolute;inset:0;filter:brightness(1.3)'; cover.appendChild(d); const s=getComputedStyle(d); const kids=[...cover.querySelectorAll('*')].filter(x=>{const st=getComputedStyle(x);return (st.filter&&st.filter!=='none')||(st.willChange&&st.willChange!=='auto');}).length; return {filter:s.filter, probeReads:kids};}); console.log('control:',JSON.stringify(c)); }
await b.close();
