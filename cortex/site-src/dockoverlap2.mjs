// v5.147: fail on overlap, not on a scroll number. At rest and at max scroll, nothing visible inside
// #screen may reach past the dock's top edge, and the scroller's own box must end above it.
import puppeteer from 'puppeteer-core';
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const BASE=process.env.BASE||'http://localhost:8899';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});

async function at(W,H,lang){
  const p=await b.newPage();
  await p.setUserAgent(UA);
  await p.setViewport({width:W,height:H,isMobile:true,hasTouch:true,deviceScaleFactor:2});
  await p.evaluateOnNewDocument(l=>{localStorage.setItem('omni.lang',l);localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');},lang);
  await p.goto(BASE+'/?lang='+lang+'&cb='+Date.now(),{waitUntil:'networkidle2',timeout:45000});
  await wait(2200);
  const probe=()=>p.evaluate(()=>{
    const sc=document.getElementById('screen'); const dock=document.querySelector('.os-dock');
    const r=sc.getBoundingClientRect(); const d=dock?dock.getBoundingClientRect():null;
    const band=Math.min(r.bottom, innerHeight);
    let worst=null, over=[], cut=[];
    for(const el of sc.querySelectorAll('*')){
      const b=el.getBoundingClientRect();
      if(b.width<2||b.height<2) continue;
      if(b.top>=band-0.5) continue;                 // not visible inside the scroller
      const txt=(el.textContent||'').trim(); if(!txt) continue;
      if([...el.children].some(c=>c.textContent.trim())) continue;
      if(worst===null||b.bottom>worst) worst=Math.round(b.bottom);
      // overlap means the element's own box crosses the dock AND is not clipped by the scroller first
      const clippedAt=Math.min(r.bottom,b.bottom);
      if(d && b.top<r.bottom-0.5 && b.top<d.top && b.bottom>d.top+0.5 && r.bottom>d.top+0.5) over.push({txt:txt.slice(0,20),bottom:Math.round(b.bottom),dockTop:Math.round(d.top)});
      if(b.bottom>r.bottom+0.5 && b.top<r.bottom-0.5) cut.push({txt:txt.slice(0,18),bottom:Math.round(b.bottom),clip:Math.round(r.bottom)});
    }
    return {scrollTop:Math.round(sc.scrollTop),scrollMax:Math.round(sc.scrollHeight-sc.clientHeight),
      screenBottom:Math.round(r.bottom),dockTop:d?Math.round(d.top):null,dockBottom:d?Math.round(d.bottom):null,
      lowestVisibleTextBottom:worst,gap:(d&&worst!==null)?Math.round(d.top-worst):null,overlaps:over.slice(0,5),cutAtScrollEdge:cut.length,cutSample:cut.slice(0,3)};
  });
  const rest=await probe();
  await p.screenshot({path:`/tmp/fade-${W}-${lang}.png`});
  await p.evaluate(()=>{const s=document.getElementById('screen');s.scrollTop=s.scrollHeight;});
  await wait(400);
  const max=await probe();
  console.log(`${W}x${H} ${lang} rest ${JSON.stringify(rest)}`);
  console.log(`${W}x${H} ${lang} max  ${JSON.stringify(max)}`);
  await p.screenshot({path:`/tmp/dock-${W}-${lang}.png`});
  await p.close();
}
for(const [W,H] of [[360,780],[390,844],[576,900]]){ await at(W,H,'en'); }
await b.close();
