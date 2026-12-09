import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const out=[]; const ok=(n,c,x='')=>out.push(`${c?'ok  ':'FAIL'} ${n} ${x}`);
for (const [lang,w] of [['en',360],['ar',360],['th',360],['sw',360],['ja',360],['en',1280]]) {
  const p = await b.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(String(e)));
  await p.setViewport({ width:w, height:800, isMobile:w<600, hasTouch:w<600 });
  if (w<600) await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
  await p.evaluateOnNewDocument(l=>{localStorage.setItem('aethon_splash_i','0');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('omni.lang',l);},lang);
  await p.goto('http://localhost:8765/',{waitUntil:'networkidle2'}); await wait(1500);
  await p.evaluate(()=>{document.getElementById('lang-modal').hidden=false;}); await wait(1500);
  const r = await p.evaluate(()=>{const m=document.getElementById('lang-modal'); const n=m.querySelector('.lm-note'); const c=m.querySelector('.lm-card').getBoundingClientRect(); const items=[...m.querySelectorAll('.lm-item')].slice(0,3).map(x=>x.dataset.lang); return {note:n&&n.innerText.replace(/\n/g,' | '), items, cardInside:c.left>=0&&c.right<=innerWidth, sw:document.documentElement.scrollWidth, cw:document.documentElement.clientWidth};});
  ok(`${lang} ${w}px notice`, !!r.note && r.cardInside && r.sw<=r.cw, JSON.stringify(r));
  ok(`${lang} ${w}px reviewed first`, r.items[0]==='en'&&r.items[1]==='ar');
  ok(`${lang} ${w}px no page errors`, errs.length===0, JSON.stringify(errs.slice(0,2)));
  const want={th:/เป็นธรรมชาติ/,sw:/automatically/,ja:/自動翻訳/,ar:/آليًا/}[lang]; if (want) ok(lang+' notice text', want.test(r.note) && !/เชื่อ่ง/.test(r.note), r.note);
  if (lang==='th') await p.screenshot({path:'/downloads/cortex-582-lang-th.png'});
  if (lang==='ar') await p.screenshot({path:'/downloads/cortex-582-lang-ar.png'});
  await p.close();
}
console.log(out.join('\n')); await b.close();
