import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
const srv=spawn('python3',['-m','http.server','8899','--directory','public'],{stdio:'ignore'}); await wait(900);
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',userDataDir:'/tmp/dk-'+Date.now(),args:['--no-sandbox','--disable-gpu']});
for (const [theme,wall,name] of [['emerald','dune','desk-win'],['frost','dune','desk-win-light']]) {
  const d=await b.newPage();
  await d.setViewport({width:1280,height:720,deviceScaleFactor:1}); await d.setCacheEnabled(false);
  await d.evaluateOnNewDocument((th,wl)=>{localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.wallpaper',JSON.stringify(wl));localStorage.setItem('omni.theme',JSON.stringify(th));},theme,wall);
  await d.goto('http://localhost:8899/?cb='+Date.now(),{waitUntil:'domcontentloaded'}).catch(()=>{}); await wait(2700);
  const info=await d.evaluate(()=>{
    const icons=[...document.querySelectorAll('.app-icon')];
    const el=icons.find(e=>/Settings/i.test(e.textContent||''));
    const r=el&&el.getBoundingClientRect();
    return {count:icons.length, at:r?{x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}:null, ui:document.body.dataset.ui, wall:document.body.dataset.wallpaper};
  });
  console.log(name, JSON.stringify(info));
  if(info.at){ await d.mouse.click(info.at.x,info.at.y); await wait(2800); }
  const st=await d.evaluate(()=>{const w=document.querySelector('.window'); if(!w) return null; const c=getComputedStyle(w); const r=w.getBoundingClientRect();
    return {bg:c.backgroundColor, bf:c.backdropFilter, rect:[Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)]};});
  console.log(name,'window', JSON.stringify(st));
  await d.screenshot({path:'/downloads/glass/'+name+'.png'});
  await d.close();
}
await b.close(); srv.kill();
