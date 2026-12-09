import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 412, height: 860, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(() => { localStorage.setItem('aethon_splash_i', '0'); sessionStorage.setItem('omni.unlocked', '1'); });
await p.goto('http://localhost:8765/', { waitUntil: 'networkidle2', timeout: 20000 });
await wait(1500);
for (const a of ['settings', 'search', 'cloud', 'identity']) {
  await p.evaluate(x => window.__omni.wm.openApp(x), a); await wait(800);
  const dump = await p.evaluate(() => {
    const w = [...document.querySelectorAll('.window')].pop();
    if (!w) return { none: true };
    const els = [...w.querySelectorAll('button, input, textarea, [data-act], [contenteditable]')].slice(0, 40)
      .map(e => ({ tag: e.tagName, id: e.id || null, cls: (e.className || '').toString().slice(0, 40),
        txt: (e.innerText || e.placeholder || '').replace(/\s+/g, ' ').slice(0, 30),
        data: Object.keys(e.dataset).slice(0, 3).map(k => k + '=' + e.dataset[k]).join(',') }));
    return { title: (w.querySelector('.w-title') || {}).textContent, els };
  });
  console.log('##', a, dump.title || '');
  (dump.els || []).forEach(e => console.log('  ', e.tag, e.id || '', e.cls, '|', e.txt, '|', e.data));
  await p.evaluate(() => document.querySelectorAll('.window .w-close').forEach(x => x.click()));
  await wait(200);
}
await b.close();
