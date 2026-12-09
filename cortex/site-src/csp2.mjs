import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage();const v=[];
p.on('console',m=>{const x=m.text();if(/Content Security Policy|Refused to/i.test(x))v.push(x.slice(0,160))});p.on('pageerror',e=>v.push('PAGE '+String(e).slice(0,100)));
await p.setViewport({width:412,height:860,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(()=>{sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');});
await p.goto('http://localhost:8765/',{waitUntil:'networkidle2'});await p.waitForFunction(()=>window.__omni&&window.__omni.APPS,{timeout:30000});await wait(2500);
const ids=await p.evaluate(()=>Object.keys(window.__omni.APPS));
for(const id of ids){await p.evaluate(i=>{location.hash='#/app/'+i},id);await wait(700);await p.evaluate(()=>{location.hash='#/'});await wait(200);}
// theme persisted (inline bootstrap script) + signin modal + exit sheets
await p.evaluate(()=>{window.AethonAuth&&window.AethonAuth.open&&window.AethonAuth.open()});await wait(500);
const th=await p.evaluate(()=>!!document.querySelector('.aeth-m'));
console.log('apps',ids.length,'violations',v.length,JSON.stringify(v.slice(0,5)),'signin modal',th);await b.close();
