#!/usr/bin/env node
/* surface-parity.mjs - three readings per product, named, never collapsed into one word.
 *
 * WHAT IT ANSWERS, for every product that has a web tree and an Android cut: does the packaged page say what the
 * live site says, and does the tree derive what the site serves?
 *
 *   1. derived   what the tree's own bytes derive            (python3 build-id.py <product> --from-tree <dir>)
 *   2. served    what the host is serving right now          (the page's build marker, the service worker version)
 *   3. packaged  what the APK on the release route carries   (assets/version.json + the page inside it)
 *
 * WHY THREE AND NOT ONE. On 2026-12-22 the room's release was refused because the tree derived v55d0c02 while the
 * host served v74bdae1 under one label; a packaged page two versions behind was found the same night by a check
 * that read only two of the three. A summary line per product - "cortex: ok" - is the shape that hides which of
 * the three disagreed, so this prints all three for every product even when they agree.
 *
 * IT IS A VERIFIER, NOT A GATE. Read-only: it fetches, derives and compares, and it changes nothing. It exits 0
 * unless --strict is passed, so it can be read on seven products before any deploy path depends on it.
 *
 *   node tools/release/surface-parity.mjs --product cortex
 *   node tools/release/surface-parity.mjs --all
 *   node tools/release/surface-parity.mjs --all --strict    # exit 1 when any product disagrees
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const argv = process.argv.slice(2);
const strict = argv.includes('--strict');
const all = argv.includes('--all');
const want = argv.reduce((a, v, i) => (argv[i - 1] === '--product' ? [...a, v] : a), []);

const products = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/release/products.json'), 'utf8'));
const cuts = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/release/apk-cuts.json'), 'utf8')).products || {};

const candidates = Object.keys(products).filter((n) => {
  const e = products[n];
  return e && typeof e === 'object' && (e.web || {}).dir && cuts[n];
});
const list = all ? candidates : want;
if (!list.length) {
  console.error('usage: surface-parity.mjs (--all | --product <name> [--product <name>]...) [--strict]');
  console.error('products with a web tree and an Android cut: ' + candidates.join(', '));
  process.exit(3);
}

const labelOf = (html) => {
  const m = /<meta\s+name="build"\s+content="([^"]+)"/i.exec(html || '');
  return m ? m[1] : null;
};
const getText = async (url) => {
  const res = await fetch(url, { headers: { 'cache-control': 'no-cache', 'user-agent': 'aethon-surface-parity/1.0' } });
  if (!res.ok) throw new Error(`${url} answered HTTP ${res.status}`);
  return await res.text();
};
const getBytes = async (url) => {
  const res = await fetch(url, { headers: { 'user-agent': 'aethon-surface-parity/1.0' } });
  if (!res.ok) throw new Error(`${url} answered HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
};

function derived(product, tree) {
  try {
    const out = execFileSync('python3', [path.join(ROOT, 'tools/release/build-id.py'), product, '--from-tree', tree], { encoding: 'utf8' });
    return out.trim().split('\n').pop() || null;
  } catch (e) {
    return null;
  }
}

async function served(site) {
  const origin = site.replace(/\/$/, '');
  const index = await getText(`${origin}/?parity=${Date.now()}`);
  let sw = null;
  try {
    const m = /const\s+VERSION\s*=\s*"([^"]+)"/.exec(await getText(`${origin}/sw.js?parity=${Date.now()}`));
    sw = m ? m[1] : null;
  } catch { /* a site without a service worker is not a failure */ }
  return { label: labelOf(index), sw };
}

function packaged(apkBytes) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-'));
  const file = path.join(dir, 'app.apk');
  fs.writeFileSync(file, apkBytes);
  const out = { label: null, version: null, versionCode: null, build: null };
  try {
    execFileSync('unzip', ['-o', '-q', file, 'assets/app.html', 'assets/version.json', '-d', dir], { stdio: 'ignore' });
    const page = path.join(dir, 'assets/app.html');
    if (fs.existsSync(page)) out.label = labelOf(fs.readFileSync(page, 'utf8'));
    const vp = path.join(dir, 'assets/version.json');
    if (fs.existsSync(vp)) {
      const v = JSON.parse(fs.readFileSync(vp, 'utf8'));
      out.version = v.version || null;
      out.versionCode = v.versionCode ?? null;
      out.build = v.build || null;
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  return out;
}

let disagreements = 0;
let unmeasured = 0;
for (const name of list) {
  const p = products[name];
  const cut = cuts[name];
  const tree = (p.web || {}).dir;
  console.log(`\n${name}`);
  const d = derived(name, path.join(ROOT, tree));
  console.log(`  1 derived  : ${d || 'COULD-NOT-RUN - the tree is not in this checkout or derives nothing'}`);
  let s = null;
  try { s = await served(p.site); } catch (e) { console.log(`  2 served   : COULD-NOT-RUN - ${e.message}`); }
  if (s) console.log(`  2 served   : build ${s.label || '(no build marker)'}, service worker ${s.sw || '(none)'} - ${p.site}`);
  let k = null;
  if (!cut.route) console.log('  3 packaged : COULD-NOT-RUN - the cut table names no release route for this product');
  else try { k = packaged(await getBytes(cut.route)); } catch (e) { console.log(`  3 packaged : COULD-NOT-RUN - ${e.message}`); }
  if (k) console.log(`  3 packaged : build ${k.label || '(no marker)'}, version ${k.version || '?'}, versionCode ${k.versionCode ?? '?'} - ${cut.route}`);

  const problems = [];
  if (d && s && s.label && d !== s.label) problems.push(`the tree derives ${d} and the site serves ${s.label}`);
  if (s && k && s.label && k.label && s.label !== k.label) problems.push(`the site serves ${s.label} and the APK carries ${k.label}`);
  if (d && k && k.label && d !== k.label) problems.push(`the tree derives ${d} and the APK carries ${k.label}`);
  if (s && k && k.version && s.label && !String(s.label).includes(String(k.version))) problems.push(`the APK's version ${k.version} is not the version in the served marker ${s.label}`);
  /* A READING THAT DID NOT HAPPEN IS NOT AN AGREEMENT. This printed "agree" for a product where all three
   * readings were COULD-NOT-RUN, which is the exact defect this repository spent 2026-12-22 removing from every
   * other check: a refusal that becomes a value. Unmeasured products are counted apart and named. */
  const measured = [d, s && s.label, k && k.label].filter(Boolean).length;
  if (problems.length) { disagreements++; for (const pr of problems) console.log(`  DISAGREES  : ${pr}`); }
  else if (measured < 3) { unmeasured++; console.log(`  UNMEASURED : ${measured} of 3 readings were taken, so this product has not been shown to agree`); }
  else console.log('  agree      : all three readings name the same build');
}
console.log(`\n${list.length} product(s) read, ${disagreements} disagree${disagreements === 1 ? 's' : ''}, ${unmeasured} not fully measured`);
if (strict && (disagreements || unmeasured)) process.exit(1);
