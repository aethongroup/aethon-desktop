import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const fails=[]; const ok=(c,m)=>{if(!c)fails.push(m)};
for(const lang of ['en','ar']){
 const p=await b.newPage(); const e=[]; p.on('pageerror',x=>e.push(x.message));
 await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36');
 await p.setViewport({width:576,height:900,isMobile:true,hasTouch:true});
 await p.evaluateOnNewDocument((l)=>{localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.lang',l);['notes','clockCities','calcHist','clock24'].forEach(k=>localStorage.removeItem('omni.'+k))},lang);
 await p.goto('http://localhost:8765/',{waitUntil:'networkidle2'}); await wait(2000);
 const open=async id=>{await p.evaluate(id=>window.__omni.wm.openApp(id),id);await wait(500)};
 const tap=async s=>{await p.evaluate(s=>document.querySelector(s).click(),s);await wait(80)};
 const txt=s=>p.evaluate(s=>document.querySelector(s)?.textContent,s);
 // calc
 await open('calc');
 for(const k of ['1','2','+','5','0','%']) await tap(`.calc-key[data-k="${k}"]`);
 ok((await txt('#calc-out'))==='12+50%',lang+' calc expr '+await txt('#calc-out'));
 ok((await txt('#calc-pre')).includes('12.5'),lang+' preview '+await txt('#calc-pre'));
 await tap('.calc-key[data-k="="]'); ok((await txt('#calc-out'))==='12.5',lang+' eq '+await txt('#calc-out'));
 ok(await p.evaluate(()=>document.querySelectorAll('.calc-h').length)===1,lang+' hist');
 await tap('.calc-key[data-k="C"]'); for(const k of ['7','÷','0']) await tap(`.calc-key[data-k="${k}"]`); await tap('.calc-key[data-k="="]'); ok((await txt('#calc-out'))===(lang==='ar'?'خطأ':'Error')||(await txt('#calc-out'))!=='0',lang+' div0 '+await txt('#calc-out'));
 await tap('.calc-key[data-k="C"]'); await p.keyboard.press('9'); await p.keyboard.press('*'); await p.keyboard.press('3'); await p.keyboard.press('Enter'); ok((await txt('#calc-out'))==='27',lang+' kbd '+await txt('#calc-out'));
 await p.screenshot({path:`/tmp/a-calc-${lang}.png`});
 // notes
 await open('notes');
 for(const v of ['first <b>x</b>','second','third','fourth']){ await p.evaluate(v=>{const i=document.querySelector('#note-new');i.value=v;document.querySelector('#note-add').click()},v); await wait(100);}
 ok(await p.evaluate(()=>document.querySelectorAll('.note-item').length)===4,lang+' notes 4');
 ok(await p.evaluate(()=>document.querySelectorAll('.note-item b').length)===0,lang+' xss');
 await tap('[data-pin="0"]'); ok(await p.evaluate(()=>document.querySelector('.note-item').classList.contains('pinned')),lang+' pin');
 await p.evaluate(()=>{const q=document.querySelector('#note-q');q.value='sec';q.dispatchEvent(new Event('input'))}); await wait(150);
 ok(await p.evaluate(()=>document.querySelectorAll('.note-item').length)===1,lang+' search');
 await p.evaluate(()=>{const q=document.querySelector('#note-q');q.value='';q.dispatchEvent(new Event('input'))}); await wait(150);
 await tap('[data-edit="1"]'); await p.evaluate(()=>{document.querySelector('#note-ed').value='edited'}); await tap('[data-save="1"]');
 ok(await p.evaluate(()=>[...document.querySelectorAll('.note-item p')].some(x=>x.textContent.includes('edited'))),lang+' edit');
 await tap('[data-del="0"]'); ok(await p.evaluate(()=>document.querySelectorAll('.note-item').length)===3,lang+' del');
 await p.screenshot({path:`/tmp/a-notes-${lang}.png`});
 // clock
 await open('clock');
 ok(await p.evaluate(()=>document.querySelectorAll('.clock-row').length)===5,lang+' clock5');
 await tap('#ck-add'); await tap('[data-add="5"]'); await tap('[data-rm="0"]'); await tap('#ck-add');
 ok(await p.evaluate(()=>document.querySelectorAll('.clock-row').length)===5,lang+' clock add/rm');
 await tap('#ck-fmt'); const tm=await txt('.clock-time'); ok(/^\d\d:\d\d$/.test(tm),lang+' 24h '+tm);
 ok(!/NaN|undefined/.test(await txt('.clock-list')),lang+' clock text');
 await p.screenshot({path:`/tmp/a-clock-${lang}.png`});
 console.log(lang,JSON.stringify(e)); await p.close();
}
console.log('FAILS',JSON.stringify(fails)); await b.close();
