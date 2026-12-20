import { spawn } from 'node:child_process';
import puppeteer from 'puppeteer-core';
const server = spawn('node', ['server/server.mjs'], { cwd: '/workspace/maktab', stdio: 'ignore', env: { ...process.env, PORT: '4201' } });
const wait = (ms) => new Promise(r => setTimeout(r, ms));
await wait(1700);
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
for (const d of [5, 9]) {
  for (const [mode, lang] of [['dark','ar'],['light','en']]) {
    const page = await browser.newPage();
    await page.setViewport({ width: 390, height: 844 });
    await page.evaluateOnNewDocument((dir, th, lg) => { localStorage.setItem('maktab.dir', String(dir)); localStorage.setItem('maktab.theme', th); localStorage.setItem('maktab.lang', lg); }, d, mode, lang);
    await page.goto('http://localhost:4201/', { waitUntil: 'domcontentloaded' });
    await wait(800);
    const r = await page.evaluate(() => {
      const clipped = [...document.querySelectorAll('.m5-ch span, .m5-st, .m5-name, .d-name, .d-time')]
        .filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent.trim().slice(0, 18));
      const overlap = (() => {
        const rows = [...document.querySelectorAll('.m9-row, .m5-row')];
        for (const row of rows) {
          const name = row.querySelector('.d-name, .m5-name');
          const time = row.querySelector('.d-time, .m5-wait');
          if (!name || !time) continue;
          const a = name.getBoundingClientRect(), b = time.getBoundingClientRect();
          const hit = a.right > b.left + 1 && b.right > a.left + 1 && a.bottom > b.top + 1 && b.bottom > a.top + 1;
          if (hit) return name.textContent.trim().slice(0, 16) + ' / ' + time.textContent.trim();
        }
        return null;
      })();
      return { clipped, overlap, overflow: document.documentElement.scrollWidth - window.innerWidth };
    });
    console.log(d, mode, lang, JSON.stringify(r));
    await page.close();
  }
}
await browser.close(); server.kill();
