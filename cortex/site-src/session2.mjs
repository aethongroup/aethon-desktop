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
await p.goto(U+'/?cb=session2',{waitUntil:'networkidle2'}); await wait(3200);

// theme
await p.evaluate(()=>window.__omni.wm.openApp('settings')); await wait(1200);
let r=await p.evaluate(async()=>{
  const w=document.querySelector('.window');
  const btn=[...w.querySelectorAll('*')].find(e=>e.children.length===0&&/^Gold$/i.test((e.textContent||'').trim()));
  if(!btn) return 'no Gold control';
  (btn.closest('button')||btn).click();
  await new Promise(r=>setTimeout(r,800));
  return 'theme now '+document.body.dataset.theme+' / accent '+getComputedStyle(document.documentElement).getPropertyValue('--accent');
});
log('theme',r);
await p.screenshot({path:'/downloads/sess2-gold.png'});

// language -> Arabic
r=await p.evaluate(async()=>{
  const btn=document.getElementById('tb-lang'); if(!btn) return 'no lang button';
  btn.click(); await new Promise(r=>setTimeout(r,500));
  const m=document.getElementById('lang-modal');
  const opt=[...m.querySelectorAll('*')].find(e=>e.children.length===0&&/العربية|Arabic/i.test(e.textContent||''));
  if(!opt) return 'no Arabic option';
  (opt.closest('button,[role=button],li')||opt).click();
  await new Promise(r=>setTimeout(r,1200));
  return 'lang='+document.documentElement.lang+' dir='+document.documentElement.dir;
});
log('language',r);
await p.screenshot({path:'/downloads/sess2-ar.png'});
await p.reload({waitUntil:'networkidle2'}); await wait(2600);
log('after reload',await p.evaluate(()=>'theme='+document.body.dataset.theme+' lang='+document.documentElement.lang+' dir='+document.documentElement.dir));

// files: new folder + note, then reload
await p.evaluate(()=>{document.querySelectorAll('.window').forEach(w=>w.remove());window.__omni.wm.openApp('files')}); await wait(1000);
r=await p.evaluate(async()=>{
  const w=document.querySelector('.window');
  const mk=[...w.querySelectorAll('button')].find(b=>/new folder/i.test(b.textContent));
  if(!mk) return 'no new folder';
  mk.click(); await new Promise(r=>setTimeout(r,600));
  const inp=w.querySelector('input'); if(inp){inp.value='TENMIN';inp.dispatchEvent(new Event('input',{bubbles:true}));
    const ok=[...w.querySelectorAll('button')].find(b=>/create|ok|save|add/i.test(b.textContent)); if(ok)ok.click();}
  await new Promise(r=>setTimeout(r,700));
  return 'folders text: '+w.innerText.replace(/\s+/g,' ').slice(0,120);
});
log('files',r);
await p.reload({waitUntil:'networkidle2'}); await wait(2600);
log('files.persist',await p.evaluate(()=>{window.__omni.wm.openApp('files');return new Promise(res=>setTimeout(()=>res(document.getElementById('screen').innerText.includes('TENMIN')?'persists':'LOST'),900))}));

// storage footprint
log('storage',await p.evaluate(()=>{let n=0,bytes=0;for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);n++;bytes+=(k.length+(localStorage.getItem(k)||'').length)*2;}return n+' keys, '+(bytes/1024).toFixed(1)+' KB'}));
log('errors',errs.length+' '+errs.slice(0,5).join(' | '));
await b.close();
