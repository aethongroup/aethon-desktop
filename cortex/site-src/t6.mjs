import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
const p = await b.newPage(); await p.setViewport({width:390,height:800});
await p.goto('http://localhost:8765/',{waitUntil:'networkidle0'}); await new Promise(r=>setTimeout(r,3000));
console.log(await p.evaluate(()=>{let e=document.querySelector('.home.os'); const o=[]; while(e){const c=getComputedStyle(e); o.push(e.tagName+'.'+e.className+'#'+e.id+' '+c.display+' '+c.position); e=e.parentElement;} return o.join('\n')+'\n'+document.body.className+' '+document.body.dataset.ui+' '+document.querySelector('#screen').innerHTML.slice(0,200)}));
await b.close();
