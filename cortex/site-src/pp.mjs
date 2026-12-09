// Screenshot a URL with headless Chrome. Usage: node pp.mjs <url> <out.png> [mobile|desktop] [clicks...]
import puppeteer from 'puppeteer-core';

const [url, out, mode = 'mobile', ...actions] = process.argv.slice(2);
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--hide-scrollbars'],
});
const page = await browser.newPage();
await page.setViewport(mode === 'desktop'
  ? { width: 1280, height: 800, deviceScaleFactor: 1 }
  : { width: 390, height: 844, deviceScaleFactor: 2 });
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
await page.goto(url, { waitUntil: 'networkidle2', timeout: 45000 });
await new Promise(r => setTimeout(r, 2600));
for (const a of actions) {
  try { await page.click(a); await new Promise(r => setTimeout(r, 1200)); }
  catch (e) { errors.push('click failed ' + a + ': ' + e.message); }
}
await page.screenshot({ path: out });
console.log(JSON.stringify({ out, errors: errors.slice(0, 8) }));
await browser.close();
