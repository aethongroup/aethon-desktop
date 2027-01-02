// DOES THE APP ACTUALLY START ON THE HOST, FOR THE PERSON WHO OPENS IT?
//
// The complaint was about cortex-datum, not about a tree: the page painted, the cover came down, and the
// sentence said CORTEX could not start. Everything proven in a local harness says nothing about that, and
// a 200 from the host says nothing either - the host answered 200 the whole time the app was blank. So
// this checks RENDERED STATE on the deployed site, in browsers that carry the stored values real people
// carry, and it reads what the host serves after a cache-defeating load rather than a remembered build id.
//
// Three cases:
//   fresh    nothing stored - the ordinary visitor. The home view must be visible, no sentence, and
//            body[data-desk] must be absent (a visitor who never chose a desk must not be in one).
//   legacy   omni.deskMode "true", the boolean an older build kept. The home view must be visible and
//            there must be no sentence. This is the state that produced the blank screen.
//   orbit    omni.deskMode "orbit", a real layout. The desk must render and there must be no sentence.
//
// Usage: node tests/host-starts.mjs [origin]        (default https://cortex-datum.pages.dev)
// Exit: 0 all three hold; 1 one does not; 3 could not run.
import puppeteer from 'puppeteer-core';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ORIGIN = (process.argv[2] || process.env.HOST_ORIGIN || 'https://cortex-datum.pages.dev').replace(/\/$/, '');
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function look(stored) {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', userDataDir: mkdtempSync(join(tmpdir(), 'hoststart-')), args: ['--no-sandbox', '--disable-gpu'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 800 });
  await page.setCacheEnabled(false);
  await page.evaluateOnNewDocument((v) => {
    localStorage.setItem('omni.lang', 'en');
    localStorage.setItem('omni.welcome', '1');
    sessionStorage.setItem('omni.unlocked', '1');
    if (v !== null) localStorage.setItem('omni.deskMode', v);
  }, stored);
  const url = ORIGIN + '/?cb=' + Date.now();
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 }).catch(() => {});
  await wait(11000);
  const state = await page.evaluate(() => {
    const vis = (el) => { if (!el) return false; const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0; };
    const said = document.getElementById('cortexopen-failed');
    const home = document.querySelector('.home.os');
    return {
      homeVisible: vis(home),
      deskVisible: vis(document.getElementById('deskroot')),
      deskAttr: document.body.dataset.desk || '(none)',
      said: !!said,
      text: said ? said.textContent.trim() : '',
      bodyText: document.body.innerText.replace(/\s+/g, ' ').trim().slice(0, 120)
    };
  });
  await browser.close();
  return state;
}

async function servedBuild() {
  try {
    const r = await fetch(ORIGIN + '/version.json?cb=' + Date.now(), { cache: 'no-store' });
    const j = await r.json();
    return j.build + ' version ' + j.version;
  } catch (e) { return 'could not read: ' + e.message; }
}

const fails = [];
let build, fresh, legacy, orbit;
try {
  build = await servedBuild();
  fresh = await look(null);
  legacy = await look('true');
  orbit = await look(JSON.stringify('orbit'));
} catch (e) {
  console.error('COULD NOT RUN: ' + e.message);
  process.exit(3);
}

const sentence = /could not start|could not start|has not shown itself/i;
if (!fresh.homeVisible) fails.push('fresh: the home view is not visible on the host - body="' + fresh.bodyText + '"');
if (fresh.said) fails.push('fresh: the cover spoke over the host: "' + fresh.text.slice(0, 90) + '"');
if (fresh.deskAttr !== '(none)') fails.push('fresh: body[data-desk] is "' + fresh.deskAttr + '" for a browser that never chose a desk');
if (legacy.said) fails.push('legacy "true": the cover spoke on the host: "' + legacy.text.slice(0, 90) + '"');
if (!legacy.homeVisible) fails.push('legacy "true": the home view is not visible on the host (data-desk=' + legacy.deskAttr + ')');
if (orbit.said) fails.push('orbit: the cover spoke over a rendered desk on the host: "' + orbit.text.slice(0, 90) + '"');
if (!orbit.deskVisible) fails.push('orbit: the desk did not render on the host');

console.log('host: ' + ORIGIN + ' serving ' + build);
console.log('fresh:  home=' + fresh.homeVisible + ' desk=' + fresh.deskVisible + ' data-desk=' + fresh.deskAttr + ' sentence=' + fresh.said);
console.log('legacy: home=' + legacy.homeVisible + ' data-desk=' + legacy.deskAttr + ' sentence=' + legacy.said);
console.log('orbit:  desk=' + orbit.deskVisible + ' data-desk=' + orbit.deskAttr + ' sentence=' + orbit.said);
if (fails.length) { console.error('host-starts gate FAILED:'); for (const f of fails) console.error(' - ' + f); process.exit(1); }
console.log('host-starts gate: passed (the host starts for a fresh visitor, a legacy stored mode and a real desk mode)');
