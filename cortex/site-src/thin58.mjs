import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 412, height: 860, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(() => { localStorage.setItem('aethon_splash_i', '0'); sessionStorage.setItem('omni.unlocked', '1'); });
await p.goto('http://localhost:8765/', { waitUntil: 'networkidle2', timeout: 20000 });
await wait(1500);
for (const a of ['files', 'convert', 'clock', 'world', 'timer', 'calc', 'notes', 'todo']) {
  await p.evaluate(x => window.__omni.wm.openApp(x), a); await wait(700);
  const t = await p.evaluate(() => {
    const w = [...document.querySelectorAll('.window')].pop();
    const buttons = [...w.querySelectorAll('button, .cta, .ghost')].map(x => x.innerText.trim()).filter(Boolean).slice(0, 10);
    return { txt: w.innerText.replace(/\s+/g, ' ').trim(), buttons };
  });
  console.log('##', a, '| len', t.txt.length);
  console.log(t.txt);
  console.log('buttons:', JSON.stringify(t.buttons));
  await p.evaluate(() => document.querySelectorAll('.window .w-close').forEach(x => x.click()));
  await wait(150);
}
await b.close();
