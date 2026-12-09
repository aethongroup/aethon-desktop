import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox']});
const p=await b.newPage(); const errs=[];
p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,140));});
p.on('pageerror',e=>errs.push('PAGEERROR '+e.message.slice(0,140)));
await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
await p.goto('http://localhost:8899/?cb='+Date.now(),{waitUntil:'domcontentloaded'});
for (const ms of [1000,3000,6000,10000]) {
  await new Promise(r=>setTimeout(r,ms===1000?1000:ms-((ms===3000)?1000:(ms===6000?3000:6000))));
  const s=await p.evaluate(()=>{const boot=document.getElementById('cortexboot');const root=document.getElementById('root')||document.querySelector('#app');
    return {boot:!!boot, bootOpacity:boot?getComputedStyle(boot).opacity:null, rootChildren:root?root.children.length:0, bodyChildren:document.body.children.length, text:(document.body.innerText||'').replace(/\s+/g,' ').slice(0,70)};});
  console.log(ms+'ms',JSON.stringify(s));
}
console.log('errors:',errs.slice(0,4));
await b.close();
