import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
const p = await b.newPage(); await p.setViewport({width:360,height:780,deviceScaleFactor:1,isMobile:true,hasTouch:true});
await p.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
await p.evaluateOnNewDocument(()=>{ document.addEventListener('DOMContentLoaded',()=>{ window.__stop=true; }); });
await p.goto('http://localhost:8765/?x='+Date.now(),{waitUntil:'domcontentloaded'});
let i=0; for (const ms of [100,300,500,700,900,1100,1300]) { await p.evaluate((ms)=>{ document.getAnimations().forEach(a=>{ if(a.animationName==='s3in'||a.animationName==='s3sh'){ a.pause(); a.currentTime=ms; } }); const x=document.getElementById('boot'); if(x){x.style.transition='none'; x.classList.remove('done');} },ms); await new Promise(r=>setTimeout(r,60)); await p.screenshot({path:`/downloads/omniverse/rm-${i++}.png`,clip:{x:0,y:230,width:360,height:320}}); }
await b.close();
