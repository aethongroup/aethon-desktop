import { spawn } from 'node:child_process';
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
import { DIRS3 } from './directions3-data.mjs';

const ROOT='/home/sandbox/aethon/ferry', PORT=8831, BASE='http://127.0.0.1:'+PORT;
const OUT='/downloads/ferry-treat';
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
fs.rmSync(OUT,{recursive:true,force:true}); fs.mkdirSync(OUT,{recursive:true});
const DATA='/tmp/ferry-treat'; fs.rmSync(DATA,{recursive:true,force:true}); fs.mkdirSync(DATA,{recursive:true});
const srv=spawn(process.execPath,[ROOT+'/engine/node/ferry-server.js','--port',String(PORT),'--bind','127.0.0.1','--data',DATA],{stdio:'ignore'});
for(let i=0;i<80;i++){try{const r=await fetch(BASE+'/api/health');if(r.ok)break;}catch(e){}await wait(100);}
const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-gpu','--lang=ar']});
const page=await br.newPage();
await page.setViewport({width:390,height:844,deviceScaleFactor:3,isMobile:true,hasTouch:true});
const errs=[]; page.on('pageerror',e=>errs.push(String(e)));
await page.goto(BASE+'/?lang=ar&mode=dark',{waitUntil:'domcontentloaded'});
await page.waitForSelector('.mx',{timeout:15000}); await wait(1500);
/* the screen he picked is the send step: the choice is made, then the code */
await page.click('[data-row="choose-send"]'); await wait(900);
await page.evaluate(()=>{const s=document.createElement('style');s.id='dirstyle';document.head.appendChild(s);});
const setTheme=(t)=>page.evaluate((t)=>{const h=document.documentElement;h.setAttribute('data-theme',t);h.setAttribute('data-mode',t);h.className='theme-'+t;h.setAttribute('dir','rtl');h.setAttribute('lang','ar');},t);
for(const d of DIRS3){
  await page.evaluate((css)=>{document.getElementById('dirstyle').textContent=css;}, d.css);
  for(const t of ['dark','light']){
    await setTheme(t); await wait(420);
    await page.screenshot({path:OUT+'/treat-'+String(d.n).padStart(2,'0')+'-'+t+'.png',type:'png'});
  }
  await setTheme('dark'); await wait(300);
  console.log('rendered', d.n, d.name);
}
console.log('errors', JSON.stringify(errs.slice(0,4)));
await br.close(); srv.kill();
