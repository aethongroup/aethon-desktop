import puppeteer from 'puppeteer-core';
import { writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const server = spawn('node', ['./sw-server-tmp.mjs'], { stdio:'ignore' });
await wait(900);
const profile = '/tmp/swprofile-' + Date.now();
const b = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:'new', userDataDir: profile, args:['--no-sandbox','--disable-gpu'] });
const p = await b.newPage();
await p.setViewport({ width:412, height:915, isMobile:true, hasTouch:true });
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
await p.setUserAgent(UA);

// ---- first visit: the old build, in a clean profile
await p.goto('http://localhost:8896/', { waitUntil:'networkidle2' });
await p.evaluate(() => { localStorage.setItem('omni.welcome','1'); localStorage.setItem('omni.lang','en'); });
await p.reload({ waitUntil:'networkidle2' });
await wait(2500);
const first = await p.evaluate(async () => ({
  marker: typeof window.__BUILD_MARKER === 'undefined' ? null : window.__BUILD_MARKER,
  sw: !!(navigator.serviceWorker && navigator.serviceWorker.controller),
  caches: await caches.keys(),
  script: [...document.querySelectorAll('script[src*="app.js"]')].map(s => s.getAttribute('src')),
}));
console.log('first visit:', JSON.stringify(first));

// ---- deploy the new build; the same profile is left untouched
writeFileSync('/tmp/swtest/which','v2\n');

// ---- second visit: a returning user, nothing cleared
await p.reload({ waitUntil:'networkidle2' });
await wait(2500);
const second = await p.evaluate(async () => ({
  marker: typeof window.__BUILD_MARKER === 'undefined' ? null : window.__BUILD_MARKER,
  sw: !!(navigator.serviceWorker && navigator.serviceWorker.controller),
  caches: await caches.keys(),
  script: [...document.querySelectorAll('script[src*="app.js"]')].map(s => s.getAttribute('src')),
}));
console.log('second visit:', JSON.stringify(second));

// a third load, in case the update lands one navigation late
await p.reload({ waitUntil:'networkidle2' });
await wait(2000);
const third = await p.evaluate(async () => ({
  marker: typeof window.__BUILD_MARKER === 'undefined' ? null : window.__BUILD_MARKER,
  caches: await caches.keys(),
  script: [...document.querySelectorAll('script[src*="app.js"]')].map(s => s.getAttribute('src')),
}));
console.log('third visit:', JSON.stringify(third));
await b.close(); server.kill();
