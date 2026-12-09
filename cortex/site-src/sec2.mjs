import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-gpu'] });
async function run(native){
  const p = await b.newPage(); const err=[]; p.on('pageerror',x=>err.push(x.message));
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 13; PHP110) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36');
  await p.setViewport({width:390,height:800,isMobile:true,hasTouch:true});
  await p.evaluateOnNewDocument((native)=>{ localStorage.setItem('aethon_splash_i','0'); window.__xss=0; window.alert=()=>{window.__xss++}; if(native) window.OmniNative={version(){return '1'}}; },native);
  await p.setRequestInterception(true);
  p.on('request',r=>{ const u=r.url(); if(u.includes('omniverse-api')){ r.respond({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({ok:true,world:{name:'<img src=x onerror=alert(1)>W',slug:'x',owner:'bob',kind:'community',desc:'<script>alert(2)</script>"\'',address:'omni://world/bob/x',visits:1},worlds:[]})}); } else if(u.startsWith('https://example.test')) r.respond({status:200,contentType:'text/html',body:'<h1>ext</h1>'}); else r.continue(); });
  await p.goto('https://cortex-datum.pages.dev/',{waitUntil:'domcontentloaded'}); await wait(2500);
  await p.evaluate(()=>window.__omni.wm.openApp('browser')); await wait(800);
  const go=async(a)=>{ await p.evaluate((a)=>{const i=document.querySelector('#b-addr'); i.value=a; document.querySelector('#b-go').click();},a); await wait(1200); return p.evaluate(()=>({html:document.querySelector('#b-page').innerHTML.slice(0,400), img:document.querySelectorAll('#b-page img').length, script:document.querySelectorAll('#b-page script').length, iframe:document.querySelectorAll('#b-page iframe').length, xss:window.__xss, text:document.querySelector('#b-page').innerText.slice(0,200)})); };
  const out={};
  out.world=await go('omni://world/bob/x');
  out.imgaddr=await go('omni://<img src=x onerror=alert(3)>');
  out.js=await go('javascript:alert(4)');
  out.web=await go('https://example.test/');
  console.log(native?'NATIVE':'BROWSER', JSON.stringify(Object.fromEntries(Object.entries(out).map(([k,v])=>[k,{img:v.img,script:v.script,iframe:v.iframe,xss:v.xss,text:v.text.replace(/\n/g,' ').slice(0,110)}]))), JSON.stringify(err));
  await p.close();
}
await run(false); await run(true); await b.close();
