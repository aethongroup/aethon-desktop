import { spawn } from 'node:child_process';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const OUT = '/workspace/maktab/shots/dirs';
fs.mkdirSync(OUT, { recursive: true });
const server = spawn('node', ['server/server.mjs'], { cwd: '/workspace/maktab', stdio: 'ignore', env: { ...process.env, PORT: '4199' } });
const wait = (ms) => new Promise(r => setTimeout(r, ms));
await wait(1800);
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--hide-scrollbars'], headless: 'new' });
const only = process.argv.slice(2).map(Number);
for (let d = 1; d <= 10; d++) {
  if (only.length && !only.includes(d)) continue;
  for (const [mode, lang] of [['dark', 'ar'], ['light', 'en']]) {
    const page = await browser.newPage();
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
    await page.evaluateOnNewDocument((dir, theme, lg) => {
      localStorage.setItem('maktab.dir', String(dir));
      localStorage.setItem('maktab.theme', theme);
      localStorage.setItem('maktab.lang', lg);
    }, d, mode, lang);
    await page.goto('http://localhost:4199/', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.row, .m2-card, .m3-thread, .m4-card, .m5-row, .m6-item, .m7-card, .m8-row, .m9-row, .m10-row', { timeout: 8000 }).catch(() => {});
    await wait(900);
    await page.screenshot({ path: `${OUT}/dir${String(d).padStart(2, '0')}-${mode}.png` });
    console.log('shot', d, mode, lang);
    await page.close();
  }
}
await browser.close(); server.kill();
