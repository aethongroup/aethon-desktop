#!/usr/bin/env node
/* Proves the page keeps the four keys that make a person, and that the shell's half of it is what makes that work.
 *
 * THE DEFECT THIS EXISTS FOR. localStorage belongs to an origin, and in the APK the page's origin is 127.0.0.1 plus
 * a port, so the page mirrors "ah.token", "ah.name", "ah.pic" and "ah.picAt" into the shell's preferences through
 * window.AlHayatNative.keep(), and reads them back at boot through kept(). His words are quoted above the page's
 * half: «البرنامج لما اسجل مرة يبق خلاص التسجيل تتحفظ مش لازم ادخل اسجل تاني». The shell's half did not exist - the
 * Bridge class implemented neither method - and the page's guard (`typeof n.keep === "function"`) skipped inside a
 * try/catch that swallowed it, so the safety net was a no-op in the APK and looked like a working mechanism.
 *
 * WHAT IS DRIVEN HERE, in a real browser, on the page's own code:
 *   1. a sign-in writes the token and the name into the shell (the mirror)
 *   2. an emptied store is refilled at boot from what the shell kept
 *   3. a build whose bridge has no keep/kept fails cases 1 and 2 rather than passing quietly - which is exactly the
 *      APK as it was
 *   4. the page's sign-out forgets the kept copy (asserted statically, because the sheet needs a signed-in session
 *      and two clicks to reach; the sentence says so rather than implying a click happened)
 *
 * usage: node alhayat-room/check/kept-bridge.test.mjs [--page PATH]
 * needs puppeteer-core and a Chrome; without either it says COULD-NOT-RUN rather than passing.
 */
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGE = (() => { const i = process.argv.indexOf('--page'); return path.resolve(i > 0 ? process.argv[i + 1] : path.join(HERE, '..', 'app', 'index.html')); })();
const APPJS = path.join(path.dirname(PAGE), 'app.js');
const require = createRequire(import.meta.url);
let puppeteer;
try { puppeteer = require('puppeteer-core'); } catch (e) { console.log('COULD-NOT-RUN: puppeteer-core is not installed (' + e.message + ')'); process.exit(3); }
const CHROME = process.env.CHROME_PATH || (() => { try { return execFileSync('bash', ['-lc', 'command -v google-chrome || command -v chromium'], { encoding: 'utf8' }).trim(); } catch { return ''; } })();
if (!CHROME) { console.log('COULD-NOT-RUN: no chrome binary was found'); process.exit(3); }

let fails = 0;
const say = (m) => console.log(m);
const ok = (c, good, bad) => { if (c) say('PASS: ' + good); else { say('FAIL: ' + bad); fails++; } };

/* THE SHELL, AS THE PAGE SEES IT. `withBridge: false` is the APK as it was before this change: the object exists and
   the two methods do not, which is the case the page's own guard is meant to survive. */
const shell = (keptInit, withBridge) => `
  window.__kept = ${JSON.stringify(keptInit)};
  window.__calls = [];
  var n = { copy: function(){}, openUrl: function(){} };
  if (${withBridge ? 'true' : 'false'}) {
    n.keep = function (k, v) { window.__calls.push(['keep', k]); window.__kept[k] = v; };
    n.kept = function (k) { window.__calls.push(['kept', k]); return window.__kept[k] || ''; };
    n.forget = function (k) { window.__calls.push(['forget', k]); delete window.__kept[k]; };
  }
  window.AlHayatNative = n;
  window.fetch = async function (u) {
    var body = String(u);
    if (body.indexOf('/account') >= 0) return { ok: true, status: 200, json: async function () { return { ok: true, token: 'tok-' + 'x'.repeat(32), name: 'سارة' }; }, text: async function () { return ''; } };
    return { ok: true, status: 200, json: async function () { return { ok: true }; }, text: async function () { return ''; } };
  };
`;

