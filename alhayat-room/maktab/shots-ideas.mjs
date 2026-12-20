import { spawn } from 'node:child_process';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const OUT = '/workspace/maktab/shots/ideas';
fs.mkdirSync(OUT, { recursive: true });
const server = spawn('node', ['server/server.mjs'], { cwd: '/workspace/maktab', stdio: 'ignore', env: { ...process.env, PORT: '4210' } });
const wait = (ms) => new Promise(r => setTimeout(r, ms));
await wait(1800);
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--hide-scrollbars'], headless: 'new' });
const only = process.argv.slice(2).map(Number);
for (let i = 1; i <= 10; i++) {
  if (only.length && !only.includes(i)) continue;
  for (const [mode, lang] of [['dark', 'ar'], ['light', 'en']]) {
    const page = await browser.newPage();
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
    await page.evaluateOnNewDocument((idea, theme, lg) => {
      localStorage.setItem('maktab.idea', String(idea));
      localStorage.setItem('maktab.theme', theme);
      localStorage.setItem('maktab.lang', lg);
      localStorage.removeItem('maktab.dir');
    }, i, mode, lang);
    await page.goto('http://localhost:4210/?clean=1', { waitUntil: 'domcontentloaded' });
    await wait(1100);
    const info = await page.evaluate(() => ({ ovf: document.documentElement.scrollWidth - window.innerWidth, len: document.body.innerText.length }));
    await page.screenshot({ path: `${OUT}/idea${String(i).padStart(2, '0')}-${mode}.png` });
    console.log('idea', i, mode, lang, 'overflow', info.ovf, 'text', info.len);
    await page.close();
  }
}
await browser.close(); server.kill();
