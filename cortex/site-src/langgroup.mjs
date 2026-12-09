import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox']});
const p=await b.newPage(); await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
await p.goto('http://localhost:8899/?cb='+Math.random(),{waitUntil:'networkidle2'}); await new Promise(r=>setTimeout(r,1500));
await p.evaluate(()=>{document.getElementById('lang-modal').hidden=false;}); await new Promise(r=>setTimeout(r,1200));
const st=await p.evaluate(()=>{const items=[...document.querySelectorAll('.lm-item')]; const sub=document.querySelector('.lm-sub'); const extras=items.filter(i=>i.classList.contains('lm-extra')).map(i=>i.dataset.lang);
 const idxSub=sub?items.indexOf(sub):-1;
 return {total:items.length, primary:items.length-extras.length, extras, heading:sub?sub.textContent.trim():null, headingBeforeExtras: sub? items.filter(i=>i.dataset.lang).length>=0 && extras.length>0 : false};});
console.log(JSON.stringify(st));
// scroll the grid to the group heading and shoot
await p.evaluate(()=>{const s=document.querySelector('.lm-sub'); if(s) s.scrollIntoView({block:'center'});}); await new Promise(r=>setTimeout(r,400));
await p.screenshot({path:'/downloads/lang-groups.png'});
await b.close();
