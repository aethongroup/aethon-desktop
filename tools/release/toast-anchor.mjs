#!/usr/bin/env node
/* Is the toast above the bars, in every language and every width?
 *
 * The toast used to be pinned by five hardcoded bottom values (8, 18, 72 and 112px at different breakpoints).
 * A bar's height is not a constant: the mode bar wraps at narrow widths and grows when the label is longer in
 * German or Russian, and the video transport bar only exists with a clip on the timeline. So a fixed number is
 * right at the size it was tuned at and wrong somewhere else, which is the kind of wrong nobody reports.
 *
 * What this asserts, per viewport and per mode, in several languages:
 *   - the toast's bottom edge is between 6 and 22px above the top of the lowest bottom-anchored bar
 *   - the toast does not overlap that bar at all
 *   - the toast is fully inside the viewport
 *
 * Run: node tools/release/toast-anchor.mjs <url>
 */
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const url = process.argv.slice(2).find((a) => a.startsWith('http'));
if (!url) { console.error('usage: toast-anchor.mjs <url>'); process.exit(2); }
const executablePath = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) => fs.existsSync(p));
if (!executablePath) { console.error('FAIL [toast-anchor]: no Chrome on this machine'); process.exit(2); }

const FULL = process.argv.includes('--full');
const VIEWPORTS = FULL
  ? [{ width: 320, height: 640 }, { width: 360, height: 800 }, { width: 390, height: 844 },
     { width: 414, height: 896 }, { width: 844, height: 390 }, { width: 768, height: 1024 }]
  : [{ width: 320, height: 640 }, { width: 390, height: 844 }, { width: 844, height: 390 }];
const LANGS = FULL ? ['en', 'de', 'ru', 'ar'] : ['en', 'de'];

const browser = await puppeteer.launch({ executablePath, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const rows = [];
const problems = [];
try {
  const page = await browser.newPage();
  for (const vp of VIEWPORTS) {
    await page.setViewport({ ...vp, deviceScaleFactor: 1, isMobile: vp.width < 500, hasTouch: vp.width < 500 });
    await page.goto(url, { waitUntil: 'load' });
    await new Promise((r) => setTimeout(r, 1500));
    for (const lang of LANGS) {
      await page.evaluate((l) => { if (typeof setLang === 'function') setLang(l); }, lang);
      await new Promise((r) => setTimeout(r, 400));
      const modes = await page.evaluate(() => [...document.querySelectorAll('#modeBar button')].map((b) => b.dataset.mode));
      for (const mode of modes) {
        await page.evaluate((m) => { const el = document.querySelector('#modeBar button[data-mode="' + m + '"]'); if (el) el.click(); }, mode);
        await new Promise((r) => setTimeout(r, 350));
        /* The toast slides in with a .3s transform transition, so measuring in the same task as the call reads
           the pre-animation rect. Fire it, let the transition settle, then measure. */
        const fired = await page.evaluate(() => {
          if (typeof toast !== 'function') return false;
          toast('Saved to your project');
          return true;
        });
        if (!fired) { problems.push(`${vp.width}x${vp.height} ${lang} ${mode}: no toast() in the page`); continue; }
        await new Promise((r) => setTimeout(r, 450));
        const m = await page.evaluate(() => {
          const t = document.getElementById('toast').getBoundingClientRect();
          const vh = innerHeight, vw = innerWidth;
          let lowestTop = null, barH = 0, barId = '';
          for (const el of document.body.querySelectorAll('*')) {
            if (el.id === 'toast') continue;
            const cs = getComputedStyle(el);
            if (cs.position !== 'fixed' && cs.position !== 'sticky') continue;
            if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) continue;
            const r = el.getBoundingClientRect();
            if (r.height < 20 || r.height > vh * 0.4) continue;
            if (r.width < vw * 0.4) continue;
            if (r.bottom < vh - 4 || r.top > vh) continue;
            if (lowestTop === null || r.top < lowestTop) { lowestTop = r.top; barId = el.id || 'unnamed'; }
            barH = Math.max(barH, r.height);
          }
          return {
            gap: lowestTop === null ? null : Math.round(lowestTop - t.bottom),
            toastBottom: Math.round(t.bottom), toastTop: Math.round(t.top), vh,
            bar: barId, barH: Math.round(barH),
            lift: getComputedStyle(document.documentElement).getPropertyValue('--toast-lift').trim(),
          };
        });
        const label = `${vp.width}x${vp.height} ${lang} ${mode}`;
        if (m.error) { problems.push(`${label}: ${m.error}`); continue; }
        rows.push(`${label} bar=${m.bar}(${m.barH}px) lift=${m.lift || 'unset'} gap=${m.gap}px`);
        /* A layout with no bottom row (the wide desktop shell puts its tools in a side rail) has nothing to
           clear; the toast only has to be inside the viewport there. */
        if (m.gap === null) { if (m.toastBottom > m.vh) problems.push(`${label}: no bottom bar and the toast is below the fold`); }
        else if (m.gap < 6 || m.gap > 22) problems.push(`${label}: toast bottom is ${m.gap}px from the bar (want 6-22)`);
        if (m.toastTop < 0) problems.push(`${label}: the toast runs off the top of the viewport`);
      }
    }
  }
} finally {
  await browser.close();
}
const show = rows.length > 40 ? rows.filter((_, i) => i % Math.ceil(rows.length / 40) === 0) : rows;
for (const r of show) console.log('  ' + r);
if (problems.length) {
  console.error(`VERDICT FAIL [toast-anchor]: ${problems.length} of ${rows.length} cases`);
  for (const p of problems.slice(0, 12)) console.error('  - ' + p);
  process.exit(1);
}
console.error(`VERDICT PASS [toast-anchor]: ${rows.length} cases, toast clears every bottom bar by 6-22px`);
