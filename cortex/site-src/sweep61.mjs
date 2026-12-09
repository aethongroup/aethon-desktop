import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 412, height: 860, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(() => { localStorage.setItem('aethon_splash_i','0'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang','ar'); });
await p.goto('http://localhost:8765/', { waitUntil: 'networkidle2' });
await wait(1600);
const ids = await p.evaluate(() => Object.keys(window.__omni.APPS));
const ALLOW = /^(CORTEX|AETHON|cortex|omni|https?:\/\/|\d|%|MB|KB|GB|EN|AR|LTR|RTL|Wi|API|URL|JSON|HTML|CSS|JS|PIN|TV|M3U|ID|OK|E2E|PWA|AI|QR|USB|SIM|GPS|NFC|BT|CPU|RAM|KB\/s|Mbps|s|ms|px|[A-Z]{2,6}-?\d*$)/;
const res = {};
for (const id of ids) {
  await p.evaluate(() => document.querySelectorAll('.window .w-close').forEach(x => x.click()));
  await wait(250);
  await p.evaluate((i) => window.__omni.wm.openApp(i), id);
  await wait(900);
  const latin = await p.evaluate(() => {
    const w = [...document.querySelectorAll('.window')].pop();
    if (!w) return null;
    const out = new Set();
    const walker = document.createTreeWalker(w, NodeFilter.SHOW_TEXT);
    let n; while ((n = walker.nextNode())) {
      const t = (n.textContent || '').trim();
      if (!t) continue;
      if (!/[A-Za-z]{2,}/.test(t)) continue;
      const el = n.parentElement;
      if (!el) continue;
      if (el.closest('.mono, code, pre, input, textarea, [dir="ltr"]')) continue;
      if (/^[\s\d\p{P}\p{S}]*$/u.test(t)) continue;
      out.add(t.slice(0, 70));
    }
    return [...out];
  });
  if (latin) res[id] = latin.filter(x => !ALLOW.test(x) && !/^(CORTEX|AETHON)$/.test(x));
}
for (const [k, v] of Object.entries(res)) if (v.length) console.log(k, JSON.stringify(v.slice(0, 12)));
console.log('apps', ids.length);
await b.close();
