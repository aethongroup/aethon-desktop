import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const fails=[]; const ok=(c,m)=>{if(!c)fails.push(m)};
for(const lang of ['en','ar']){
 const p=await b.newPage(); const e=[]; p.on('pageerror',x=>e.push(x.message));
 await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36');
 await p.setViewport({width:576,height:900,isMobile:true,hasTouch:true});
 await p.evaluateOnNewDocument((l)=>{localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.lang',l);['todos','installedApplets'].forEach(k=>localStorage.removeItem('omni.'+k))},lang);
 await p.goto('http://localhost:8765/',{waitUntil:'networkidle2'}); await wait(2000);
 const open=async id=>{await p.evaluate(id=>window.__omni.wm.openApp(id),id);await wait(500)};
 const tap=async s=>{await p.evaluate(s=>document.querySelector(s).click(),s);await wait(80)};
 const txt=s=>p.evaluate(s=>document.querySelector(s)?.textContent,s);
 await open('store'); ok(await p.evaluate(()=>document.querySelectorAll('.store-item').length)===7,lang+' store7');
 for(const id of ['timer','convert','todo']) await tap(`[data-in="${id}"]`);
 await p.screenshot({path:`/tmp/s-store-${lang}.png`});
 await open('timer'); await tap('#tm-go'); await wait(700); const t1=await txt('#tm-big'); ok(t1!=='0:00'&&/^\d\d:\d\d\.\d\d$/.test(t1),lang+' sw '+t1);
 await tap('#tm-rs'); ok(await p.evaluate(()=>document.querySelectorAll('.tm-lap').length)===1,lang+' lap');
 await tap('#tm-go'); const t2=await txt('#tm-big'); await wait(400); ok((await txt('#tm-big'))===t2,lang+' pause');
 await tap('[data-m="cd"]'); await tap('[data-p="1"]'); ok((await txt('#tm-big'))==='01:00',lang+' cd '+await txt('#tm-big'));
 await tap('#tm-go'); await wait(1200); ok(['00:58','00:59'].includes(await txt('#tm-big')),lang+' cd run '+await txt('#tm-big'));
 await p.screenshot({path:`/tmp/s-timer-${lang}.png`});
 await open('convert'); await p.evaluate(()=>{const i=document.querySelector('#cv-v');i.value='5';i.dispatchEvent(new Event('input'))}); ok((await txt('#cv-o'))==='0.005',lang+' m->km '+await txt('#cv-o'));
 await tap('[data-c="temp"]'); await p.evaluate(()=>{const i=document.querySelector('#cv-v');i.value='100';i.dispatchEvent(new Event('input'))}); ok((await txt('#cv-o'))==='212',lang+' C->F '+await txt('#cv-o'));
 await p.screenshot({path:`/tmp/s-conv-${lang}.png`});
 await open('todo'); for(const v of ['a<i>1</i>','b']){await p.evaluate(v=>{document.querySelector('#td-new').value=v;document.querySelector('#td-add').click()},v);await wait(80)}
 ok(await p.evaluate(()=>document.querySelectorAll('.td-item').length)===2,lang+' todo2'); ok(await p.evaluate(()=>document.querySelectorAll('.td-item i').length)===0,lang+' xss');
 await tap('[data-t="0"]'); await tap('[data-f="done"]'); ok(await p.evaluate(()=>document.querySelectorAll('.td-item').length)===1,lang+' done filter');
 await tap('#td-clr'); await tap('[data-f="all"]'); ok(await p.evaluate(()=>document.querySelectorAll('.td-item').length)===1,lang+' clear');
 await p.screenshot({path:`/tmp/s-todo-${lang}.png`});
 console.log(lang,JSON.stringify(e)); await p.close();
}
console.log('FAILS',JSON.stringify(fails)); await b.close();
