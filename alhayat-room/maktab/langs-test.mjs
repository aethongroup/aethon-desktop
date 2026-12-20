import { spawn } from 'node:child_process';
import puppeteer from 'puppeteer-core';
const server = spawn('node', ['server/server.mjs'], { cwd: '/workspace/maktab', stdio: 'ignore', env: { ...process.env, PORT: '4192' } });
const wait = (ms) => new Promise(r => setTimeout(r, ms));
await wait(1600);
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
const errs = [];
page.on('pageerror', e => errs.push(e.message));
const sample = ['de', 'ja', 'he', 'hi', 'zh-CN', 'fa'];
const out = [];
for (const code of sample) {
  await page.evaluateOnNewDocument((c) => localStorage.setItem('maktab.lang', c), code);
  await page.goto('http://localhost:4192/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.row', { timeout: 8000 }).catch(() => {});
  await wait(700);
  const info = await page.evaluate(() => {
    const nav = [...document.querySelectorAll('.navbtn')].map(b => b.getAttribute('title'));
    const labels = [...document.querySelectorAll('.mob-nav span')].map(s => s.textContent);
    const overflow = document.documentElement.scrollWidth - window.innerWidth;
    const raw = [...document.querySelectorAll('.chip, .wsname, .live')].map(e => e.textContent.trim()).filter(t => /^[a-z_]+$/.test(t));
    return { dir: document.documentElement.dir, nav, labels, overflow, raw, title: document.title };
  });
  out.push({ code, ...info });
}
console.log(JSON.stringify(out, null, 1));
console.log('errors', errs);
await browser.close(); server.kill();
