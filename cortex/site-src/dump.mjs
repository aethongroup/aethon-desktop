import puppeteer from 'puppeteer-core';
import fs from 'fs';
const wait = ms => new Promise(r => setTimeout(r, ms));
const langs = (process.argv[2] || 'es,pt,fr,de,ru').split(',');
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
for (const LANG of langs) {
  const p = await b.newPage();
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
  await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
  await p.evaluateOnNewDocument(l => { localStorage.setItem('aethon_splash_i','0'); localStorage.setItem('omni.welcome','1'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang',l); localStorage.removeItem('omni.intro'); }, LANG);
  await p.goto('https://cortex-datum.pages.dev/?cb=dump' + LANG, { waitUntil: 'networkidle2', timeout: 45000 });
  await wait(2200);
  const out = {};
  for (const id of ['settings','search','files','identity']) {
    await p.evaluate(i => window.__omni.wm.openApp(i), id);
    await wait(1200);
    out[id] = await p.evaluate(() => { const w=[...document.querySelectorAll('.window')].pop(); return w ? w.innerText.replace(/\n+/g,' | ') : ''; });
  }
  out.walls = await p.evaluate(() => [...document.querySelectorAll('.wall-th span')].map(s => s.textContent).join(' · '));
  out.cats = await p.evaluate(() => [...document.querySelectorAll('.wall-cat')].map(s => s.textContent).join(' · '));
  fs.writeFileSync('/tmp/dump-' + LANG + '.txt', Object.entries(out).map(([k,v]) => '## ' + k + '\n' + v).join('\n'));
  console.log('== ' + LANG + ' walls: ' + out.walls.slice(0, 400));
  console.log('   cats: ' + out.cats);
  await p.close();
}
await b.close();
