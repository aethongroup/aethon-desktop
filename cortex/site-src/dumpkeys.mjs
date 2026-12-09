import puppeteer from 'puppeteer-core';
import { writeFileSync } from 'fs';
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
const p = await b.newPage();
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({ width: 360, height: 900, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(() => { localStorage.setItem('aethon_splash_i','0'); sessionStorage.setItem('omni.unlocked','1'); localStorage.setItem('omni.lang','en'); });
await p.goto('http://localhost:8765/', { waitUntil: 'networkidle2' }); await wait(2000);
const grab = async (app) => {
  await p.evaluate(a => window.__omni.wm.openApp(a), app); await wait(1800);
  return await p.evaluate(() => {
    const w = [...document.querySelectorAll('.window')].pop();
    const out = new Set();
    const walk = n => {
      for (const c of n.childNodes) {
        if (c.nodeType === 3) { const s = c.textContent.trim(); if (s) out.add(s); }
        else if (c.nodeType === 1) {
          if (c.placeholder) out.add(c.placeholder);
          if (c.getAttribute && c.getAttribute('title')) out.add(c.getAttribute('title'));
          walk(c);
        }
      }
    };
    walk(w); return [...out];
  });
};
const res = {};
for (const app of ['settings','home','files','identity']) { res[app] = await grab(app); }
writeFileSync('/tmp/keys.json', JSON.stringify(res, null, 1));
for (const k in res) console.log(k, res[k].length);
await b.close();
