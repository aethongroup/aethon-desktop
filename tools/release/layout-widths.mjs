#!/usr/bin/env node
/* Two questions, measured in a browser: does a language choice survive a reload, and does the interface
 * survive a narrow phone in a language with long words?
 *
 * The language assertion comes first because the first run of this file measured Russian seven times and
 * Arabic three times while claiming seven different languages: writing localStorage and reloading did not
 * switch the app, and every number after that was about the wrong subject. A harness that silently measures
 * the wrong language is worse than no harness, so this one fails loudly before it measures a single pixel.
 *
 * The layout measurement is deliberately blunt: per language, per width, document overflow plus any visible
 * control whose box falls outside the viewport - excluding controls inside a strip that scrolls
 * horizontally, because a button at [305,411] in a 320 px scroll row is a scroll row doing its job, not a
 * clipped control.
 *
 * Run: node tools/release/layout-widths.mjs [url]
 */
import puppeteer from 'puppeteer';

/* Default to a local copy, not the deployed site. Every page load against the deployed site runs the
   Pages Function once per asset, and this gate loads the page twenty times (10 languages x 2 widths)
   on an allowance shared with real users. Serve prism/desk-src/app statically and point this at it:
   a layout pass never touches /api, so a static server is the whole requirement. Pass a URL to look
   somewhere else. */
const URL_ARG = process.argv[2] || 'http://127.0.0.1:8788/';
const LANGS = ['de', 'ru', 'hu', 'pl', 'fi', 'cs', 'tr', 'ar', 'he', 'fr'];
const WIDTHS = [320, 360];
const HEIGHT = 844;

const browser = await puppeteer.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
let failures = 0;
const widest = [];
const langProblems = [];
try {
  for (const lang of LANGS) {
    const page = await browser.newPage();
    await page.setViewport({ width: WIDTHS[0], height: HEIGHT, isMobile: true, hasTouch: true });
    await page.goto(URL_ARG, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForFunction(() => !!document.getElementById('app'), { timeout: 60000 });
    await new Promise((r) => setTimeout(r, 2000));

    // Switch language through the app's own picker, which is the path a user takes.
    const picked = await page.evaluate((l) => {
      const sel = document.getElementById('lsel');
      if (!sel) return { ok: false, why: 'no #lsel picker on the page' };
      sel.value = l;
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      return { ok: true };
    }, lang);
    if (!picked.ok) { langProblems.push(`${lang}: ${picked.why}`); continue; }
    await new Promise((r) => setTimeout(r, 1800));

    const afterPick = await page.evaluate(() => ({ htmlLang: document.documentElement.lang, stored: localStorage.getItem('prism-lang') }));
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForFunction(() => !!document.getElementById('app'), { timeout: 60000 });
    await new Promise((r) => setTimeout(r, 2000));
    const afterReload = await page.evaluate(() => ({ htmlLang: document.documentElement.lang, stored: localStorage.getItem('prism-lang') }));

    if (afterPick.htmlLang !== lang) langProblems.push(`${lang}: after picking, documentElement.lang is ${JSON.stringify(afterPick.htmlLang)}`);
    if (afterReload.htmlLang !== lang) langProblems.push(`${lang}: after reload, documentElement.lang is ${JSON.stringify(afterReload.htmlLang)} - the choice was not kept`);
    if (afterReload.stored !== lang) langProblems.push(`${lang}: after reload, localStorage prism-lang is ${JSON.stringify(afterReload.stored)}`);

    for (const width of WIDTHS) {
      await page.setViewport({ width, height: HEIGHT, isMobile: true, hasTouch: true });
      await new Promise((r) => setTimeout(r, 700));
      const m = await page.evaluate((w) => {
        const de = document.scrollingElement || document.documentElement;
        const overflow = de.scrollWidth - de.clientWidth;
        const scrolls = (el) => {
          for (let p = el.parentElement; p; p = p.parentElement) {
            const cs = getComputedStyle(p);
            if ((cs.overflowX === 'auto' || cs.overflowX === 'scroll') && p.scrollWidth > p.clientWidth + 1) return true;
          }
          return false;
        };
        const clipped = [];
        let widestBtn = { text: '', width: 0 };
        for (const el of document.querySelectorAll('button, [role="button"]')) {
          const cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden' || !el.offsetParent) continue;
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          const text = (el.textContent || '').trim();
          if (text.length > widestBtn.text.length) widestBtn = { text, width: Math.round(r.width) };
          if (r.right > w + 1 || r.left < -1) {
            if (scrolls(el)) continue;                     /* a scroll strip doing its job */
            clipped.push({ text, left: Math.round(r.left), right: Math.round(r.right) });
          }
        }
        const exp = document.getElementById('btnExport');
        const expRect = exp ? exp.getBoundingClientRect() : null;
        return {
          overflow, clipped: clipped.slice(0, 6), clippedCount: clipped.length, widestBtn,
          exportRight: expRect ? Math.round(expRect.right) : null,
          htmlLang: document.documentElement.lang,
        };
      }, width);
      const bad = m.overflow > 0 || m.clippedCount > 0 || m.htmlLang !== lang;
      if (bad) failures++;
      console.log(`${bad ? 'FAIL' : 'ok  '} ${lang} ${width}px lang=${m.htmlLang} overflow=${m.overflow} clipped=${m.clippedCount} exportRight=${m.exportRight}` +
        (m.clippedCount ? ' -> ' + m.clipped.map((c) => JSON.stringify(c.text) + ' [' + c.left + ',' + c.right + ']').join(', ') : ''));
      if (m.widestBtn.text) widest.push({ lang, width, ...m.widestBtn });
    }
    await page.close();
  }
} finally {
  await browser.close();
}
if (langProblems.length) {
  console.error('LANGUAGE CHOICE NOT KEPT:');
  for (const p of langProblems) console.error('  ' + p);
}
widest.sort((a, b) => b.text.length - a.text.length);
console.log('longest rendered label seen: ' + widest.slice(0, 3).map((w) => `${w.lang}@${w.width}px ${JSON.stringify(w.text)} (${w.width}px wide, ${w.text.length} chars)`).join('; '));
if (langProblems.length) { console.error('VERDICT FAIL [language-persistence]: the picker choice does not survive a reload'); process.exit(1); }
console.log(failures ? `VERDICT FAIL [layout]: ${failures} language/width combinations clip a control or overflow` : 'VERDICT PASS [layout]: no clipped control and no horizontal overflow in any measured language and width');
process.exit(failures ? 1 : 0);
