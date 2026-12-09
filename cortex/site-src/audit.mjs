import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const U='https://cortex-datum.pages.dev';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2});
let errs=[]; p.on('pageerror',e=>errs.push('pageerror: '+e.message.slice(0,90)));
p.on('console',m=>{if(m.type()==='error')errs.push('console: '+m.text().slice(0,90));});
await p.goto(U+'/manifest.webmanifest',{waitUntil:'domcontentloaded'});
await p.evaluate(()=>{localStorage.clear();sessionStorage.clear();localStorage.setItem('omni.lang','"en"');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1')});
await p.goto(U+'/?cb=audit',{waitUntil:'networkidle2'});
await wait(3200);
const ids=await p.evaluate(()=>Object.keys(window.__omni.APPS));
console.log('APPS('+ids.length+'):',ids.join(' '));
const rows=[];
for(const id of ids){
  if(id==='home') continue;
  errs=[];
  const info=await p.evaluate(async(id)=>{
    document.querySelectorAll('.window').forEach(w=>w.remove());
    try{ window.__omni.wm.openApp(id); }catch(e){ return {id, err:'open failed: '+e.message}; }
    await new Promise(r=>setTimeout(r,900));
    const w=document.querySelector('.window');
    const txt=(w?w.innerText:document.getElementById('screen').innerText||'').replace(/\s+/g,' ').slice(0,180);
    return {id, title:(w?w.querySelector('.w-title,.w-head')?.innerText||'':'').slice(0,40),
      btns:w?w.querySelectorAll('button').length:0, inputs:w?w.querySelectorAll('input,textarea,select').length:0, txt};
  },id);
  await wait(120);
  rows.push({...info, errs:[...errs]});
}
for(const r of rows){
  console.log(`\n[${r.id}] btns=${r.btns} inputs=${r.inputs} ${r.err?'ERR '+r.err:''}${r.errs.length?' ERRORS: '+r.errs.slice(0,2).join(' | '):''}`);
  console.log('   '+(r.txt||'(empty)'));
}
await b.close();
