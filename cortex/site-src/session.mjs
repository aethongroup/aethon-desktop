import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const U='https://cortex-datum.pages.dev';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2});
const errs=[]; p.on('pageerror',e=>errs.push('pageerror: '+e.message.slice(0,100))); p.on('console',m=>{if(m.type()==='error')errs.push('console: '+m.text().slice(0,100))});
const out=[];
const log=(k,v)=>out.push(k+': '+v);

await p.goto(U+'/manifest.webmanifest',{waitUntil:'domcontentloaded'});
await p.evaluate(()=>{localStorage.clear();sessionStorage.clear();localStorage.setItem('omni.lang','"en"');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1')});
await p.goto(U+'/?cb=session',{waitUntil:'networkidle2'});
await wait(3200);

// 1 NOTES
await p.evaluate(()=>window.__omni.wm.openApp('notes')); await wait(800);
let r=await p.evaluate(async()=>{
  const w=document.querySelector('.window'); const inp=w.querySelector('input,textarea');
  if(!inp) return 'no input';
  inp.focus(); inp.value='TEN MINUTE TEST NOTE'; inp.dispatchEvent(new Event('input',{bubbles:true}));
  const add=[...w.querySelectorAll('button')].find(b=>/add/i.test(b.textContent));
  if(!add) return 'no add button'; add.click(); await new Promise(r=>setTimeout(r,600));
  return w.innerText.includes('TEN MINUTE TEST NOTE')?'added':'not added';
});
log('notes.add',r);
await p.reload({waitUntil:'networkidle2'}); await wait(2600);
r=await p.evaluate(()=>{window.__omni.wm.openApp('notes');return new Promise(res=>setTimeout(()=>res(document.getElementById('screen').innerText.includes('TEN MINUTE TEST NOTE')?'persists after reload':'LOST after reload'),900));});
log('notes.persist',r);

// 2 TASKS
await p.evaluate(()=>{document.querySelectorAll('.window').forEach(w=>w.remove());window.__omni.wm.openApp('todo')}); await wait(800);
r=await p.evaluate(async()=>{
  const w=document.querySelector('.window'); const inp=w.querySelector('input,textarea');
  if(!inp) return 'no input';
  inp.focus(); inp.value='TEN MINUTE TEST TASK'; inp.dispatchEvent(new Event('input',{bubbles:true}));
  const add=[...w.querySelectorAll('button')].find(b=>/add/i.test(b.textContent)); if(!add) return 'no add';
  add.click(); await new Promise(r=>setTimeout(r,600));
  return w.innerText.includes('TEN MINUTE TEST TASK')?'added':'not added';
});
log('tasks.add',r);
await p.reload({waitUntil:'networkidle2'}); await wait(2600);
r=await p.evaluate(()=>{window.__omni.wm.openApp('todo');return new Promise(res=>setTimeout(()=>res(document.getElementById('screen').innerText.includes('TEN MINUTE TEST TASK')?'persists after reload':'LOST after reload'),900));});
log('tasks.persist',r);

// 3 SETTINGS: theme + language
await p.evaluate(()=>{document.querySelectorAll('.window').forEach(w=>w.remove());window.__omni.wm.openApp('settings')}); await wait(1000);
r=await p.evaluate(()=>{
  const w=document.querySelector('.window');
  const gold=[...w.querySelectorAll('button,[role=button],label')].find(e=>/^gold$/i.test(e.textContent.trim()));
  if(gold){gold.click();return 'theme clicked'}
  return 'theme button not found';
});
await wait(700); log('settings.theme',r+' -> '+await p.evaluate(()=>document.body.dataset.theme));
await p.screenshot({path:'/downloads/sess-settings.png'});

// 4 BROWSER real site
await p.evaluate(()=>{document.querySelectorAll('.window').forEach(w=>w.remove());window.__omni.wm.openApp('browser')}); await wait(1000);
r=await p.evaluate(async()=>{
  const w=document.querySelector('.window');
  const addr=[...w.querySelectorAll('input')].find(i=>/url|address|cortex/i.test(i.placeholder||i.value||''))||w.querySelector('input');
  if(!addr) return 'no address bar';
  addr.focus(); addr.value='https://example.com'; addr.dispatchEvent(new Event('input',{bubbles:true}));
  addr.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
  const go=[...w.querySelectorAll('button')].find(b=>/^go$/i.test(b.textContent.trim()));
  if(go) go.click();
  await new Promise(r=>setTimeout(r,3000));
  const f=w.querySelector('iframe'); 
  return 'iframe '+(f?('src='+(f.getAttribute('src')||'').slice(0,40)):'none')+' | frame text: '+(f&&f.contentDocument?('n/a cross-origin'):'n/a');
});
log('browser.example',r);
await wait(1500); await p.screenshot({path:'/downloads/sess-browser.png'});

// 5 SEARCH
await p.evaluate(()=>{document.querySelectorAll('.window').forEach(w=>w.remove());window.__omni.wm.openApp('search')}); await wait(800);
r=await p.evaluate(async()=>{
  const w=document.querySelector('.window'); const inp=w.querySelector('input'); if(!inp) return 'no input';
  inp.focus(); inp.value='notes'; inp.dispatchEvent(new Event('input',{bubbles:true}));
  await new Promise(r=>setTimeout(r,800));
  return w.innerText.replace(/\s+/g,' ').slice(0,140);
});
log('search.notes',r);

// 6 TIMER countdown
await p.evaluate(()=>{document.querySelectorAll('.window').forEach(w=>w.remove());window.__omni.wm.openApp('timer')}); await wait(800);
r=await p.evaluate(async()=>{
  const w=document.querySelector('.window');
  const start=[...w.querySelectorAll('button')].find(b=>/start/i.test(b.textContent)); if(!start) return 'no start';
  start.click(); await new Promise(r=>setTimeout(r,1500));
  return w.innerText.replace(/\s+/g,' ').slice(0,80);
});
log('timer.run',r);

// 7 MANY WINDOWS
r=await p.evaluate(async()=>{
  const ids=['notes','todo','calc','clock','convert','files'];
  for(const id of ids){ try{window.__omni.wm.openApp(id)}catch(e){} await new Promise(r=>setTimeout(r,300)); }
  await new Promise(r=>setTimeout(r,800));
  return 'windows='+document.querySelectorAll('.window').length+' dockVisible='+!!document.querySelector('.os-dock')+' heapMB='+(performance.memory?Math.round(performance.memory.usedJSHeapSize/1048576):'n/a');
});
log('stress',r);
await p.screenshot({path:'/downloads/sess-windows.png'});

// 8 OFFLINE reload
await p.evaluate(()=>{document.querySelectorAll('.window').forEach(w=>w.remove())});
await p.setOfflineMode(true);
let offline='';
try{ await p.reload({waitUntil:'domcontentloaded',timeout:15000}); await wait(2500);
  offline=await p.evaluate(()=>({app:!!document.getElementById('root')&&!document.getElementById('root').hidden, txt:(document.body.innerText||'').replace(/\s+/g,' ').slice(0,60)}));
}catch(e){ offline='reload failed: '+e.message.slice(0,60); }
log('offline',JSON.stringify(offline));
await p.setOfflineMode(false);

log('errors.total',errs.length+' '+errs.slice(0,6).join(' | '));
console.log(out.join('\n'));
await b.close();
