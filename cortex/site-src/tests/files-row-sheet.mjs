// File row actions: tap opens, long-press opens the sheet, the sheet's delete asks once.
//
// The defect this exists for: every row carried two permanently visible buttons (rename, delete)
// costing 108 of 390 pixels on every row, with a delete one thumb-slip away from a filename.
// The actions now live in a bottom sheet: long-press on touch, the row's overflow on pointer
// devices. Two failure modes are checked explicitly, because this pattern ships with them:
// a long-press that also opens the file, and a confirm that lands at the top of the screen where
// a thumb holding the phone cannot reach it.
//
//   node tests/files-row-sheet.mjs                        (serves public/ on 8935)
//   BASE=https://cortex-datum.pages.dev node tests/files-row-sheet.mjs
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';

const BASE = process.env.BASE || 'http://localhost:8935';
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const UA = 'Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const server = BASE.includes('localhost') ? spawn('python3', ['-m', 'http.server', '8935', '--directory', 'public'], { stdio: 'ignore' }) : null;
if (server) await wait(900);

const fails = [];
const check = (ok, what, detail) => { if (!ok) fails.push(what + (detail ? ' - ' + detail : '')); console.log((ok ? 'ok   ' : 'FAIL ') + what + (detail && !ok ? ' - ' + detail : '')); };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', userDataDir: '/tmp/frs-' + Date.now(), args: ['--no-sandbox', '--disable-gpu'] });

const openFiles = async (p, lang) => {
  await p.setCacheEnabled(false);
  await p.evaluateOnNewDocument((l) => {
    localStorage.setItem('omni.lang', l); localStorage.setItem('omni.welcome', '1');
    sessionStorage.setItem('omni.unlocked', '1'); localStorage.setItem('aethon_splash_i', '0');
  }, lang);
  await p.goto(BASE + '/?cb=' + Date.now(), { waitUntil: 'domcontentloaded' }).catch(() => {});
  await wait(2600);
  const tapped = await p.evaluate((l) => {
    const label = l === 'ar' ? 'الملفات' : 'Files';
    const tile = [...document.querySelectorAll('button.app-icon')].find((e) => (e.textContent || '').includes(label));
    if (!tile) return false; tile.click(); return true;
  }, lang);
  await wait(4200); // past the app-open splash, so nothing below reads a fade
  return tapped;
};

const box = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, bottom: r.bottom }; }, sel);

