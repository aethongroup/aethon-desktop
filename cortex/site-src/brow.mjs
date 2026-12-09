import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
let f=[];const ok=(c,m)=>{if(!c)f.push(m)};
for(const lang of ['en','ar']){
 const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(String(e).slice(0,90)));
 await p.setViewport({width:412,height:860,isMobile:true,hasTouch:true});
 await p.evaluateOnNewDocument((l)=>{localStorage.clear();sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.lang',l);},lang);
 await p.goto('http://localhost:8765/#/app/browser',{waitUntil:'networkidle2'});await wait(2000);
 const q=(s)=>p.$eval(s,e=>e.value!==undefined&&e.tagName==='INPUT'?e.value:e.textContent);
 const nav=async(u)=>{await p.click('#b-addr',{clickCount:3});await p.type('#b-addr',u);await p.keyboard.press('Enter');await wait(700)};
 ok(await p.$('.b-tabs')!==null,'tabs bar');
 await nav('cortex://world');await wait(200);
 ok((await q('#b-addr')).startsWith('cortex://world'),'cortex nav not doubled: '+await q('#b-addr'));
 await nav('cortex://home');
 await p.click('#b-back');await wait(500);ok((await q('#b-addr')).startsWith('cortex://world'),'back');
 await p.click('#b-fwd');await wait(500);ok((await q('#b-addr'))==='cortex://home','forward '+await q('#b-addr'));
 await p.click('#b-bm');await wait(200);ok((await q('#b-bm')).includes('✓'),'bookmark on');
 await p.click('#b-tnew');await wait(500);ok((await p.$$('.b-tab')).length===2,'new tab');
 await p.click('#b-list');await wait(400);ok((await p.$$('[data-go]')).length>=1,'bookmark listed');
 await p.click('[data-tx="1"]');await wait(400);ok((await p.$$('.b-tab')).length===1,'close tab');
 await p.screenshot({path:`/tmp/brow-${lang}.png`});
 ok(!errs.length,'errors '+errs);
 console.log(lang,'done',errs);await p.close();}
console.log('FAILS',JSON.stringify(f));await b.close();
