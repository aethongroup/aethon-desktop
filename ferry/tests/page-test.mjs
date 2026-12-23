#!/usr/bin/env node
/* FERRY page test: the real page, in a real Chrome, against the real engine, with every request
 * that is not this engine's own origin refused - which is what a hotspot with no internet does.
 *
 *   node tests/page-test.mjs
 *
 * It checks what the person actually sees and does: the address and QR, the opening screen
 * leaving, an upload through the file picker, a drop, a theme change, a right-to-left language,
 * and it fails on any console error or any request that leaves the origin.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..');
const PORT = 8792;
const BASE = 'http://127.0.0.1:' + PORT;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'ferry-page-'));
const SHOTS = '/downloads';
const CHROME = process.env.CHROME || '/opt/google/chrome/google-chrome';

const results = [];
const ok = (n, d) => { results.push({ name: n, pass: true, detail: d }); console.log('PASS  ' + n + (d ? '  ' + d : '')); };
const bad = (n, d) => { results.push({ name: n, pass: false, detail: d }); console.log('FAIL  ' + n + (d ? '  ' + d : '')); };

async function main() {
  const server = spawn(process.execPath, [path.join(ROOT, 'engine/node/ferry-server.js'), '--port', String(PORT), '--bind', '127.0.0.1', '--data', DATA], { stdio: 'ignore' });
  for (let i = 0; i < 80; i++) {
    try { const r = await fetch(BASE + '/api/health'); if (r.ok) break; } catch (e) {}
    await new Promise((r) => setTimeout(r, 100));
  }

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--no-first-run', '--font-render-hinting=none', '--lang=en-US']
  });

  const page = await browser.newPage();
  const consoleErrors = [];
  const external = [];
  const sameOrigin = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => consoleErrors.push(String(e)));
  await page.setRequestInterception(true);
  page.on('request', (req) => {
    const url = req.url();
    if (url.startsWith(BASE) || url.startsWith('data:') || url.startsWith('blob:')) { sameOrigin.push(url); req.continue(); }
    else { external.push(url); req.abort(); }
  });

  try {
    await page.setViewport({ width: 412, height: 915, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    const t0 = Date.now();
    await page.waitForFunction(() => !document.getElementById('splash'), { timeout: 15000 });
    const splashMs = Date.now() - t0;
    ok('opening screen leaves once the app is on screen', splashMs + ' ms');

    const addr = await page.$eval('#addr', (n) => n.textContent.trim());
    if (/^http:\/\/\d+\.\d+\.\d+\.\d+:\d+$/.test(addr)) ok('the address is shown', addr);
    else bad('the address is shown', addr);

    const qrBoxes = await page.$eval('#qrBox', (n) => n.querySelectorAll('svg rect, svg path').length);
    if (qrBoxes > 1) ok('QR drawn in the address card', qrBoxes + ' svg nodes');
    else bad('QR drawn', qrBoxes + ' nodes');

    const build = await page.$eval('meta[name="build"]', (n) => n.getAttribute('content'));
    ok('build stamp in the page', build);

    /* ---- upload through the file picker, the path a person uses ---- */
    const srcFile = path.join(DATA, 'picker.bin');
    const payload = crypto.randomBytes(5 * 1024 * 1024 + 123);
    fs.writeFileSync(srcFile, payload);
    const wantSha = crypto.createHash('sha256').update(payload).digest('hex');
    const t1 = Date.now();
    const input = await page.$('#inFiles');
    await input.uploadFile(srcFile);
    await page.waitForFunction(() => document.querySelector('.row.is-done') != null, { timeout: 60000 });
    const uploadMs = Date.now() - t1;
    const inbox = await (await fetch(BASE + '/api/inbox')).json();
    const got = inbox.files.find((f) => f.name === 'picker.bin');
    const back = fs.readFileSync(path.join(DATA, 'inbox', 'picker.bin'));
    const gotSha = crypto.createHash('sha256').update(back).digest('hex');
    if (got && gotSha === wantSha) ok('a 5 MiB file picked in the browser arrives on the device', (payload.length / 1048576).toFixed(1) + ' MiB in ' + (uploadMs / 1000).toFixed(2) + 's, sha256 equal');
    else bad('picked file arrives', JSON.stringify(got));

    const progress = await page.$eval('.row.is-done .row-meta', (n) => n.textContent);
    if (/5\.0 MB/.test(progress)) ok('the row reports bytes, not a guess', progress.replace(/\s+/g, ' ').slice(0, 90));
    else bad('row reports bytes', progress);

    /* ---- a drop ---- */
    await page.evaluate(() => {
      const dt = new DataTransfer();
      dt.items.add(new File([new Uint8Array(256 * 1024)], 'dropped.bin', { type: 'application/octet-stream' }));
      document.getElementById('drop').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    });
    await page.waitForFunction(() => document.querySelectorAll('.row.is-done').length >= 2, { timeout: 30000 });
    const inbox2 = await (await fetch(BASE + '/api/inbox')).json();
    if (inbox2.files.some((f) => f.name === 'dropped.bin')) ok('a dropped file arrives');
    else bad('a dropped file arrives', JSON.stringify(inbox2.files.map((f) => f.name)));

    /* ---- screenshots: phone, dark ---- */
    await page.evaluate(() => { localStorage.setItem('ferry.mode', 'dark'); localStorage.setItem('ferry.lang', 'en'); });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !document.getElementById('splash'), { timeout: 15000 });
    await new Promise((r) => setTimeout(r, 400));
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: SHOTS + '/ferry-phone-dark.png' });
    ok('screenshot: phone, dark', SHOTS + '/ferry-phone-dark.png');

    await page.evaluate(() => { localStorage.setItem('ferry.mode', 'light'); });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !document.getElementById('splash'), { timeout: 15000 });
    await new Promise((r) => setTimeout(r, 400));
    await page.screenshot({ path: SHOTS + '/ferry-phone-light.png' });
    const themeAttr = await page.$eval('html', (n) => n.getAttribute('data-theme'));
    ok('screenshot: phone, light', SHOTS + '/ferry-phone-light.png (' + themeAttr + ')');

    /* ---- a right-to-left language ---- */
    await page.evaluate(() => { localStorage.setItem('ferry.mode', 'dark'); localStorage.setItem('ferry.lang', 'ar'); });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !document.getElementById('splash'), { timeout: 15000 });
    await new Promise((r) => setTimeout(r, 600));
    const dir = await page.$eval('html', (n) => n.getAttribute('dir'));
    /* The label has to be one the page still draws: this step used to read [data-t="dropTitle"], which the
     * two-pane layout removed, so the whole run died here on a missing element instead of reporting it.
     * A missing element is a finding, not an exception: name it and carry on with the rest of the checks. */
    const ARABIC_LABEL = '[data-t="chooseFiles"]';
    const arabic = await page.$eval(ARABIC_LABEL, (n) => n.textContent).catch(() => null);
    if (arabic === null) bad('Arabic: direction and text', 'the page draws no ' + ARABIC_LABEL + ' to read a label from');
    else if (dir === 'rtl' && /[\u0600-\u06FF]/.test(arabic)) ok('Arabic: direction and text', dir + ' · ' + arabic);
    else bad('Arabic: direction and text', dir + ' · ' + arabic);
    await page.screenshot({ path: SHOTS + '/ferry-phone-ar.png' });
    ok('screenshot: phone, Arabic', SHOTS + '/ferry-phone-ar.png');

    /* ---- wide screen ---- */
    await page.evaluate(() => { localStorage.setItem('ferry.lang', 'en'); localStorage.setItem('ferry.mode', 'dark'); });
    await page.setViewport({ width: 1280, height: 820, deviceScaleFactor: 1 });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !document.getElementById('splash'), { timeout: 15000 });
    await new Promise((r) => setTimeout(r, 400));
    await page.screenshot({ path: SHOTS + '/ferry-desktop-dark.png' });
    ok('screenshot: wide screen', SHOTS + '/ferry-desktop-dark.png');

    /* ---- the language sheet ---- */
    await page.click('#btnLang');
    await new Promise((r) => setTimeout(r, 300));
    const langRows = await page.$$eval('.lang-item', (ns) => ns.length);
    const listed = await page.evaluate(async () => (await (await fetch('i18n/index.json')).json()).count);
    if (langRows === listed && langRows > 1) ok('language sheet lists exactly the packs that exist', langRows + ' languages');
    else bad('language sheet', langRows + ' rows against ' + listed + ' listed');
    await page.screenshot({ path: SHOTS + '/ferry-languages.png' });
    await page.keyboard.press('Escape');
    await page.evaluate(() => document.getElementById('sheetClose').click());

    /* ---- privacy and terms ---- */
    for (const doc of ['privacy.html', 'terms.html', 'privacy.ar.html', 'terms.ar.html']) {
      const r = await fetch(BASE + '/' + doc);
      const html = await r.text();
      if (r.ok && html.length > 1500) ok('document served: ' + doc, html.length + ' bytes');
      else bad('document served: ' + doc, r.status + ' ' + html.length);
    }

    /* ---- the offline promise ---- */
    if (external.length === 0) ok('nothing left the origin', sameOrigin.length + ' requests, all to this engine');
    else bad('nothing left the origin', external.join(', '));
    if (consoleErrors.length === 0) ok('no console errors');
    else bad('no console errors', consoleErrors.slice(0, 3).join(' | '));
  } finally {
    await browser.close();
    server.kill('SIGTERM');
  }

  const failed = results.filter((r) => !r.pass);
  console.log('\n' + (results.length - failed.length) + '/' + results.length + ' checks passed');
  fs.writeFileSync(path.join(ROOT, 'tests/page-report.json'), JSON.stringify({ when: new Date().toISOString(), results }, null, 1));
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
