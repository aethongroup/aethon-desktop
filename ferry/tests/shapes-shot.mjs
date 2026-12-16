import { spawn } from 'node:child_process';
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
import { DIRS } from './directions-data.mjs';

const ROOT='/home/sandbox/aethon/ferry', PORT=8805, BASE='http://127.0.0.1:'+PORT;
const OUT='/downloads/ferry-shapes';
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
fs.mkdirSync(OUT,{recursive:true});
const small='/tmp/dir-sample.bin';
if(!fs.existsSync(small)) fs.writeFileSync(small, Buffer.alloc(240*1024, 3));
const DATA='/tmp/ferry-dirs'; fs.rmSync(DATA,{recursive:true,force:true}); fs.mkdirSync(DATA,{recursive:true});
const srv=spawn(process.execPath,[ROOT+'/engine/node/ferry-server.js','--port',String(PORT),'--bind','127.0.0.1','--data',DATA],{stdio:'ignore'});
for(let i=0;i<80;i++){try{const r=await fetch(BASE+'/api/health');if(r.ok)break;}catch(e){}await wait(100);}
const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-gpu','--lang=ar']});
const page=await br.newPage();
await page.setViewport({width:390,height:844,deviceScaleFactor:3,isMobile:true,hasTouch:true});
const errs=[]; page.on('pageerror',e=>errs.push(String(e)));
await page.goto(BASE+'/?lang=ar&mode=dark',{waitUntil:'domcontentloaded'});
await page.waitForSelector('.mx',{timeout:15000}); await wait(2000);
// one real transfer so the device row and a finished row are real content, not a mock
const inp=await page.$('#inFiles'); await inp.uploadFile(small);
for(let i=0;i<40;i++){await wait(300); if(await page.evaluate(()=>!!document.querySelector('.mx-row.is-device'))) break;}
await wait(800);
await page.evaluate(()=>{const s=document.createElement('style');s.id='dirstyle';document.head.appendChild(s);});
const setTheme=(t)=>page.evaluate((t)=>{
  const h=document.documentElement;
  h.setAttribute('data-theme',t); h.setAttribute('data-mode',t);
  h.className='theme-'+t; h.setAttribute('dir','rtl'); h.setAttribute('lang','ar');
},t);
for(const d of DIRS){
  await page.evaluate((css)=>{document.getElementById('dirstyle').textContent=css;}, d.css);
  for(const t of ['dark','light']){
    await setTheme(t); await wait(500);
    await page.screenshot({path:OUT+'/shape-'+String(d.n).padStart(2,'0')+'-'+t+'.png',type:'png'});
  }
  console.log('rendered', d.n, d.name);
}
console.log('errors', JSON.stringify(errs.slice(0,5)));
await br.close(); srv.kill();
