import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const ROOT = '/home/sandbox/aethon/ferry';
const PORT = 8799;
const BASE = 'http://127.0.0.1:' + PORT;
const OUT = '/downloads';
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const big = '/tmp/holiday-clip.mp4';
const queued = '/tmp/photos-2026.zip';
if (!fs.existsSync(big)) fs.writeFileSync(big, Buffer.alloc(12 * 1024 * 1024, 9));
if (!fs.existsSync(queued)) fs.writeFileSync(queued, Buffer.alloc(180 * 1024, 7));

const DATA = '/tmp/ferry-mix-data';
fs.rmSync(DATA, { recursive: true, force: true });
fs.mkdirSync(DATA, { recursive: true });
const server = spawn(process.execPath, [path.join(ROOT, 'engine/node/ferry-server.js'), '--port', String(PORT), '--bind', '127.0.0.1', '--data', DATA], { stdio: 'ignore' });
for (let i = 0; i < 80; i++) {
  try { const r = await fetch(BASE + '/api/health'); if (r.ok) break; } catch (e) {}
  await wait(100);
}

const browser = await puppeteer.launch({
  executablePath: CHROME, headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--no-first-run', '--font-render-hinting=none', '--lang=ar']
});

const read = (page) => page.evaluate(() => {
  const modes = Array.from(document.querySelectorAll('.mx-mode')).map((b) => ({
    label: b.querySelector('.mx-label').textContent, on: b.className.indexOf('is-on') > -1
  }));
  const rows = Array.from(document.querySelectorAll('.mx-row')).map((r) => r.textContent.replace(/\s+/g, ' ').trim());
  const pct = document.querySelector('.mx-pct');
  return {
    dir: document.documentElement.getAttribute('dir'), theme: document.documentElement.getAttribute('data-theme'),
    modes, code: (document.querySelector('.mx-code') || {}).textContent || '',
    rows, pct: pct ? pct.textContent : '',
    addressOnScreen: /(\d{1,3}\.){3}\d{1,3}/.test(document.body.innerText),
    text: document.body.innerText.replace(/\s+/g, ' ')
  };
});

for (const theme of ['dark', 'light']) {
  const page = await browser.newPage();
  await page.setUserAgent(UA);
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const errs = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('pageerror', (e) => errs.push(String(e)));

  await page.goto(BASE + '/?lang=ar&mode=' + theme, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.mx', { timeout: 15000 });
  await wait(2200);

  // one real transfer, finished, so the device row is a device that really moved something
  const first = await page.$('#inFiles');
  await first.uploadFile(queued);
  for (let i = 0; i < 40; i++) { await wait(300); if (await page.evaluate(() => !!document.querySelector('.mx-row.is-device'))) break; }
  await wait(1000);
  await page.screenshot({ path: path.join(OUT, 'ferry-mix-' + theme + '-before.png'), type: 'png' });
  console.log('BEFORE ' + theme, JSON.stringify(await read(page)));

  // a real upload, slowed at the browser so the frame catches it moving, with a second file queued
  const cdp = await page.createCDPSession();
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 15, downloadThroughput: -1, uploadThroughput: 260 * 1024 });
  const inp = await page.$('#inFiles');
  await inp.uploadFile(big);
  let pct = 0;
  for (let i = 0; i < 90; i++) {
    await wait(400);
    pct = await page.evaluate(() => { const n = document.querySelector('.mx-pct'); return n ? parseInt(n.textContent, 10) || 0 : 0; });
    if (pct >= 18) break;
  }
  const inp2 = await page.$('#inFiles');
  await inp2.uploadFile(queued);
  await wait(2600);
  await page.screenshot({ path: path.join(OUT, 'ferry-mix-' + theme + '-during.png'), type: 'png' });
  console.log('DURING ' + theme, JSON.stringify(await read(page)));
  // the other two modes, for the record: the build is only as good as its least-checked screen
  if (theme === 'dark') {
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    for (const m of ['files', 'receive']) {
      await page.click('[data-row="mode-' + m + '"]');
      await wait(900);
      await page.screenshot({ path: path.join(OUT, 'ferry-mix-dark-' + m + '.png'), type: 'png' });
      console.log('MODE ' + m, JSON.stringify(await read(page)));
    }
  }
  console.log('ERRORS ' + theme, JSON.stringify(errs.slice(0, 6)));
  await page.close();
}
await browser.close();
server.kill();
