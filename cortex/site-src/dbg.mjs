import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
const p = await b.newPage(); await p.setViewport({width:1280,height:720});
await p.goto('http://localhost:8765/?desktop=carousel',{waitUntil:'networkidle0'}); await new Promise(r=>setTimeout(r,1200));
console.log(await p.evaluate(()=>{const e=document.querySelector('.cr-bar');const c=getComputedStyle(e);return e.children.length+' '+e.outerHTML.slice(0,300)+' '+c.display+' '+c.position+' '+JSON.stringify(e.getBoundingClientRect())}));
await b.close();
