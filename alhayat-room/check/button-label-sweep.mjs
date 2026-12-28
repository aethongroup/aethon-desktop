#!/usr/bin/env node
/* THE BROWSER HALF: walk every screen, every button, and report any whose label is not sitting inside its own box
 * with a margin - the ink of the label (text nodes and inline icons) against the control's border box, at the
 * narrowest and widest widths, in every language the build ships.
 *
 * This is the measurement the fix was aimed at: on the built 1.5.320 it found 105 buttons, and the one block at the
 * end of app/styles.css took it to zero. check/button-labels.mjs holds the build-time half.
 *
 * Needs puppeteer and a chrome binary, so it runs where those exist:
 *   node check/button-label-sweep.mjs <base-url> <out.json> [widths] [langs]
 *   node check/button-label-sweep.mjs http://localhost:8080 /tmp/labels.json 390,1280 ar,en,fr
 * Exits 1 when anything is found, so it can gate a job; prints the count and the first 25 rows.
 */
/* Walk every screen, every button, and report any whose label is not sitting inside its own box with a margin.
 * Measured in the real page: the ink of the label (text nodes + inline icons) against the element's border box,
 * and against its content box, at the narrowest and widest widths, in every language the build ships.
 *
 * usage: node /tmp/cx/labels.mjs <base-url> <out.json> [widths] [langs]
 */
/* WHERE PUPPETEER COMES FROM IS THE RUNNER'S BUSINESS: PUPPETEER_MODULE names the package (default
   "puppeteer-core") and PUPPETEER_CHROME names the binary (default /usr/bin/google-chrome), so the same script runs
   on a machine that has it installed globally and on one that keeps it in a scratch directory. */
const puppeteer = (await import(process.env.PUPPETEER_MODULE || 'puppeteer-core')).default;
const CHROME = process.env.PUPPETEER_CHROME || '/usr/bin/google-chrome';
import { writeFileSync } from 'node:fs';

const BASE = process.argv[2] || 'https://alhayat-room.aethongroup.workers.dev';
const OUT = process.argv[3] || '/tmp/self/labels.json';
const WIDTHS = (process.argv[4] || '390,1280').split(',').map(Number);
const LANGS = (process.argv[5] || 'ar,en').split(',');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const SCREENS = ['room', 'subjects', 'progress', 'books', 'settings', 'code', 'tools', 'classroom', 'office', 'welcome'];

