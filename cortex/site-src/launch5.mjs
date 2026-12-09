import puppeteer from 'puppeteer-core';
import fs from 'fs';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const seed=s=>`(()=>{localStorage.clear();sessionStorage.clear();localStorage.setItem('omni.lang','"en"');localStorage.setItem('omni.welcome','1');${s}sessionStorage.setItem('omni.unlocked','1')})()`;
async function run(tag, appMode, w, h, url){
  const args=['--no-sandbox','--disable-gpu']; if(appMode) args.push('--app='+url+'/manifest.webmanifest');
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args});
  if(appMode) await wait(1000);
  const p=(await b.pages())[0];
  await p.setUserAgent(UA); await p.setViewport({width:w,height:h,isMobile:true,hasTouch:true,deviceScaleFactor:2});
  await p.goto(url+'/manifest.webmanifest',{waitUntil:'domcontentloaded'});
  await p.evaluate(seed(''));
  const cdp=await p.createCDPSession(); const frames=[]; let t0;
  await cdp.send('Page.enable');
  cdp.on('Page.screencastFrame',async ev=>{frames.push({t:Date.now()-t0,data:ev.data});try{await cdp.send('Page.screencastFrameAck',{sessionId:ev.sessionId})}catch(e){}});
  await cdp.send('Page.startScreencast',{format:'jpeg',quality:85,maxWidth:w,maxHeight:h,everyNthFrame:1});
  t0=Date.now(); p.goto(url+'/?cb='+tag,{waitUntil:'domcontentloaded'}).catch(()=>{});
  const marks=[];
  for(let i=0;i<34;i++){
    await wait(90);
    try{marks.push({t:Date.now()-t0,...await p.evaluate(()=>{
      const ov=document.querySelector('[data-cortex-open],[data-aethon-splash]');
      const img=ov?ov.querySelector('img'):null; const r=img?img.getBoundingClientRect():null;
      return {ov:!!ov, mark:r?[Math.round(r.width),Math.round(r.height)]:null,
        root:(()=>{const e=document.getElementById('root');return e?(e.hidden?'hidden':'shown'):'none'})(),
        txt:(document.body.innerText||'').replace(/\s+/g,' ').slice(0,30)};
    })});}catch(e){}
  }
  await cdp.send('Page.stopScreencast').catch(()=>{});
  frames.forEach((f,i)=>fs.writeFileSync(`/downloads/o-${tag}-${String(i).padStart(2,'0')}.jpg`,Buffer.from(f.data,'base64')));
  const uniq=[];let last=null;
  for(const m of marks){const k=JSON.stringify([m.ov,m.root,m.mark]);if(k!==last){uniq.push(m);last=k}}
  console.log(`== ${tag} ${w}x${h} frames=${frames.length}`);
  uniq.forEach(m=>console.log(`  ${String(m.t).padStart(4)}ms overlay=${m.ov?'YES':'no '} mark=${m.mark?m.mark.join('x'):'-'} app=${m.root} | ${m.txt}`));
  await b.close();
}
await run('tab',false,390,844,'http://127.0.0.1:8899');
await run('installed',true,390,844,'http://127.0.0.1:8899');
await run('land',false,844,390,'http://127.0.0.1:8899');
