import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const fails=[]; const ok=(c,m)=>{if(!c)fails.push(m)};
for(const lang of ['en','ar']){
 const p=await b.newPage(); const e=[]; p.on('pageerror',x=>e.push(x.message)); p.on('dialog',d=>{e.push('DIALOG');d.dismiss()});
 await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36');
 await p.setViewport({width:576,height:900,isMobile:true,hasTouch:true});
 await p.evaluateOnNewDocument((l)=>{localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.lang',l);['files','notes','todos','searchRecent'].forEach(k=>localStorage.removeItem('omni.'+k))},lang);
 await p.goto('http://localhost:8765/',{waitUntil:'networkidle2'}); await wait(2000);
 const open=async id=>{await p.evaluate(id=>window.__omni.wm.openApp(id),id);await wait(500)};
 const tap=async s=>{await p.evaluate(s=>document.querySelector(s).click(),s);await wait(80)};
 const setv=async(s,v)=>{await p.evaluate((s,v)=>{const i=document.querySelector(s);i.value=v;i.dispatchEvent(new Event('input'))},s,v);await wait(80)};
 const n=s=>p.evaluate(s=>document.querySelectorAll(s).length,s);
 await open('files');
 await tap('#f-new-folder'); await setv('#f-ask','Docs <b>x</b>'); await tap('#f-ask-ok'); ok(await n('.f-row')===1,lang+' folder'); ok(await n('.f-row b b')===0,lang+' xss name');
 await tap('#f-new-folder'); await setv('#f-ask','Docs <b>x</b>'); await tap('#f-ask-ok'); ok(await n('.f-row')===1,lang+' dup blocked');
 await tap('#f-ask-x');
 await tap('.f-row'); await tap('#f-new-note'); await setv('#f-ask','a'); await tap('#f-ask-ok'); ok(await n('.f-row')===2,lang+' note in folder (up btn)');
 await p.evaluate(()=>[...document.querySelectorAll('.f-row')].find(x=>x.textContent.includes('a.txt')).click()); await wait(200);
 await p.evaluate(()=>{document.querySelector('#n-text').value='</textarea><img src=x onerror=alert(1)>';document.querySelector('#n-save').click()}); await tap('#n-back');
 await p.evaluate(()=>[...document.querySelectorAll('.f-row')].find(x=>x.textContent.includes('a.txt')).click()); await wait(200);
 ok(await n('img')===0 || await p.evaluate(()=>!document.querySelector('.files img')),lang+' xss content'); ok(await p.evaluate(()=>document.querySelector('#n-text').value.startsWith('</textarea>')),lang+' content roundtrip');
 await tap('#n-back');
 await p.evaluate(()=>{const b=[...document.querySelectorAll('.f-line')].find(x=>x.textContent.includes('a.txt')).querySelector('[data-ren]');b.click()}); await setv('#f-ask','b.txt'); await tap('#f-ask-ok'); ok(await p.evaluate(()=>document.body.innerText.includes('b.txt')),lang+' rename');
 await tap('.crumb'); await p.evaluate(()=>document.querySelector('[data-ren]').click()); await setv('#f-ask','Renamed'); await tap('#f-ask-ok'); await tap('.f-row'); ok(await p.evaluate(()=>document.body.innerText.includes('b.txt')),lang+' child moved with folder rename');
 await p.screenshot({path:`/tmp/f-${lang}.png`});
 await tap('.crumb'); await tap('[data-rm]'); await tap('[data-rm]'); ok(await n('.f-row')===0,lang+' delete folder');
 // search
 await open('notes'); await setv('#note-new','buy milk'); await tap('#note-add');
 await open('search'); await setv('#os-input','milk'); await wait(300); ok(await n('[data-da]')===1,lang+' search notes');
 await p.evaluate(()=>{const i=document.querySelector('#os-input');i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}))}); await setv('#os-input',''); await wait(200); ok(await n('[data-r]')===1,lang+' recent');
 await p.screenshot({path:`/tmp/sr-${lang}.png`});
 console.log(lang,JSON.stringify(e)); await p.close();
}
console.log('FAILS',JSON.stringify(fails)); await b.close();
