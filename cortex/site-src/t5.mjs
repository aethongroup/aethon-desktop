import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
const p = await b.newPage(); await p.setViewport({width:390,height:800,deviceScaleFactor:1}); const e=[]; p.on('pageerror',x=>e.push(x.message));
await p.goto('http://localhost:8765/',{waitUntil:'networkidle0'});
await p.evaluate(()=>{const s=(k,v)=>localStorage.setItem('omni.'+k,JSON.stringify(v)); s('homeScroll','pages'); s('pageEffect','cube'); s('pageWall','perpage'); s('pinSites',[{url:'https://youm7.com',name:'Youm7'},{url:'https://github.com',name:'GitHub'},{url:'https://kooora.com',name:'Kooora'},{url:'https://noon.com',name:'Noon'},{url:'https://jumia.com.eg',name:'Jumia'},{url:'https://reddit.com',name:'Reddit'},{url:'https://x.com',name:'X'},{url:'https://bbc.com',name:'BBC'},{url:'https://imdb.com',name:'IMDb'},{url:'https://quran.com',name:'Quran'},{url:'https://wikipedia.org',name:'Wiki'}]);});
await p.reload({waitUntil:'networkidle0'}); await new Promise(r=>setTimeout(r,1200));
console.log(await p.evaluate(()=>[document.querySelectorAll('.pg-page').length,[...document.querySelectorAll('.pg-page')].map(x=>x.querySelectorAll('.app-icon').length)]));
await p.screenshot({path:'/downloads/omniverse/pg1.png'});
await p.evaluate(()=>{const t=document.querySelector('.pg-track'); t.scrollTo({left:t.clientWidth*0.45}); });
await new Promise(r=>setTimeout(r,300)); await p.screenshot({path:'/downloads/omniverse/pg-mid.png'});
await p.evaluate(()=>{const t=document.querySelector('.pg-track'); t.scrollTo({left:t.clientWidth,behavior:'instant'}); });
await new Promise(r=>setTimeout(r,1200)); await p.screenshot({path:'/downloads/omniverse/pg2.png'});
console.log(await p.evaluate(()=>document.getElementById('wp').style.background.slice(0,60)), e);
for (const fx of ['fade','zoom','cards','wave']) { await p.evaluate(fx=>{localStorage.setItem('omni.pageEffect',JSON.stringify(fx));},fx); await p.reload({waitUntil:'networkidle0'}); await new Promise(r=>setTimeout(r,800)); await p.evaluate(()=>{const t=document.querySelector('.pg-track'); t.scrollTo({left:t.clientWidth*0.4,behavior:'instant'});}); await new Promise(r=>setTimeout(r,300)); }
console.log('fx errs', e);
await b.close();
