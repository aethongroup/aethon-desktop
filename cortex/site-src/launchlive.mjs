import puppeteer from 'puppeteer-core';
import fs from 'fs';
const wait = ms => new Promise(r => setTimeout(r, ms));
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const seed={'omni.lang':'en','omni.welcome':'1','omni.theme':'emerald'};

async function capture(page, tag, url){
  const cdp = await page.createCDPSession();
  const frames=[]; let t0;
  await cdp.send('Page.enable');
  cdp.on('Page.screencastFrame', async ev=>{ frames.push({t:Date.now()-t0,data:ev.data});
    try{await cdp.send('Page.screencastFrameAck',{sessionId:ev.sessionId})}catch(e){} });
  await cdp.send('Page.startScreencast',{format:'jpeg',quality:85,maxWidth:412,maxHeight:915,everyNthFrame:1});
  t0=Date.now();
  page.goto(url,{waitUntil:'domcontentloaded'}).catch(()=>{});
  const marks=[];
  for(let i=0;i<30;i++){
    await wait(100);
    try{ marks.push({t:Date.now()-t0, ...await page.evaluate(()=>({
      launch: document.documentElement.dataset.launch||'-',
      splash: !!document.querySelector('[data-aethon-splash]'),
      root: (()=>{const r=document.getElementById('root');return r?(r.hidden?'hidden':'shown'):'none'})(),
      bg: getComputedStyle(document.body).backgroundColor,
      txt: (document.body.innerText||'').replace(/\s+/g,' ').slice(0,40)
    }))}); }catch(e){}
  }
  await cdp.send('Page.stopScreencast').catch(()=>{});
  frames.forEach((f,i)=>fs.writeFileSync(`/downloads/live-${tag}-${String(i).padStart(2,'0')}.jpg`,Buffer.from(f.data,'base64')));
  const uniq=[]; let last=null;
  for(const m of marks){const k=JSON.stringify([m.launch,m.splash,m.root,m.bg]);if(k!==last){uniq.push(m);last=k}}
  console.log(`== ${tag}  frames=${frames.length}  launch-mode=${marks[0]&&marks[0].launch}`);
  uniq.forEach(m=>console.log(`  ${String(m.t).padStart(4)}ms launch=${m.launch} splashOverlay=${m.splash?'YES':'no '} app=${m.root} bg=${m.bg} | ${m.txt}`));
}

// A: plain browser tab
{
  const b = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-gpu']});
  const p = await b.newPage();
  await p.setUserAgent(UA); await p.setViewport({width:412,height:915,isMobile:true,hasTouch:true,deviceScaleFactor:2});
  await p.goto('https://cortex-datum.pages.dev/manifest.webmanifest',{waitUntil:'domcontentloaded'});
  await p.evaluate(s=>{localStorage.clear();sessionStorage.clear();for(const k in s)localStorage.setItem(k,s[k]);sessionStorage.setItem('omni.unlocked','1')},seed);
  await capture(p,'tab','https://cortex-datum.pages.dev/?cb=l2tab');
  await b.close();
}
// B: installed-app context (app window -> display-mode: standalone, as Android shows its own splash first)
{
  const b = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-gpu','--app=https://cortex-datum.pages.dev/manifest.webmanifest']});
  await wait(1200);
  const p = (await b.pages())[0];
  await p.setUserAgent(UA); await p.setViewport({width:412,height:915,isMobile:true,hasTouch:true,deviceScaleFactor:2});
  await p.goto('https://cortex-datum.pages.dev/manifest.webmanifest',{waitUntil:'domcontentloaded'});
  await p.evaluate(s=>{localStorage.clear();sessionStorage.clear();for(const k in s)localStorage.setItem(k,s[k]);sessionStorage.setItem('omni.unlocked','1')},seed);
  await capture(p,'app','https://cortex-datum.pages.dev/?cb=l2app');
  await b.close();
}
