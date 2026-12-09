import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const U='https://cortex-datum.pages.dev';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2});
const errs=[]; p.on('pageerror',e=>errs.push('pageerror: '+e.message.slice(0,90))); p.on('console',m=>{if(m.type()==='error')errs.push('console: '+m.text().slice(0,90))});
const log=(k,v)=>console.log(k+': '+v);
await p.goto(U+'/manifest.webmanifest',{waitUntil:'domcontentloaded'});
await p.evaluate(()=>{localStorage.clear();sessionStorage.clear();localStorage.setItem('omni.lang','"en"');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1')});
await p.goto(U+'/?cb=session3',{waitUntil:'networkidle2'}); await wait(3200);

await p.evaluate(()=>window.__omni.wm.openApp('settings')); await wait(1200);
log('theme.change',await p.evaluate(async()=>{
  const w=document.querySelector('.window');
  const chip=[...w.querySelectorAll('button.chip')].find(b=>/Royal Gold/i.test(b.textContent));
  if(!chip) return 'chip missing';
  chip.click(); await new Promise(r=>setTimeout(r,900));
  return document.body.dataset.theme+' accent '+getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
}));
await p.screenshot({path:'/downloads/sess3-theme.png'});
await p.reload({waitUntil:'networkidle2'}); await wait(2600);
log('theme.persist',await p.evaluate(()=>document.body.dataset.theme));

await p.evaluate(()=>window.__omni.wm.openApp('files')); await wait(1000);
log('files.newfolder',await p.evaluate(async()=>{
  const w=document.querySelector('.window');
  const btn=[...w.querySelectorAll('button.ghost.small')].find(b=>/New folder/i.test(b.textContent));
  if(!btn) return 'no button'; btn.click(); await new Promise(r=>setTimeout(r,700));
  const inp=[...w.querySelectorAll('input')].filter(i=>i.offsetParent);
  const inp2=inp[inp.length-1];
  if(inp2){inp2.focus();inp2.value='TENMIN';inp2.dispatchEvent(new Event('input',{bubbles:true}));inp2.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));}
  await new Promise(r=>setTimeout(r,900));
  return w.innerText.replace(/\s+/g,' ').slice(0,120);
}));
await p.reload({waitUntil:'networkidle2'}); await wait(2600);
log('files.persist',await p.evaluate(()=>{window.__omni.wm.openApp('files');return new Promise(res=>setTimeout(()=>res(document.getElementById('screen').innerText.includes('TENMIN')?'persists':'LOST'),1000))}));

await p.evaluate(()=>{document.querySelectorAll('.window').forEach(w=>w.remove());window.__omni.wm.openApp('store')}); await wait(1200);
log('store.install',await p.evaluate(async()=>{
  const w=document.querySelector('.window');
  const btn=[...w.querySelectorAll('button')].find(b=>/^install$/i.test(b.textContent.trim()));
  if(!btn) return 'no install button; buttons: '+[...w.querySelectorAll('button')].slice(0,8).map(b=>b.textContent.trim().slice(0,14)).join(',');
  btn.click(); await new Promise(r=>setTimeout(r,1200));
  return 'after install: '+w.innerText.replace(/\s+/g,' ').slice(0,90);
}));
await p.screenshot({path:'/downloads/sess3-store.png'});
log('errors',errs.length+' '+errs.slice(0,4).join(' | '));
await b.close();
