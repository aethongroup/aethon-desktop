import puppeteer from 'puppeteer-core';
import sharp from '/tmp/cf/node_modules/sharp/lib/index.js';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
const BASE='http://localhost:8899', CHROME='/usr/bin/google-chrome';
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
const server=spawn('python3',['-m','http.server','8899','--directory','public'],{stdio:'ignore'}); await wait(900);
const browser=await puppeteer.launch({executablePath:CHROME,headless:'new',userDataDir:'/tmp/dump-'+Date.now(),args:['--no-sandbox','--disable-gpu']});
const page=await browser.newPage();
await page.setUserAgent(UA); await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2});
await page.setCacheEnabled(false);
await page.evaluateOnNewDocument(()=>{localStorage.setItem('omni.lang','en');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');console.log('[probe] origin '+performance.timeOrigin);});
const msgs=[]; page.on('console',m=>msgs.push(m.text()));
const cdp=await page.createCDPSession();
const frames=[];
cdp.on('Page.screencastFrame',async f=>{frames.push({ts:f.metadata.timestamp*1000,data:Buffer.from(f.data,'base64')});try{await cdp.send('Page.screencastFrameAck',{sessionId:f.sessionId});}catch{}});
await cdp.send('Page.startScreencast',{format:'png',maxWidth:390,maxHeight:844,everyNthFrame:1});
await page.goto(BASE+'/?cb='+Date.now(),{waitUntil:'domcontentloaded',timeout:90000}).catch(()=>{});
await wait(3500);
try{await cdp.send('Page.stopScreencast');}catch{}
await browser.close(); server.kill();
const origin=+ (msgs.map(t=>t.match(/^\[probe\] origin ([\d.]+)/)).find(Boolean)||[0,0])[1];
let i=0;
for(const f of frames){ const t=Math.round(f.ts-origin); if(t>500&&t<1400){ const p=`/downloads/opening-px/f${String(t).padStart(4,'0')}.png`; fs.writeFileSync(p,f.data); i++; } }
console.log('saved',i,'frames'); console.log(msgs.filter(m=>m.includes('[cortex]')).join(' | '));
