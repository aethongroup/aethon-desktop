#!/usr/bin/env node
/* THE BROWSER HALF OF THE MARKUP RULE: no screen may print a tag as its text.
 *
 * On 1.5.321 the room's next-lesson line read «الدرس الجاي · <bdi dir="ltr">English</bdi>» on the phone and on the
 * computer, because bidi()'s markup was escaped downstream. check/rendered-markup.mjs holds the shape of that in the
 * build; this walks the real page and fails on any visible text that contains "<bdi", on every screen, at the phone
 * width and the desk width, in each language.
 *
 * Needs puppeteer and a chrome binary:
 *   node check/rendered-markup-sweep.mjs <base-url> [widths] [langs]
 *   node check/rendered-markup-sweep.mjs http://localhost:8080 390,1280 ar,en
 * Exits 1 when a screen prints a tag, 0 when none does.
 */
/* WHERE PUPPETEER COMES FROM IS THE RUNNER'S BUSINESS: PUPPETEER_MODULE names the package (default
   "puppeteer-core") and PUPPETEER_CHROME names the binary (default /usr/bin/google-chrome), so the same script runs
   on a machine that has it installed globally and on one that keeps it in a scratch directory. */
const puppeteer = (await import(process.env.PUPPETEER_MODULE || 'puppeteer-core')).default;
const CHROME = process.env.PUPPETEER_CHROME || '/usr/bin/google-chrome';

const BASE = process.argv[2] || 'http://localhost:8080';
const WIDTHS = (process.argv[3] || '390,1280').split(',').map(Number);
const LANGS = (process.argv[4] || 'ar,en').split(',');
const SCREENS = ['room', 'subjects', 'progress', 'books', 'settings', 'code', 'tools', 'classroom', 'office', 'welcome'];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const findTags = () => {
  const hits = [];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = walk.nextNode())) {
    const v = n.nodeValue || '';
    if (v.includes('<bdi') || v.includes('</bdi') || v.includes('&lt;bdi')) {
      const el = n.parentElement;
      const r = el ? el.getBoundingClientRect() : null;
      if (el && r && r.width > 0 && r.height > 0) hits.push({ text: v.replace(/\s+/g, ' ').trim().slice(0, 80), where: el.className || el.tagName });
    }
  }
  return hits;
};

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const found = [];
for (const lang of LANGS) {
  for (const width of WIDTHS) {
    const page = await browser.newPage();
    await page.setViewport({ width, height: width < 500 ? 844 : 900 });
    await page.evaluateOnNewDocument((lang) => {
      localStorage.setItem('ah.token', JSON.stringify('probe'));
      localStorage.setItem('ah.name', JSON.stringify('probe'));
      localStorage.setItem('ah.lang', JSON.stringify(lang));
    }, lang);
    await page.goto(BASE + '/#/room', { waitUntil: 'load' });
    await wait(3000);
    for (const s of SCREENS) {
      await page.evaluate((x) => { location.hash = '#/' + x; }, s);
      await wait(800);
      for (const h of await page.evaluate(findTags)) found.push({ lang, width, screen: s, ...h });
    }
    await page.close();
  }
}
await browser.close();
if (found.length) {
  for (const f of found.slice(0, 20)) console.error(`FAIL: ${f.lang} ${f.width} ${f.screen} prints its own tag: "${f.text}" in ${f.where}`);
  console.error(`${found.length} line(s) print a tag as text`);
  process.exit(1);
}
console.log(`rendered markup sweep: no screen prints a tag as its text (${LANGS.length} languages x ${WIDTHS.length} widths x ${SCREENS.length} screens)`);
