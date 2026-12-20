import { spawn } from 'node:child_process';
import puppeteer from 'puppeteer-core';
const server = spawn('node', ['server/server.mjs'], { cwd: '/workspace/maktab', stdio: 'ignore', env: { ...process.env, PORT: '4200' } });
const wait = (ms) => new Promise(r => setTimeout(r, ms));
await wait(1700);
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const out = [];
for (let d = 1; d <= 10; d++) {
  for (const [mode, lang] of [['dark', 'ar'], ['light', 'en']]) {
    const page = await browser.newPage();
    await page.setViewport({ width: 390, height: 844 });
    await page.evaluateOnNewDocument((dir, th, lg) => { localStorage.setItem('maktab.dir', String(dir)); localStorage.setItem('maktab.theme', th); localStorage.setItem('maktab.lang', lg); }, d, mode, lang);
    await page.goto('http://localhost:4200/', { waitUntil: 'domcontentloaded' });
    await wait(900);
    const r = await page.evaluate(() => ({
      overflowX: document.documentElement.scrollWidth - window.innerWidth,
      textLen: document.body.innerText.replace(/\s+/g, ' ').trim().length,
      sample: document.body.innerText.replace(/\s+/g, ' ').slice(0, 70),
      buttons: document.querySelectorAll('[data-act]').length,
      dir: document.documentElement.dir,
    }));
    out.push({ d, mode, lang, ...r });
    await page.close();
  }
}
console.log(out.map(o => `${o.d}${o.mode[0]} ${o.dir} ovf:${o.overflowX} len:${o.textLen} btns:${o.buttons} :: ${o.sample}`).join('\n'));
await browser.close(); server.kill();
