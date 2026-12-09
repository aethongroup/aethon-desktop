import puppeteer from 'puppeteer-core';
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const BASE=process.env.BASE||'http://localhost:8899';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function one(name,delay,mode,lang='en'){
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',userDataDir:'/tmp/p11-'+name+'-'+Date.now(),args:['--no-sandbox','--disable-gpu']});
  const p=await b.newPage();
  await p.setUserAgent(UA);
  await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2});
  await p.evaluateOnNewDocument((lang)=>{localStorage.setItem('omni.lang',lang);localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');},lang);
  await p.setCacheEnabled(false);
  await p.setRequestInterception(true);
  p.on('request',async r=>{ if(r.url().includes('/app.js')) await wait(delay); r.continue().catch(()=>{}); });
  const nav=p.goto(BASE+'/?lang='+lang+'&cb='+Date.now(),{waitUntil:'domcontentloaded',timeout:60000}).catch(()=>{});
  let st=null;
  for(let i=0;i<80;i++){
    try{ st=await p.evaluate(async(mode)=>{
      const now=()=>performance.now();
      const o0=document.getElementById('cortexopen');
      const hidden=()=>{const o=document.getElementById('cortexopen');if(!o)return true;const cs=getComputedStyle(o);return cs.visibility==='hidden'||+cs.opacity===0;};
      const chrome=()=>{const r=document.getElementById('root');if(!r||r.hidden)return false;const s=document.getElementById('screen');if(!s)return false;for(const c of s.children){const b=c.getBoundingClientRect();if(b.width>0&&b.height>0)return true;}return false;};
      if(mode==='mark'){ while(now()<1200) await new Promise(r=>setTimeout(r,20)); }
      else { const t=now(); while(!hidden()&&now()-t<9000) await new Promise(r=>setTimeout(r,20)); }
      const o=document.getElementById('cortexopen');
      return {at:Math.round(now()),overlay:!!o,op:o?getComputedStyle(o).opacity:null,vis:o?getComputedStyle(o).visibility:null,hidden:hidden(),chrome:chrome()};
    },mode); break; }catch(e){ if(i===79) throw e; await wait(80); }
  }
  await p.screenshot({path:`/tmp/op11-${name}.png`});
  const after=await p.evaluate(()=>({at:Math.round(performance.now())}));
  console.log(name,'delay='+delay,mode,JSON.stringify(st),'shot',st.at,'-',after.at);
  await nav; await b.close();
}
await one('gone-live-en','0','gone');
await one('gone-live-ar','0','gone','ar');

await b.close();
