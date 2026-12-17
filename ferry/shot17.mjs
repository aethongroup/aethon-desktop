import { spawn } from 'node:child_process';
import puppeteer from 'puppeteer-core';
const ROOT='/home/sandbox/aethon/ferry', PORT=8817, BASE='http://127.0.0.1:'+PORT;
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
const srv=spawn(process.execPath,[ROOT+'/engine/node/ferry-server.js','--port',String(PORT),'--bind','127.0.0.1','--data','/tmp/ferry-rel'],{stdio:'ignore'});
for(let i=0;i<80;i++){try{const r=await fetch(BASE+'/api/health');if(r.ok)break;}catch(e){}await wait(100);}
const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-gpu','--lang=ar']});
const p=await br.newPage();
await p.setViewport({width:390,height:844,deviceScaleFactor:3,isMobile:true,hasTouch:true});
const errs=[]; p.on('pageerror',e=>errs.push(String(e)));
await p.goto(BASE+'/?lang=ar&mode=dark',{waitUntil:'domcontentloaded'});
await p.waitForSelector('.mx',{timeout:15000}); await wait(2000);
const info=await p.evaluate(()=>{
  const g=(s)=>{const e=document.querySelector(s);return e?e.textContent.trim():null;};
  const rows=[...document.querySelectorAll('.mx-glass .mx-row')].map(r=>r.textContent.replace(/\s+/g,' ').trim());
  return {mode:window.FerryApp&&window.FerryApp.state.mode, style:document.documentElement.getAttribute('data-style'),
    lang:document.documentElement.lang, head:g('.mx-head'), rows, code:g('.mx-code'),
    bodyH:document.body.scrollHeight, winH:innerHeight, dir:getComputedStyle(document.body).direction};
});
await p.screenshot({path:'/downloads/ferry-modes/send-dark-ar.png',type:'png'});
console.log(JSON.stringify({info,errs},null,1));
await br.close(); srv.kill();
