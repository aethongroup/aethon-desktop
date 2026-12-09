import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const L = process.argv[2] || 'ar';
const tag = process.argv[3] || 'before';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
await p.evaluateOnNewDocument(l => { localStorage.clear(); localStorage.setItem('aethon_splash_i','0'); localStorage.setItem('omni.welcome','1'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang',l); }, L);
await p.goto('http://127.0.0.1:8899/?cb=u' + L + tag, { waitUntil: 'networkidle2', timeout: 45000 });
await wait(2600);
await p.evaluate(() => window.__omni.wm.openApp('creator'));
await wait(4300);
const info = await p.evaluate(() => {
  const out = [];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const t = walk.currentNode.nodeValue || '';
    if (t.includes('cortex://')) {
      const el = walk.currentNode.parentElement;
      if (el && el.getBoundingClientRect().width > 0) {
        const r = el.getBoundingClientRect();
        out.push({ text: t.trim().slice(0, 90), tag: el.tagName, cls: el.className, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width) });
      }
    }
  }
  return out;
});
console.log(L, tag, JSON.stringify(info, null, 1));
let i = 0;
for (const it of info.slice(0, 3)) {
  const el = await p.evaluateHandle(t => {
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) { const v = walk.currentNode.nodeValue || ''; if (v.trim().startsWith(t)) return walk.currentNode.parentElement; }
    return null;
  }, it.text);
  try { await el.asElement().screenshot({ path: `/downloads/cortex-url-${L}-${tag}-${i}.png` }); } catch (e) { console.log('shotfail', i, e.message.slice(0,80)); }
  i++;
}
await b.close();
