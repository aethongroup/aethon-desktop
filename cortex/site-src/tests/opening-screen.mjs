// The opening screen's gate. It reads the app's OWN report instant ("[cortex] open up now="), never
// the page's first paint: the overlay's own fill satisfies fcp, so an fcp number is the splash.
// A backstop firing is a FAILED opening, not a slow one, and is never reported as a pass.
//   node tests/opening-screen.mjs                    fast + slow launch must both pass
//   node tests/opening-screen.mjs --fault-injection  adds the never-paints case; a backstop there is
//                                                   reported as an opening-rule violation (exit 2)
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';

const BASE = process.env.BASE || 'http://localhost:8899';
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const UA = 'Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const FLOOR = 600, SETTLE = 250, FADE = 450;
const fault = process.argv.includes('--fault-injection');

const server = BASE.includes('localhost') ? spawn('python3', ['-m', 'http.server', '8899', '--directory', 'public'], { stdio: 'ignore' }) : null;
if (server) await wait(900);

async function launch(delay) {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', userDataDir: '/tmp/gate-' + delay + '-' + Date.now(), args: ['--no-sandbox', '--disable-gpu'] });
  const page = await browser.newPage();
  await page.setUserAgent(UA);
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await page.setCacheEnabled(false);
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('omni.lang', 'en'); localStorage.setItem('omni.welcome', '1');
    sessionStorage.setItem('omni.unlocked', '1'); localStorage.setItem('aethon_splash_i', '0');
    const tick = () => {
      const o = document.getElementById('cortexopen');
      if (o) { const cs = getComputedStyle(o); if (!window.__g && (cs.visibility === 'hidden' || +cs.opacity === 0)) { window.__g = 1; console.log('[probe] gone now=' + Math.round(performance.now())); } }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const msgs = [];
  page.on('console', (m) => msgs.push(m.text()));
  await page.setRequestInterception(true);
  page.on('request', async (r) => { if (delay && r.url().includes('/app.js')) await wait(delay); r.continue().catch(() => {}); });
  await page.goto(BASE + '/?cb=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 90000 }).catch(() => {});
  await wait(delay + 3200);
  await browser.close();
  const num = (re) => { for (const t of msgs) { const m = t.match(re); if (m) return +m[1]; } return null; };
  return { up: num(/\[cortex\] open up now=(\d+)/), backstop: num(/\[cortex\] open backstop fired now=(\d+)/), gone: num(/\[probe\] gone now=(\d+)/) };
}

const fails = [];
const fast = await launch(0);
if (fast.up == null) fails.push('fast: the app never reported itself up');
if (fast.backstop != null) fails.push(`fast: the mark came down on the backstop at ${fast.backstop} ms (opening rule violated)`);
if (fast.gone == null) fails.push('fast: the mark never left');
if (fast.gone != null && fast.gone < FLOOR) fails.push(`fast: the mark left at ${fast.gone} ms, under the ${FLOOR} ms floor`);
if (fast.up != null && fast.gone != null && fast.gone <= fast.up) fails.push(`fast: the mark left at ${fast.gone} ms, at or before the app's report at ${fast.up} ms`);

const slow = await launch(3500);
if (slow.up == null) fails.push('slow: the app never reported itself up');
if (slow.backstop != null) fails.push(`slow: the mark came down on the backstop at ${slow.backstop} ms (opening rule violated)`);
if (slow.up != null && slow.gone != null && slow.gone < slow.up + SETTLE) fails.push(`slow: the mark left at ${slow.gone} ms, before the app's report plus the settle (${slow.up} + ${SETTLE} ms)`);

let violation = null;
if (fault) {
  const never = await launch(12000);
  if (never.backstop == null) violation = `fault injection: no backstop was logged, so the mark never came down at all (overlay gone: ${never.gone})`;
  else violation = `opening rule violated: the mark came down on the ${8000} ms backstop at ${never.backstop} ms over a page that had not painted`;
}

if (server) server.kill();
console.log(`fast launch: app report ${fast.up} ms, mark gone ${fast.gone} ms`);
console.log(`slow launch: app report ${slow.up} ms, mark gone ${slow.gone} ms (settle ${SETTLE} + fade ${FADE})`);
if (fault) console.log('fault injection: ' + (violation || 'no violation detected, which means the check is broken'));
if (fails.length) { console.error('opening screen gate FAILED:'); for (const f of fails) console.error(' - ' + f); process.exit(1); }
if (violation) { console.error(violation); process.exit(2); }
console.log('opening screen gate: passed (fast and slow). Paint evidence: node apppaint.mjs');