try {
  // ---- phone, English
  const p = await b.newPage();
  await p.setUserAgent(UA);
  await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  check(await openFiles(p, 'en'), 'Files opens from its tile (en)');
  await p.evaluate(() => {
    const n = document.querySelector('#f-new-note'); if (n) n.click();
  });
  await wait(300);
  await p.type('#f-ask', 'sheet.txt');
  await p.keyboard.press('Enter');
  await wait(600);
  const rows0 = (await p.$$('.f-line')).length;
  check(rows0 >= 1, 'there is a row to act on', String(rows0));

  const perRow = await p.evaluate(() => ({
    old: document.querySelectorAll('[data-ren],[data-rm]').length,
    more: document.querySelectorAll('.f-more').length,
    acts: [...document.querySelectorAll('.f-line button')].filter((x) => !x.classList.contains('f-row')).length,
  }));
  check(perRow.old === 0, 'no permanent rename/delete buttons in the row', JSON.stringify(perRow));
  check(perRow.acts === perRow.more, 'each row carries exactly one action control', JSON.stringify(perRow));

  // long press
  const rb = await box(p, '.f-row[data-id]');
  const cx = Math.round(rb.x + rb.w / 2), cy = Math.round(rb.y + rb.h / 2);
  await p.touchscreen.touchStart(cx, cy);
  await wait(700);
  await p.touchscreen.touchEnd();
  await wait(400);
  const sheet = await p.$('.f-sheet');
  check(!!sheet, 'long-press opens the sheet');
  const opened = await p.evaluate(() => !!document.querySelector('.note-body textarea, textarea.note-text, .note-view'));
  check(!opened, 'long-press did not also open the file');
  const sb = await box(p, '.f-sheet');
  check(sb && 844 - sb.bottom < 80, 'the sheet sits at the bottom, within thumb reach', sb && String(844 - sb.bottom));
  check(!!(await p.$('#f-sh-ren')) && !!(await p.$('#f-sh-rm')), 'the sheet offers rename and delete');
  // Legibility: page text behind the sheet must not read through it. Measured on the live styles,
  // because a frame showed the storage notice legible through the sheet's lower area.
  const legible = await p.evaluate(() => {
    const sh = document.querySelector('.f-sheet'); const wrap = document.querySelector('.f-sheet-wrap');
    const cs = getComputedStyle(sh), cw = getComputedStyle(wrap);
    const m = (cs.backgroundColor || '').match(/rgba?\(([^)]+)\)/);
    const parts = m ? m[1].split(',').map((x) => parseFloat(x)) : [];
    const alpha = parts.length === 4 ? parts[3] : 1;
    const blur = cw.backdropFilter || cw.webkitBackdropFilter || 'none';
    return { alpha, blur };
  });
  check(legible.alpha >= 0.9, 'the sheet is opaque enough that page text cannot read through it', JSON.stringify(legible));
  check(legible.blur !== 'none', 'the backdrop behind the sheet is blurred', legible.blur);

  // delete asks once
  await p.click('#f-sh-rm');
  await wait(300);
  check((await p.evaluate(() => (document.querySelector('.f-sheet')?.textContent || ''))).includes('Sure?'), 'delete asks before deleting');
  check((await p.$$('.f-line')).length === rows0, 'nothing deleted on the first press');
  await p.click('#f-sh-del');
  await wait(500);
  check((await p.$$('.f-line')).length === rows0 - 1, 'the second press deletes');

  // plain tap still opens
  await p.evaluate(() => { document.querySelector('#f-new-note').click(); });
  await wait(300);
  await p.type('#f-ask', 'open.txt');
  await p.keyboard.press('Enter');
  await wait(600);
  await p.touchscreen.tap(cx, cy);
  await wait(800);
  check(await p.evaluate(() => !!document.querySelector('textarea, .note-view, .note-body')), 'a plain tap opens the file');

  // ---- phone, Arabic
  const p2 = await b.newPage();
  await p2.setUserAgent(UA);
  await p2.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  check(await openFiles(p2, 'ar'), 'Files opens from its tile (ar)');
  await p2.evaluate(() => { const n = document.querySelector('#f-new-note'); if (n) n.click(); });
  await wait(300);
  await p2.type('#f-ask', 'ورقة.txt');
  await p2.keyboard.press('Enter');
  await wait(600);
  const rb2 = await box(p2, '.f-row[data-id]');
  await p2.touchscreen.touchStart(Math.round(rb2.x + rb2.w / 2), Math.round(rb2.y + rb2.h / 2));
  await wait(700);
  await p2.touchscreen.touchEnd();
  await wait(400);
  const arSheet = await p2.evaluate(() => (document.querySelector('.f-sheet')?.textContent || '').replace(/\s+/g, ' ').trim());
  check(!!arSheet, 'the sheet opens in Arabic', arSheet);
  check(/[ء-ي]/.test(arSheet), 'the sheet speaks Arabic, not English', arSheet);
  const sb2 = await box(p2, '.f-sheet');
  check(sb2 && 844 - sb2.bottom < 80, 'the Arabic sheet sits at the bottom too');
  await p2.click('#f-sh-rm');
  await wait(300);
  const arConfirm = await p2.evaluate(() => (document.querySelector('.f-sheet')?.textContent || ''));
  check(arConfirm !== arSheet, 'Arabic delete asks before deleting');
  await p2.screenshot({ path: '/downloads/cortex-ar-row-sheet.png' });

  // ---- desktop: overflow button, and the same sheet
  const p3 = await b.newPage();
  await p3.setViewport({ width: 1280, height: 800 });
  check(await openFiles(p3, 'en'), 'Files opens (desktop)');
  await p3.evaluate(() => { document.querySelector('#f-new-note').click(); });
  await wait(300);
  await p3.type('#f-ask', 'desk.txt');
  await p3.keyboard.press('Enter');
  await wait(600);
  const moreVisible = await p3.evaluate(() => { const m = document.querySelector('.f-more'); if (!m) return false; const r = m.getBoundingClientRect(); return getComputedStyle(m).display !== 'none' && r.width > 0; });
  check(moreVisible, 'the overflow button is visible to a pointer');
  await p3.click('.f-more');
  await wait(300);
  check(!!(await p3.$('.f-sheet')), 'the overflow opens the same sheet');
} finally {
  await b.close();
  if (server) server.kill();
}
console.log(fails.length ? `\n${fails.length} failed` : '\nall passed');
process.exit(fails.length ? 1 : 0);
