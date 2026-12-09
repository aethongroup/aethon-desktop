import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const out = []; const ok = (n,c,x='') => out.push(`${c?'ok  ':'FAIL'} ${n} ${x}`);
for (const [lang, w, h, mob] of [['en',360,800,1],['ar',360,800,1],['en',576,900,1],['en',1280,720,0]]) {
  const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
  if (mob) await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
  await p.setViewport({ width: w, height: h, isMobile: !!mob, hasTouch: !!mob });
  await p.evaluateOnNewDocument((l) => { localStorage.setItem('aethon_splash_i','0'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang', l); }, lang);
  await p.goto('https://cortex-datum.pages.dev/', { waitUntil: 'networkidle2' }); await wait(1500);
  await p.evaluate(() => window.__omni.wm.openApp('settings')); await wait(1000);
  const r = await p.evaluate(() => { const win=[...document.querySelectorAll('.window')].pop(); const a=win.querySelector('#st-desk'); if(!a) return null; a.scrollIntoView(); const bx=a.getBoundingClientRect(); const wb=win.getBoundingClientRect(); return { href:a.href, rel:a.rel, text:a.textContent.trim(), h3:a.previousElementSibling.previousElementSibling.textContent, w:Math.round(bx.width), inside: bx.left>=wb.left-1 && bx.right<=wb.right+1, sw:document.documentElement.scrollWidth, cw:document.documentElement.clientWidth, dir:document.documentElement.dir }; });
  ok(`${lang} ${w}px: link present`, !!r, JSON.stringify(r));
  if (r) { ok(`${lang} ${w}px: inside window, no page overflow`, r.inside && r.sw <= r.cw); if (lang==='ar') ok('ar: rtl + translated', r.dir==='rtl' && /[\u0600-\u06ff]/.test(r.text)); else ok('en text', r.text==='Download for Windows'); }
  if (w===360 && lang==='en') await (await p.$('.window')).screenshot({path:'/downloads/cortex-580-settings-en.png'}).catch(()=>{});
  if (lang==='ar') await p.screenshot({path:'/downloads/cortex-580-settings-ar.png'});
  ok(`${lang} ${w}px: no page errors`, errs.length===0, JSON.stringify(errs.slice(0,2)));
  await p.close();
}
console.log(out.join('\n')); await b.close();
