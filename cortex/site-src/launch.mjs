import puppeteer from 'puppeteer-core';
import fs from 'fs';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-gpu']});

async function run(tag, preset, standalone){
  const p = await b.newPage();
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
  await p.setViewport({width:412,height:915,isMobile:true,hasTouch:true,deviceScaleFactor:2});
  await p.goto('http://127.0.0.1:8899/manifest.webmanifest',{waitUntil:'domcontentloaded'});
  await p.evaluate(pr=>{localStorage.clear();sessionStorage.clear();
    for(const k in pr){ if(k==='__unlocked') continue; localStorage.setItem(k,pr[k]); }
    if(pr.__unlocked) sessionStorage.setItem('omni.unlocked','1');},preset);
  const cdp = await p.createCDPSession();
  if(standalone) await cdp.send('Emulation.setEmulatedMedia',{features:[{name:'display-mode',value:'standalone'}]});
  const frames=[]; let t0=Date.now();
  await cdp.send('Page.enable');
  cdp.on('Page.screencastFrame', async ev=>{ frames.push({ts:ev.metadata.timestamp, data:ev.data, t:Date.now()-t0});
    try{await cdp.send('Page.screencastFrameAck',{sessionId:ev.sessionId})}catch(e){} });
  await cdp.send('Page.startScreencast',{format:'jpeg',quality:80,maxWidth:412,maxHeight:915,everyNthFrame:1});
  t0=Date.now();
  p.goto('http://127.0.0.1:8899/?cb='+tag,{waitUntil:'domcontentloaded'}).catch(()=>{});
  const marks=[];
  for(let i=0;i<28;i++){
    await wait(100);
    try{ const st = await p.evaluate(()=>({
      splash: !!document.querySelector('[data-aethon-splash]'),
      root: (()=>{const r=document.getElementById('root');return r? (r.hidden?'hidden':'shown'):'none'})(),
      bg: getComputedStyle(document.body).backgroundColor,
      dm: matchMedia('(display-mode: standalone)').matches,
      firstText: (document.body.innerText||'').replace(/\s+/g,' ').slice(0,50)
    })); marks.push({t:Date.now()-t0,...st}); }catch(e){}
  }
  await cdp.send('Page.stopScreencast').catch(()=>{});
  frames.forEach((f,i)=>fs.writeFileSync(`/downloads/launch-${tag}-${String(i).padStart(2,'0')}.jpg`,Buffer.from(f.data,'base64')));
  const uniq=[]; let last=null;
  for(const m of marks){ const k=JSON.stringify([m.splash,m.root,m.bg,m.firstText]); if(k!==last){uniq.push(m);last=k;} }
  console.log('== '+tag+' frames='+frames.length+' standalone='+(marks[0]&&marks[0].dm));
  uniq.forEach(m=>console.log(`${String(m.t).padStart(4)} splash=${m.splash?'Y':'n'} root=${m.root} bg=${m.bg} | ${m.firstText}`));
  await p.close();
}
await run('fresh',{},false);
await run('returning',{'omni.lang':'en','omni.welcome':'1','omni.theme':'emerald','__unlocked':true},false);
await run('standalone',{'omni.lang':'en','omni.welcome':'1','omni.theme':'emerald','__unlocked':true},true);
await b.close();
