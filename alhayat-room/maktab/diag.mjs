import { spawn } from 'node:child_process';
import puppeteer from 'puppeteer-core';
const server = spawn('node', ['server/server.mjs'], { cwd: '/workspace/maktab', stdio: 'ignore', env: { ...process.env, PORT: '4190' } });
const wait = (ms) => new Promise(r => setTimeout(r, ms));
await wait(1600);
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
await page.goto('http://localhost:4190/', { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.msg');
await wait(800);
const info = await page.evaluate(() => {
  const b = document.querySelector('.msg .bubble');
  const cs = getComputedStyle(b);
  const range = document.createRange();
  range.selectNodeContents(b);
  const rects = [...range.getClientRects()].map(r => ({ top: Math.round(r.top), bottom: Math.round(r.bottom), height: Math.round(r.height) }));
  const children = [...b.children].length;
  return {
    text: b.textContent.slice(0, 40),
    lineHeight: cs.lineHeight, fontSize: cs.fontSize, whiteSpace: cs.whiteSpace, position: cs.position,
    height: b.clientHeight, scrollHeight: b.scrollHeight, childElements: children,
    lines: rects, fontFamily: cs.fontFamily.slice(0, 90),
  };
});
console.log(JSON.stringify(info, null, 1));
await browser.close(); server.kill();
