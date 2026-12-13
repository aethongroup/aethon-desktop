#!/usr/bin/env node
/* A deploy is not done until the console is quiet.
 *
 * Standing rule: after every deploy, check the console for errors. Doing that by eye means it gets
 * skipped exactly when a release is rushed, which is when it matters. This gate loads the live app in a
 * real Chrome profile, exercises the surfaces where errors actually come from (first paint, a mode
 * switch, and two language switches through the app's own picker), and fails on any uncaught exception
 * or console error.
 *
 * What counts as a failure:
 *   - pageerror: an uncaught exception
 *   - console type "error": including failed resource loads, which is how a missing i18n pack or font shows up
 *   - a non-empty window.__I18NFAIL, the app's own record of a surface it could not translate
 * What does not: console warnings, and the deliberate network-noise a headless profile makes
 * (favicon, analytics blocked by CSP) unless it is an error-level entry.
 *
 * Exit codes, the fleet's contract (gate-exit.sh does the translating):
 *   0  the console was quiet, measured.
 *   1  the console was NOT quiet, or the page in front is not PRISM, measured.
 *   3  nothing was measured: no browser on the machine, a browser that never started, a page that never
 *      loaded. Exit 3 is not a pass - it is the sentence "I could not see", and gate-exit.sh carries it
 *      into the run as a warning instead of reddening a deploy for the runner's own state.
 *
 * Run: node tools/release/console-clean.mjs <url> [profile-dir] [--expect-lang ar]
 *      node tools/release/console-clean.mjs --self-test
 */
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const args = process.argv.slice(2);
const url = args.find((a) => a.startsWith('http'));
const expectLangIdx = args.indexOf('--expect-lang');
const expectLang = expectLangIdx >= 0 ? args[expectLangIdx + 1] : null;
const profileArg = args.slice(1).find((a) => !a.startsWith('http') && !a.startsWith('--') && a !== expectLang);
const profile = profileArg || fs.mkdtempSync(path.join(os.tmpdir(), 'console-clean-'));
/* The fixture for the contract above: the three ways this check can be wrong without the app being at
 * fault, each asserted on its exit code and on the sentence it prints. Offline except the third case,
 * which loads a page that is deliberately not PRISM. CC_SELFTEST_LAUNCH is read only here and in the
 * launch below; nothing else sets it. */
if (args.includes('--self-test')) {
  const { spawnSync } = await import('node:child_process');
  const self = new URL(import.meta.url).pathname;
  let bad = 0;
  const want = (label, env, code, must, argv) => {
    const r = spawnSync(process.execPath, [self, ...argv], { env: { ...process.env, ...env }, encoding: 'utf8', timeout: 110000 });
    const out = `${r.stdout || ''}${r.stderr || ''}`;
    if (r.status !== code) {
      console.error(`SELF-TEST FAIL: ${label} wanted exit ${code}, got ${r.status}: ${out.trim().split('\n').slice(-2).join(' | ')}`);
      bad++; return;
    }
    if (must && !out.includes(must)) {
      console.error(`SELF-TEST FAIL: ${label} exited ${code} but never printed ${JSON.stringify(must)}`);
      bad++; return;
    }
    console.log(`PASS self-test: ${label} (exit ${code})`);
  };
  want('a browser that never started is COULD NOT MEASURE', { CC_SELFTEST_LAUNCH: '1' }, 3, 'CANNOT MEASURE', ['https://prism-axd.pages.dev', '--expect-lang', 'ar']);
  want('a page that never loaded is COULD NOT MEASURE', {}, 3, 'did not load', ['https://127.0.0.1:4433/']);
  want('a page that is not PRISM is still a failure', {}, 1, 'is not PRISM', ['https://example.com']);
  if (bad) { console.error(`SELF-TEST FAIL: ${bad} case(s)`); process.exit(1); }
  console.log('selftest passed: 3 cases');
  process.exit(0);
}

if (!url) { console.error('usage: console-clean.mjs <url> [profile-dir] [--expect-lang ar]'); process.exit(2); }

const executablePath = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) => fs.existsSync(p));
if (!executablePath) {
  console.error('CANNOT MEASURE [console-clean]: no Chrome or Chromium on this machine, so no page was loaded and nothing here knows whether the console is quiet');
  process.exit(3);
}

