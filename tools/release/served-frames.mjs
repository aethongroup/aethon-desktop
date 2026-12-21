#!/usr/bin/env node
/* served-frames.mjs - photograph a served build at the two widths a person actually uses.
 *
 * A desktop installer proof photographs one screen at the runner's width. That is right for a dmg and wrong
 * for anything a person opens in a browser or on a phone: the same page has to be looked at at 1440 and at
 * 390, because that is where layout breaks. This is that capture, and it exists as its own step rather than
 * as a second mode inside an installer proof.
 *
 * It photographs a URL that is already serving the build - the deployment, not a checkout - and it leaves the
 * pictures unattributed on purpose: tools/release/frame-provenance.mjs writes the tag, the asset and the
 * sha256 into the file name and a sidecar, and refuses a picture that has none. One unit does attribution.
 *
 * Usage:
 *   node tools/release/served-frames.mjs --url https://lucid-aethon.pages.dev --out shots [--widths 1440,390]
 *   node tools/release/served-frames.mjs --selftest
 *
 * Exit: 0 pictures written, 3 the page could not be loaded (could-not-run, never a pass).
 */
import { mkdirSync, writeFileSync, readdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const has = (n) => argv.includes('--' + n);

async function capture(url, out, widths) {
  let chromium;
  try { ({ chromium } = await import('playwright')); }
  catch { console.log('COULD-NOT-RUN: playwright is not installed here, so no page could be photographed'); return 3; }
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  let rc = 0;
  try {
    for (const w of widths) {
      const page = await browser.newPage({ viewport: { width: w, height: w >= 1000 ? 900 : 844 } });
      const resp = await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => null);
      if (!resp || !resp.ok()) {
        console.log(`COULD-NOT-RUN: ${url} did not load at ${w} (${resp ? 'HTTP ' + resp.status() : 'no response'})`);
        rc = 3;
        continue;
      }
      // A little settle, because the first paint of a page that fetches its language pack is not the page.
      await page.waitForTimeout(1500);
      const file = join(out, `served-${w}.png`);
      await page.screenshot({ path: file, fullPage: true });
      const box = await page.evaluate(() => ({ h: document.documentElement.scrollHeight, lang: document.documentElement.lang }));
      console.log(`shot ${file} at ${w}x${box.h}, html lang=${box.lang || '(none)'}`);
      await page.close();
    }
  } finally {
    await browser.close();
  }
  return rc;
}

function selftest() {
  const fails = []; let n = 0;
  const want = (c, m) => { n++; console.log((c ? 'PASS self-test: ' : 'SELF-TEST FAIL: ') + m); if (!c) fails.push(m); };
  const dir = mkdtempSync(join(tmpdir(), 'sf-'));
  try {
    // The width parser is the only part with no browser in it, and it is the part a typo breaks.
    const widths = parseWidths('1440,390');
    want(widths.length === 2 && widths[0] === 1440 && widths[1] === 390, 'two widths are read in the order given');
    want(parseWidths('390').length === 1, 'one width is allowed');
    want(parseWidths('').length === 2, 'an empty --widths falls back to the two a person actually uses');
    want(parseWidths('abc').length === 2, 'a width that is not a number falls back rather than producing a 0-wide frame');
    want(parseWidths('1440, 390').join(',') === '1440,390', 'spaces around the comma are ignored');
  } finally { rmSync(dir, { recursive: true, force: true }); }
  if (fails.length) { console.log('SELF-TEST FAIL: ' + fails.length + ' case(s)'); return 1; }
  console.log(`selftest passed: ${n} cases, none of them needing a browser or the network`);
  return 0;
}

function parseWidths(s) {
  const def = [1440, 390];
  if (!s) return def;
  const out = String(s).split(',').map((x) => Number(x.trim())).filter((x) => Number.isFinite(x) && x >= 200 && x <= 4000);
  return out.length ? out : def;
}

if (has('selftest')) process.exit(selftest());
const url = arg('url');
if (!url) { console.error('usage: served-frames.mjs --url <served url> --out <dir> [--widths 1440,390] | --selftest'); process.exit(2); }
const rc = await capture(url, arg('out', 'shots'), parseWidths(arg('widths')));
process.exit(rc);