async function boot(browser, keptInit, withBridge) {
  /* A FRESH CONTEXT PER CASE. Pages in one context share localStorage for the file:// origin, so a refill in one case
     would make the next case pass for the wrong reason - measured: the no-bridge case passed on storage the previous
     case had written. */
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  page.__ctx = ctx;
  await page.evaluateOnNewDocument(shell(keptInit, withBridge));
  await page.goto('file://' + PAGE, { waitUntil: 'load', timeout: 30000 });
  await page.waitForFunction('!!document.getElementById("nameBtn")', { timeout: 15000 }).catch(() => {});
  return page;
}

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--allow-file-access-from-files'] });
try {
  /* 1. THE MIRROR WRITES ON SIGN-IN. */
  let page = await boot(browser, {}, true);
  const hasDoor = await page.evaluate(() => !!document.getElementById('nameBtn'));
  ok(hasDoor, 'the page draws its door, so the sign-in below is the page\'s own form and not a stub', 'the page drew no door (#nameBtn), so nothing was signed in');
  if (hasDoor) {
    await page.type('#nameIn', 'سارة');
    await page.type('#pinIn', '1234');
    await page.focus('#pinIn');
    await page.keyboard.press('Enter');
    await new Promise((r) => setTimeout(r, 1500));
    if (!(await page.evaluate(() => window.__calls.some((c) => c[0] === 'keep')))) {
      await page.click('#nameBtn');
      await new Promise((r) => setTimeout(r, 1500));
    }
    const calls = await page.evaluate(() => window.__calls);
    const kept = await page.evaluate(() => window.__kept);
    ok(calls.some((c) => c[0] === 'keep' && c[1] === 'ah.token'), 'the sign-in hands the shell ah.token through keep()', 'the sign-in called keep for ' + JSON.stringify(calls.filter((c) => c[0] === 'keep')) + ' and ah.token was not among them');
    ok(kept['ah.token'] && String(kept['ah.token']).length > 20, 'and the shell holds a token for it (' + String(kept['ah.token'] || '').slice(0, 8) + '...)', 'the shell holds no token after a sign-in: ' + JSON.stringify(kept['ah.token']));
    /* THE MIRROR HANDS OVER THE STORE'S OWN BYTES, not a decoded copy: a decoded name put back through LS.set would
       be encoded twice and the next launch would greet him by "\"سارة\"". So the shell's copy must equal the raw
       value, and decoding it once must give the name back. */
    const rawName = await page.evaluate(() => localStorage.getItem('ah.name'));
    ok(kept['ah.name'] === rawName, 'and the name exactly as the store holds it, so a restore is not double-encoded', 'the shell kept ' + JSON.stringify(kept['ah.name']) + ' while the store holds ' + JSON.stringify(rawName));
    ok(JSON.parse(kept['ah.name']) === 'سارة', 'and the name, which is what the next launch greets him by', 'decoded once, the kept name is ' + JSON.stringify(JSON.parse(kept['ah.name'])));
  }
  await page.__ctx.close();

  /* 2. AN EMPTIED STORE IS REFILLED AT BOOT. A fresh browser context has empty storage; the shell's kept values are
     the only copy, and the page must adopt them before it decides whether to show the door. */
  const keptSeed = { 'ah.token': 'tok-' + 'y'.repeat(32), 'ah.name': 'سارة', 'ah.pic': '', 'ah.picAt': '0' };
  page = await boot(browser, keptSeed, true);
  const after = await page.evaluate(() => ({ token: localStorage.getItem('ah.token'), name: localStorage.getItem('ah.name'), calls: window.__calls }));
  ok(after.token && after.token.indexOf('tok-yyyy') >= 0, 'an empty store is refilled at boot from the shell\'s kept copy', 'the store stayed empty: ah.token is ' + JSON.stringify(after.token));
  ok(after.calls.some((c) => c[0] === 'kept'), 'and it asked the shell for it, rather than the value appearing by itself', 'the page never called kept(), so the refill came from somewhere else');
  await page.__ctx.close();

  /* 3. THE APK AS IT WAS: the bridge object with no keep and no kept. The refill must not happen, and that is a FAIL
     of this test - the whole point is that a silently missing bridge cannot look like a working one. */
  page = await boot(browser, keptSeed, false);
  const bare = await page.evaluate(() => ({ token: localStorage.getItem('ah.token'), calls: window.__calls }));
  ok(!bare.token, 'with a bridge that has no keep/kept the store is NOT refilled - the defect this change fixes', 'a bridge with no keep/kept still refilled the store, so this test cannot tell the fix from the bug');
  await page.__ctx.close();

  /* 4. SIGN-OUT FORGETS THE KEPT COPY. Asserted statically: the sign-out lives behind a signed-in profile sheet and
     two clicks, and driving it here would prove the click rather than the rule. */
  const app = readFileSync(APPJS, 'utf8');
  ok(/for \(const k of KEEP\)[^\n]*n\.forget\(k\)/.test(app), 'the page\'s sign-out calls the shell\'s forget for the four kept keys', 'app.js signOut does not call forget, so a kept copy would sign the last student back in at the next launch');

  say(fails ? 'FAIL: ' + fails + ' case(s)' : 'kept bridge: the sign-in mirrors the four keys into the shell, an empty store is refilled at boot, and a bridge without keep/kept fails here');
} finally { await browser.close(); }
process.exit(fails ? 1 : 0);
