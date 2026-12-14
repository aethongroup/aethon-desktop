// A confirmation must be pressable twice on the control itself.
//
// Native confirm() draws nothing inside a WebView shell: the first press returns false and the
// control looks dead. This test presses a real button in real Chrome and requires, in order:
//   press 1 -> the control says so and nothing else happens
//   press 2 -> the action runs exactly once
//   press 1 then a press elsewhere -> the control goes back, action never runs
//   press 1 then 6.5s -> the control goes back, action never runs
// It also refuses a shipped file that still calls confirm() anywhere, so the guard cannot pass
// while a site was left behind.
//
// Run: node tests/confirm-two-press.mjs   (needs puppeteer-core and CHROME_BIN)
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';
const puppeteer = await import(process.env.PUPPETEER || '/tmp/forge/t/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js').then(m => m.default ?? m);

const files = ['src/063-console_default.mjs', 'dist/worker.mjs'];
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// 1. the shipped files: no confirm() left, and the controls that had one now arm.
for (const f of files) {
  const raw = readFileSync(f, 'utf8');
  const s = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const calls = [...s.matchAll(/(?<![\w.])confirm\s*\(/g)].length;
  const windowCalls = [...s.matchAll(/window\.confirm\s*\(/g)].length;
  ok(calls === 0 && windowCalls === 0, `${f}: no confirm() call left (${calls} bare, ${windowCalls} window)`);
}
const client = readFileSync('src/063-console_default.mjs', 'utf8');
ok((client.match(/armPress\(/g) || []).length >= 7, `src/063-console_default.mjs: ${(client.match(/armPress\(/g) || []).length} armPress sites (>=7)`);
const built = readFileSync('dist/worker.mjs', 'utf8');
ok(built.includes('armPress'), 'dist/worker.mjs carries the helper (the file the bundler uploads)');
const acct = client;

// 2. the helper, pressed for real.
const at = acct.indexOf('const armPress=');
if (at < 0) { console.log('FAIL: no armPress helper in the shipped file'); process.exit(1); }
const close = acct.indexOf('\n};', at);
if (close < 0) { console.log('FAIL: the armPress helper has no end'); process.exit(1); }
const fn = acct.slice(at + 'const armPress='.length, close + 3).trim().replace(/;$/, '');

const browser = await puppeteer.launch({ executablePath: CHROME, args: ['--no-sandbox'], headless: 'new' });
const page = await browser.newPage();
await page.setContent('<button id="b">Delete</button><button id="other">elsewhere</button>');
await page.evaluate((body) => {
  const T = (en) => en;
  window.__ran = 0;
  window.armPress = (0, eval)('(' + body + ')');
  const b = document.getElementById('b');
  b.addEventListener('click', () => { if (window.armPress(b, 'k', 'Delete it?', 'Press again to delete')) window.__ran++; });
}, fn);

const label = () => page.$eval('#b', b => b.textContent);
const ran = () => page.evaluate(() => window.__ran);

await page.click('#b');
ok((await label()) === 'Press again to delete', 'press 1: control changes its own wording');
ok((await ran()) === 0, 'press 1: action did not run');
await page.click('#b');
ok((await ran()) === 1, 'press 2: action ran once');

await page.click('#b');
await page.click('#other');
ok((await label()) === 'Delete', 'press elsewhere: control restored');
ok((await ran()) === 1, 'press elsewhere: action did not run');

await page.click('#b');
await new Promise(r => setTimeout(r, 6500));
ok((await label()) === 'Delete', 'after 6.5s: control restored');
ok((await ran()) === 1, 'after 6.5s: action did not run');

await browser.close();
console.log(fails ? `\n${fails} FAILED` : '\nall pressed checks passed');
process.exit(fails ? 1 : 0);
