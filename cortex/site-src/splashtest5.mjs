import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',userDataDir:'/tmp/sp5-'+Date.now(),args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage();
await p.setViewport({width:1280,height:800,deviceScaleFactor:1});
const seen=[];
for(const run of [1,2]){
  await p.goto('http://localhost:8899/__splash-test.html?r='+run,{waitUntil:'domcontentloaded'});
  await wait(500);
  const st=await p.evaluate(()=>{const ls=[...document.querySelectorAll('div')].filter(d=>(getComputedStyle(d).backgroundImage||'').includes('url('));
    const store=localStorage.getItem('aethon_splash_i');
    return {layers:ls.length, store, clips:ls.filter(d=>d.style.clipPath&&d.style.clipPath!=='').length};});
  seen.push(st);
  if(run===1){ await p.screenshot({path:'/tmp/splash-default-500.png'}); await wait(400); await p.screenshot({path:'/tmp/splash-default-900.png'}); }
  await wait(2000);
}
console.log(JSON.stringify(seen));
await b.close();