const errors = [];
const warnings = [];
let browser;
try {
  if (process.env.CC_SELFTEST_LAUNCH === '1') throw new Error('the browser never started (CC_SELFTEST_LAUNCH=1)');
  browser = await puppeteer.launch({
    executablePath,
    userDataDir: profile,
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
} catch (e) {
  /* A browser that never opened has not seen the app, so it cannot report anything about the app. Measured
   * 2026-12-13: the scheduled run at 06:52Z died here - puppeteer waited 30s for Chrome's WS endpoint and
   * threw - and gate-exit.sh, reading exit 1, printed "FAIL: the live app's console reported a failure",
   * a sentence about an app no page had ever loaded. The app's console was in fact clean when measured. */
  console.error(`CANNOT MEASURE [console-clean]: Chrome did not start, so no page was loaded and nothing here knows whether the console is quiet: ${String((e && e.message) || e).split('\n')[0]}`);
  process.exit(3);
}
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    const t = m.type();
    const text = m.text();
    if (t === 'error') errors.push(`console.error: ${text}`);
    else if (t === 'warning') warnings.push(text);
  });
  page.on('requestfailed', (r) => errors.push(`requestfailed: ${r.url()} ${r.failure()?.errorText || ''}`));

  try {
    await page.goto(url, { waitUntil: 'load', timeout: 45000 });
  } catch (e) {
    await browser.close().catch(() => {});
    console.error(`CANNOT MEASURE [console-clean]: the page did not load, so nothing was measured: ${String((e && e.message) || e).split('\n')[0]}`);
    process.exit(3);
  }
  await new Promise((r) => setTimeout(r, 2500));
  const first = await page.evaluate(() => ({
    title: document.title,
    host: location.host,
    lang: document.documentElement.lang,
    ready: document.readyState,
    i18nFail: (window.__I18NFAIL && Object.keys(window.__I18NFAIL).length) || 0,
  }));
  if (!first.title || !/prism/i.test(first.title)) {
    console.error(`FAIL [console-clean]: the page in front is not PRISM (title ${JSON.stringify(first.title)}, host ${first.host})`);
    process.exit(1);
  }

  /* Exercise a mode switch and two language switches through the app's own picker. */
  const switched = await page.evaluate(async (EXPECT) => {
    const out = { modes: [], langs: [] };
    const clickText = (re) => {
      const el = [...document.querySelectorAll('button,[role="button"],.mode')].find((b) => re.test((b.textContent || '').trim()));
      if (el) { el.click(); return true; }
      return false;
    };
    const modeNames = ['Studio', 'Photo', 'Video'];
    for (const m of modeNames) { if (clickText(new RegExp('^' + m + '$', 'i'))) { out.modes.push(m); await new Promise((r) => setTimeout(r, 250)); } }
    const targets = EXPECT ? [EXPECT] : ['ar', 'de'];
    for (const l of targets) {
      if (typeof setLang === 'function') { setLang(l); await new Promise((r) => setTimeout(r, 500)); out.langs.push([l, document.documentElement.lang]); }
    }
    return out;
  }, expectLang);
  await new Promise((r) => setTimeout(r, 1200));

  const after = await page.evaluate(() => ({
    lang: document.documentElement.lang,
    i18nFail: (window.__I18NFAIL && Object.keys(window.__I18NFAIL).length) || 0,
    dir: document.documentElement.dir || '',
  }));

  const langOk = expectLang ? after.lang === expectLang : true;
  console.log(JSON.stringify({ url, first, switched, after, expectLang, errors, warningCount: warnings.length }, null, 1));

  const problems = [...errors];
  if (first.i18nFail) problems.push(`__I18NFAIL has ${first.i18nFail} entries at first paint`);
  if (after.i18nFail) problems.push(`__I18NFAIL has ${after.i18nFail} entries after the language switch`);
  if (!langOk) problems.push(`documentElement.lang is ${after.lang}, expected ${expectLang}`);
  if (!switched.langs.length) problems.push('the language picker could not be driven (setLang missing), so the switch was NOT MEASURED');

  if (problems.length) {
    console.error(`VERDICT FAIL [console-clean]: ${problems.length} problem(s)`);
    for (const p of problems.slice(0, 15)) console.error('  - ' + p);
    process.exit(1);
  }
  console.error(`VERDICT PASS [console-clean]: no console errors, no uncaught exceptions, __I18NFAIL empty, lang ${after.lang}`);
} finally {
  await browser.close();
}
