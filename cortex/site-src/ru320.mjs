import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 320, height: 800, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(() => { localStorage.setItem('aethon_splash_i','0'); localStorage.setItem('omni.welcome','1'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang','ru'); localStorage.removeItem('omni.intro'); });
await p.goto('http://127.0.0.1:8899/', { waitUntil: 'networkidle2', timeout: 45000 });
await wait(2600);
await p.evaluate(() => window.__omni.wm.openApp('settings'));
await wait(1800);
const out = await p.evaluate(() => {
  const w=[...document.querySelectorAll('.window')].pop();
  const wb=w.getBoundingClientRect(); const res=[];
  for (const el of w.querySelectorAll('*')) {
    const b=el.getBoundingClientRect();
    if (!b.width||!b.height) continue;
    if (b.right > wb.right+1.5 || b.left < wb.left-1.5) {
      const chain=[]; let n=el;
      for (let i=0;i<4&&n;i++,n=n.parentElement) chain.push(n.tagName+'.'+(n.className||'').toString().slice(0,40));
      res.push({tag:el.tagName, cls:(el.className||'').toString().slice(0,40), left:Math.round(b.left-wb.left), right:Math.round(b.right-wb.right), w:Math.round(b.width), text:(el.textContent||'').replace(/\s+/g,' ').slice(0,40), chain});
    }
  }
  return { winW: Math.round(wb.width), n: res.length, res: res.slice(0,6) };
});
console.log(JSON.stringify(out, null, 1));
await b.close();
