import puppeteer from 'puppeteer-core';
import fs from 'fs';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
fs.writeFileSync('/tmp/t.png',Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64'));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
let f=[];const ok=(c,m)=>{if(!c)f.push(m)};
for(const lang of ['en','ar']){
 const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(String(e).slice(0,90)));p.on('dialog',d=>d.dismiss());
 await p.setViewport({width:412,height:860,isMobile:true,hasTouch:true});
 await p.evaluateOnNewDocument((l)=>{localStorage.clear();sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.lang',l);},lang);
 await p.goto('http://localhost:8765/#/app/files',{waitUntil:'networkidle2'});await wait(2000);
 // new folder
 await p.click('#f-new-folder');await p.type('#f-ask','Docs');await p.keyboard.press('Enter');await wait(300);
 ok((await p.$$('.f-line')).length===1,'folder created');
 // rename
 await p.click('[data-ren]');await p.click('#f-ask',{clickCount:3});await p.type('#f-ask','Docs2');await p.keyboard.press('Enter');await wait(300);
 ok((await p.$eval('.f-meta b',e=>e.textContent))==='Docs2','renamed');
 // note
 await p.click('#f-new-note');await p.type('#f-ask','a');await p.keyboard.press('Enter');await wait(300);
 // import image
 const inp=await p.$('#f-import');await inp.uploadFile('/tmp/t.png');await wait(700);
 const names=await p.$$eval('.f-meta b',e=>e.map(x=>x.textContent));ok(names.includes('t.png'),'binary import '+names);
 await p.evaluate(()=>[...document.querySelectorAll('.f-row[data-id]')].find(b=>b.textContent.includes('t.png')).click());await wait(400);
 ok(await p.$('img.f-prev')!==null,'image preview');
 await p.screenshot({path:`/tmp/filt-${lang}.png`});
 await p.click('#n-back');await wait(300);
 // delete (two taps)
 await p.evaluate(()=>[...document.querySelectorAll('.f-line')].find(l=>l.textContent.includes('t.png')).querySelector('[data-rm]').click());await p.evaluate(()=>[...document.querySelectorAll('.f-line')].find(l=>l.textContent.includes('t.png')).querySelector('[data-rm]').click());await wait(300);
 ok(!(await p.$$eval('.f-meta b',e=>e.map(x=>x.textContent))).includes('t.png'),'deleted');
 ok(!errs.length,'errs '+errs);console.log(lang,'done',errs);await p.close();}
console.log('FAILS',JSON.stringify(f));await b.close();
