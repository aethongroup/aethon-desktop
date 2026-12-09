import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
const srv=spawn('python3',['-m','http.server','8899','--directory','public'],{stdio:'ignore'}); await wait(800);
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',userDataDir:'/tmp/sc-'+Date.now(),args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage(); await p.setUserAgent(UA);
await p.setViewport({width:390,height:842,isMobile:true,hasTouch:true,deviceScaleFactor:2}); await p.setCacheEnabled(false);
await p.evaluateOnNewDocument(()=>{localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');});
await p.goto('http://localhost:8899/?lang=ar&cb='+Date.now(),{waitUntil:'domcontentloaded'}).catch(()=>{}); await wait(2900);
const r=await p.evaluate(()=>{
  const sc=document.querySelector('#screen'); const cs=sc?getComputedStyle(sc):null;
  const last=[...document.querySelectorAll('.os-grid .app-icon')].pop();
  const lb=last.getBoundingClientRect(); const legal=document.querySelector('.os-legal');
  return {screenOverflow:cs?cs.overflowY:null, screenScrollH:sc?sc.scrollHeight:null, screenClientH:sc?sc.clientHeight:null,
    lastIconBottom:Math.round(lb.bottom), lastIconX:Math.round(lb.x), lastIconW:Math.round(lb.width), viewH:innerHeight,
    legalBottom: legal?Math.round(legal.getBoundingClientRect().bottom):null};
});
console.log(JSON.stringify(r));
await b.close(); srv.kill();
