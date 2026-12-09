import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox']});
const p=await b.newPage(); await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
await p.goto('http://localhost:8899/?cb='+Math.random(),{waitUntil:'networkidle2'}); await new Promise(r=>setTimeout(r,1200));
await p.evaluate(()=>{const m=document.getElementById('lang-modal'); m.hidden=false;}); await new Promise(r=>setTimeout(r,1200));
const out=await p.evaluate(()=>{const items=[...document.querySelectorAll('.lm-item')]; const ko=items.find(i=>i.dataset.lang==='ko'); const nm=ko&&ko.querySelector('.lm-native');
 return {fam:nm?getComputedStyle(nm).fontFamily.slice(0,120):null, rootFont:getComputedStyle(document.documentElement).getPropertyValue('--font').slice(0,120), text:nm?nm.textContent:null, koWidth:nm?Math.round(nm.getBoundingClientRect().width):0};});
console.log(JSON.stringify(out));
await b.close();
