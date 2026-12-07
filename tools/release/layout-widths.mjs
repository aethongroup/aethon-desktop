#!/usr/bin/env node
/* Does the interface survive a narrow phone in a language with long words?
 *
 * Our suite measured pixels of the opening screen and never measured layout in a long language at 320 px,
 * which is where the v54 hunt found three real defects: a tab row running off the right edge, the Export
 * button pushed off-screen in German, Russian and Hungarian, and track controls clipped at the left edge.
 *
 * The measurement is the point, so it is deliberately blunt: for each language, at each width, count the
 * visible buttons whose box falls outside the viewport and any horizontal overflow of the document. A
 * language is included for the length of its words, not because anyone speaks it - and the run reports
 * which language produced the widest label, so the next person knows where the margin actually went.
 *
 * Run: node tools/release/layout-widths.mjs [url]
 */
import puppeteer from 'puppeteer';

const URL_ARG = process.argv[2] || 'https://prism-axd.pages.dev/';
const LANGS = ['de', 'ru', 'hu', 'pl', 'fi', 'cs', 'tr', 'ar', 'he', 'fr'];
const WIDTHS = [320, 360];
const HEIGHT = 844;

const browser = await puppeteer.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
let failures = 0;
const widest = [];
try {
  for (const lang of LANGS) {
    const page = await browser.newPage();
    await page.setViewport({ width: WIDTHS[0], height: HEIGHT, isMobile: true, hasTouch: true });
    await page.goto(URL_ARG, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.evaluate((l) => { try { localStorage.setItem('prism-lang', l); } catch (e) {} }, lang);
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 120000 });
    // the opening screen comes down on its own; wait for the app, not a fixed sleep
    await page.waitForFunction(() => !!document.getElementById('app'), { timeout: 60000 });
    await new Promise((r) => setTimeout(r, 2500));
    for (const width of WIDTHS) {
      await page.setViewport({ width, height: HEIGHT, isMobile: true, hasTouch: true });
      await new Promise((r) => setTimeout(r, 600));
      const m = await page.evaluate((w) => {
        const de = document.scrollingElement || document.documentElement;
        const overflow = de.scrollWidth - de.clientWidth;
        const clipped = [];
        let widestBtn = { text: '', width: 0 };
        for (const el of document.querySelectorAll('button, [role="button"], .tab, .chip')) {
          const cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden' || !el.offsetParent) continue;
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          const text = (el.textContent || '').trim();
          if (text.length > widestBtn.text.length) widestBtn = { text, width: Math.round(r.width) };
          if (r.right > w + 1 || r.left < -1) clipped.push({ text, left: Math.round(r.left), right: Math.round(r.right) });
        }
        const exp = document.getElementById('btnExport');
        const expRect = exp ? exp.getBoundingClientRect() : null;
        return {
          overflow, clipped: clipped.slice(0, 6), clippedCount: clipped.length, widestBtn,
          exportRight: expRect ? Math.round(expRect.right) : null,
        };
      }, width);
      const bad = m.overflow > 0 || m.clippedCount > 0;
      if (bad) failures++;
      console.log(`${bad ? 'FAIL' : 'ok  '} ${lang} ${width}px overflow=${m.overflow} clipped=${m.clippedCount} exportRight=${m.exportRight}` +
        (m.clippedCount ? ' -> ' + m.clipped.map((c) => JSON.stringify(c.text) + ' [' + c.left + ',' + c.right + ']').join(', ') : ''));
      if (m.widestBtn.text) widest.push({ lang, width, ...m.widestBtn });
    }
    await page.close();
  }
} finally {
  await browser.close();
}
widest.sort((a, b) => b.text.length - a.text.length);
console.log('longest rendered label seen: ' + widest.slice(0, 3).map((w) => `${w.lang}@${w.width}px ${JSON.stringify(w.text)} (${w.width}px wide, ${w.text.length} chars)`).join('; '));
console.log(failures ? `VERDICT FAIL [layout]: ${failures} language/width combinations clip a control or overflow` : 'VERDICT PASS [layout]: no clipped control and no horizontal overflow in any measured language and width');
process.exit(failures ? 1 : 0);