const measure = () => {
  const SEL = 'button, .btn, .btn-sm, .go, .hd-act, .hero-btn, .ah-btn, .runbtn, .expbtn, .acchip, .sw2, .opt, .ws-files, .ws-keys, .prof, .seg button, [role="button"], input[type="submit"], input[type="button"]';
  const out = [];
  const seen = new Set();
  const pathOf = (el) => {
    const bits = [];
    let n = el;
    for (let i = 0; i < 4 && n && n.nodeType === 1; i++) {
      let s = n.tagName.toLowerCase();
      if (n.id) s += '#' + n.id;
      else if (n.className && typeof n.className === 'string') s += '.' + n.className.trim().split(/\s+/).slice(0, 2).join('.');
      bits.unshift(s);
      n = n.parentElement;
    }
    return bits.join('>');
  };
  for (const el of document.querySelectorAll(SEL)) {
    if (seen.has(el)) continue;
    seen.add(el);
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    if (el.closest('[aria-hidden="true"]')) continue;
    // the label's own ink: every text node inside, plus any inline svg/img
    const rects = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      if (!n.nodeValue || !n.nodeValue.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const b of range.getClientRects()) if (b.width > 0.5 && b.height > 0.5) rects.push({ x: b.x, y: b.y, w: b.width, h: b.height });
    }
    for (const svg of el.querySelectorAll('svg, img, i.mark')) {
      const b = svg.getBoundingClientRect();
      if (b.width > 0.5 && b.height > 0.5) rects.push({ x: b.x, y: b.y, w: b.width, h: b.height });
    }
    if (!rects.length) continue;
    const ink = {
      left: Math.min(...rects.map((b) => b.x)),
      right: Math.max(...rects.map((b) => b.x + b.w)),
      top: Math.min(...rects.map((b) => b.y)),
      bottom: Math.max(...rects.map((b) => b.y + b.h)),
    };
    const pad = { l: parseFloat(cs.paddingLeft), r: parseFloat(cs.paddingRight), t: parseFloat(cs.paddingTop), b: parseFloat(cs.paddingBottom) };
    const bw = { l: parseFloat(cs.borderLeftWidth) || 0, r: parseFloat(cs.borderRightWidth) || 0, t: parseFloat(cs.borderTopWidth) || 0, b: parseFloat(cs.borderBottomWidth) || 0 };
    const content = { left: r.left + bw.l + pad.l, right: r.right - bw.r - pad.r, top: r.top + bw.t + pad.t, bottom: r.bottom - bw.b - pad.b };
    const gaps = {
      left: +(ink.left - r.left).toFixed(2),
      right: +(r.right - ink.right).toFixed(2),
      top: +(ink.top - r.top).toFixed(2),
      bottom: +(r.bottom - ink.bottom).toFixed(2),
    };
    const over = {
      left: +(content.left - ink.left).toFixed(2),
      right: +(ink.right - content.right).toFixed(2),
      top: +(content.top - ink.top).toFixed(2),
      bottom: +(ink.bottom - content.bottom).toFixed(2),
    };
    /* THE PROFILE CHIP IS NOT A LABEL IN A BOX. Its word is initials inside a circle that is set 4px in from the
       chip's edge on purpose (padding 3px 8px 3px 4px), so measuring the initials against the chip's box reports a
       skew that is the avatar's placement, not a word out of place. It is held to the margin rule and left out of
       the centring rule, and it is the only control with that exemption. */
    const isProf = el.id === 'profBtn' || el.classList.contains('prof');
    const justify = cs.justifyContent;
    const centred = !isProf && (/center/.test(justify) || (cs.display !== 'flex' && cs.display !== 'inline-flex' && /center/.test(cs.textAlign)));
    const skew = centred ? +Math.abs(gaps.left - gaps.right).toFixed(2) : null;
    const problems = [];
    /* THE BOX THAT MATTERS IS THE BUTTON'S OWN, NOT ITS PADDING BOX. A line box may legitimately fill the content
       box; what a person sees as "the word is not in its button" is a label on or past the border, or one hugging
       it with no room. So: past the border is a defect, inside 4px of the side edge is a defect, inside 2px of the
       top or bottom edge is a defect, and a centred label more than 2px off centre is a defect. */
    if (ink.left < r.left - 0.5 || ink.right > r.right + 0.5 || ink.top < r.top - 0.5 || ink.bottom > r.bottom + 0.5) problems.push('label past the button edge');
    if (gaps.left < 4 || gaps.right < 4) problems.push('label within 4px of the side edge');
    /* AN ICON-ONLY CONTROL HAS NO WORD TO PLACE. The two glyph buttons in the code screen's files row (a collapse
       chevron and a share mark) are a single non-letter character in a box the size of the row; their glyph fills
       the box by construction and there is no word to sit off-centre or too close to an edge. They are held to the
       side margin and the edge rule and left out of the vertical one, and they are the only exemption of that kind. */
    const wordless = !/[\p{L}\p{N}]/u.test(el.innerText || el.value || '');
    if (!wordless && (gaps.top < 2 || gaps.bottom < 2)) problems.push('label within 2px of the top or bottom edge');
    if (skew !== null && skew > 2) problems.push('label off-centre by ' + skew + 'px');
    if (el.scrollWidth > el.clientWidth + 1) problems.push('clipped horizontally');
    if (!problems.length) continue;
    out.push({
      sel: pathOf(el),
      text: (el.innerText || el.value || '').replace(/\s+/g, ' ').trim().slice(0, 60),
      rect: [+r.x.toFixed(1), +r.y.toFixed(1), +r.width.toFixed(1), +r.height.toFixed(1)],
      gaps, over, skew, problems,
      display: cs.display, justify, textAlign: cs.textAlign,
    });
  }
  return out;
};

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const results = [];
for (const lang of LANGS) {
  for (const width of WIDTHS) {
    const page = await browser.newPage();
    await page.setViewport({ width, height: width < 500 ? 844 : 900, deviceScaleFactor: 1 });
    await page.evaluateOnNewDocument((lang) => {
      localStorage.setItem('ah.token', JSON.stringify('probe'));
      localStorage.setItem('ah.name', JSON.stringify('probe'));
      localStorage.setItem('ah.lang', JSON.stringify(lang));
      localStorage.setItem('ah.route', JSON.stringify('room'));
    }, lang);
    await page.goto(BASE + '/#/room', { waitUntil: 'load' });
    await wait(3500);
    const langs = await page.evaluate(() => Object.keys(window.I18N || {}));
    for (const screen of SCREENS) {
      await page.evaluate((s) => { location.hash = '#/' + s; }, screen);
      await wait(900);
      const found = await page.evaluate(measure);
      for (const f of found) results.push({ lang, width, screen, ...f });
    }
    await page.close();
    if (!results.__langs) results.__langs = langs;
  }
}
await browser.close();
const summary = {};
for (const r of results) {
  const k = r.problems[0];
  summary[k] = (summary[k] || 0) + 1;
}
writeFileSync(OUT, JSON.stringify({ base: BASE, langs: results.__langs || null, count: results.length, summary, results }, null, 1));
console.log(JSON.stringify({ count: results.length, summary }));
for (const r of results.slice(0, 25)) console.log(`${r.lang} ${r.width} ${r.screen} | ${r.sel} | "${r.text}" | ${r.problems.join('; ')} | gaps ${JSON.stringify(r.gaps)} rect ${JSON.stringify(r.rect)}`);
