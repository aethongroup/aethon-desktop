import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const URL=process.env.U||'http://localhost:8765/';
const modes=(process.env.M||'p576,p360,land,d1000,d700').split(',');
const M={p576:[576,900,1],p360:[360,640,1],land:[800,360,1],d1000:[1000,600,0],d700:[700,420,0]};
const only=process.env.ONLY?process.env.ONLY.split(','):null;
let bad=0;
for(const m of modes){const [w,h,mob]=M[m];
 const p=await b.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 if(mob){await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36');}
 await p.setViewport({width:w,height:h,isMobile:!!mob,hasTouch:!!mob});
 await p.evaluateOnNewDocument((mob)=>{localStorage.setItem('aethon_splash_i','0');if(!mob)localStorage.setItem('omni.uiMode','"desktop"');},mob);
 await p.goto(URL,{waitUntil:'networkidle2'}); await wait(2000);
 const ids=(await p.evaluate(()=>Object.keys(window.__omni.APPS))).filter(i=>!only||only.includes(i));
 const res=[];
 for(const id of ids){
  await p.evaluate(id=>window.__omni.wm.openApp(id),id); await wait(700);
  const r=await p.evaluate(()=>{
   const win=[...document.querySelectorAll('.window')].pop(); if(!win) return {nowin:1};
   const WR=win.getBoundingClientRect(); const out={};
   out.fit = WR.left>=-2&&WR.top>=-2&&WR.right<=innerWidth+2&&WR.bottom<=innerHeight+2;
   const tb=win.querySelector('.titlebar'); out.tb=!!tb&&!!win.querySelector('.w-close');
   const all=[...win.querySelectorAll('*')];
   const sc=all.concat([win]).filter(e=>{const s=getComputedStyle(e);return /(auto|scroll)/.test(s.overflowY)&&e.scrollHeight>e.clientHeight+1});
   sc.forEach(e=>{e.scrollTop=e.scrollHeight});
   const wr=win.getBoundingClientRect(); const lim=Math.min(wr.bottom,innerHeight)+3;
   const cut=all.filter(e=>{const r=e.getBoundingClientRect();if(r.width<2||r.height<2)return false;const s=getComputedStyle(e);if(s.position==='fixed'||s.visibility==='hidden'||s.display==='none')return false;
     if(e.closest('[hidden],.pg-track,.ln-row,.ob-mini,svg'))return false; return r.bottom>lim});
   // only report if element is visible content (has text or is control)
   out.cut=cut.filter(e=>/^(BUTTON|INPUT|A|SELECT|TEXTAREA|P|H1|H2|H3|LABEL|LI|SPAN|DIV)$/.test(e.tagName)&&((e.innerText||'').trim()||/INPUT|BUTTON|SELECT|TEXTAREA/.test(e.tagName))&&!e.querySelector('*')).slice(0,3).map(e=>e.tagName+':'+(e.innerText||e.id||e.className).toString().slice(0,25));
   out.scrollers=sc.length; out.sx=document.documentElement.scrollWidth>innerWidth+2;
   const kids=all.filter(e=>{const r=e.getBoundingClientRect();return r.width>2&&r.height>2&&r.bottom<=lim&&r.right>WR.right+3&&!e.closest('.pg-track,.ln-row,svg,.ob-mini')});
   out.hcut=kids.length;
   return out;});
  if(r.nowin||!r.fit||!r.tb&&!mob||r.cut.length||r.sx||r.hcut>0){res.push(id+':'+JSON.stringify(r));bad++}
  await p.evaluate(()=>document.querySelectorAll('.window .w-close').forEach(c=>c.click())); await wait(150);
 }
 console.log(m,ids.length,'apps; issues:',JSON.stringify(res),'errs',JSON.stringify(errs.slice(0,3)));
 await p.close();}
await b.close(); console.log('BAD',bad); process.exit(bad?1:0);
