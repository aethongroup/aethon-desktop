import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; CPH2581) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36');
await p.setViewport({width:360,height:780,deviceScaleFactor:2,isMobile:true,hasTouch:true});
const e=[]; p.on('pageerror',x=>e.push(x.message)); p.on('console',m=>{ if(m.type()==='error') e.push('console:'+m.text()); });
await p.goto('http://localhost:8765/',{waitUntil:'networkidle0'}); await new Promise(r=>setTimeout(r,2500));
// scroll home down, open settings: must be visible in viewport
await p.evaluate(()=>{document.querySelector('#screen').scrollTop=400; window.__omni.wm.openApp('settings');}); await new Promise(r=>setTimeout(r,600));
console.log('settings rect', await p.evaluate(()=>{const r=document.querySelector('.window').getBoundingClientRect(); return [r.x,r.y,r.width,r.height].map(Math.round)}));
await p.screenshot({path:'/downloads/omniverse/m-sheet.png'});
const tapText = async (txt) => { const h = await p.evaluateHandle((txt)=>[...document.querySelectorAll('.chip')].find(c=>c.textContent.trim()===txt), txt); const el=h.asElement(); if(!el) {console.log('no chip',txt); return;} await el.evaluate(x=>x.scrollIntoView({block:'center'})); await el.tap(); await new Promise(r=>setTimeout(r,700)); };
await tapText('Horizontal pages'); await tapText('Cube'); await tapText('Different on each page'); await p.screenshot({path:'/downloads/omniverse/m-set.png'});
console.log('after taps', await p.evaluate(()=>[localStorage.getItem('omni.homeScroll'),localStorage.getItem('omni.pageEffect'), document.querySelectorAll('.window').length, document.querySelectorAll('.pg-track').length]));
await p.evaluate(()=>{const c=document.querySelector('.w-close'); if(c) c.click();}); await new Promise(r=>setTimeout(r,800));
console.log('home', await p.evaluate(()=>{const t=document.querySelector('.pg-track'); const r=t&&t.getBoundingClientRect(); return t?[r.width,r.height,t.scrollWidth,t.children.length]:null}));
await p.screenshot({path:'/downloads/omniverse/m-p1.png'});
// real touch swipe via CDP
const cdp = await p.createCDPSession();
const tr = await p.evaluate(()=>{const r=document.querySelector('.pg-track').getBoundingClientRect(); return [r.x,r.y,r.width,r.height]}); console.log('track',tr); const TY = Math.round(tr[1]+tr[3]/2);
await cdp.send('Input.synthesizeScrollGesture',{x:300,y:TY,xDistance:-250,yDistance:0,gestureSourceType:'touch',speed:600});
await new Promise(r=>setTimeout(r,900));
console.log('after swipe', await p.evaluate(()=>{const t=document.querySelector('.pg-track'); return [t.scrollLeft, document.querySelector('.pg-dots i.on')&&[...document.querySelectorAll('.pg-dots i')].findIndex(d=>d.classList.contains('on'))]}));
await p.screenshot({path:'/downloads/omniverse/m-p2.png'});
// mid-swipe
await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:300,y:TY}]});
for (let i=1;i<=20;i++) await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:320-i*12,y:TY}]});
await new Promise(r=>setTimeout(r,300));
console.log('mid', await p.evaluate(()=>[document.querySelector('.pg-track').scrollLeft, [...document.querySelectorAll('.pg-page')].map(x=>x.style.transform)]));
await p.screenshot({path:'/downloads/omniverse/m-mid.png'});
await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}); await new Promise(r=>setTimeout(r,1200)); console.log('released', await p.evaluate(()=>[document.querySelector('.pg-track').scrollLeft,[...document.querySelectorAll('.pg-dots i')].findIndex(d=>d.classList.contains('on'))])); await p.screenshot({path:'/downloads/omniverse/m-p2.png'});
console.log(e);
await b.close();
