#!/usr/bin/env node
// Does one product wear one version across every platform it ships?
//
// The install map found IDENT at 2.2.23 on Android, 2.2.16 on macOS and 2.2.13 on Windows and
// Linux, and LUCID at 1.9.70 on Android with everything else at 1.9.48. Each button was honest
// about its own platform and the product was three versions at once, which is what a person
// comparing a phone and a laptop sees. This reads the releases the download worker reads and
// says, per product, what each platform's newest published build actually is.
//
// Usage: GH_TOKEN=... node tools/release/version-parity.mjs [--product ident] [--json]
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const REPO = arg('repo', 'aethongroup/aethon-desktop');
const ONLY = arg('product', null);
const TOKEN = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';
if (!TOKEN) { console.error('FAIL: no GH_TOKEN'); process.exit(1); }

// The same tag families the download worker resolves, so this measures what people are served
// rather than a second opinion about it.
const PRODUCTS = {
  forge: { desk: ['forge-desktop-v'], mac: ['forge-mac-v'], android: ['forge-android-v', 'forge-v'], web: ['forge-web-v'] },
  eon: { desk: ['eon-desktop-v'], mac: ['eon-mac-v'], android: ['eon-android-v'], web: ['eon-web-v'] },
  lucid: { desk: ['lucid-desktop-v'], mac: ['lucid-mac-v'], android: ['lucid-android-v'], web: ['lucid-web-v'] },
  ident: { desk: ['ident-v', 'sentrix-v'], mac: ['ident-mac-v', 'sentrix-mac-v', 'ident-v', 'sentrix-v'], android: ['ident-android-v', 'sentrix-android-v'], web: ['ident-web-v', 'sentrix-web-v'] },
  prism: { desk: ['prism-v', 'prism-desktop-v'], mac: ['prism-mac-v'], android: ['prism-android-v'], web: ['prism-web-v'] },
  cortex: { desk: ['cortex-desktop-v', 'omniverse-v'], mac: null, android: ['cortex-android-v'], web: null },
  almahdy: { android: ['almahdy-android-v'] },
  nur: { android: ['nur-android-v'] },
  orion: { android: ['orion-android-v'], desk: ['orion-desktop-v'] },
};

const fits = (name, plat) => {
  if (/\.sha256$|\.txt$|\.json$|\.yml$|\.blockmap$/i.test(name)) return false;
  if (plat === 'android') return /\.apk$/i.test(name);
  if (plat === 'web') return /\.zip$/i.test(name);
  if (plat === 'mac') return /\.dmg$/i.test(name);
  if (plat === 'desk') return /\.exe$|\.deb$|\.AppImage$/i.test(name);
  return false;
};
const verOf = (tag, prefixes) => {
  for (const p of prefixes) {
    if (tag.startsWith(p)) {
      const m = tag.slice(p.length).match(/\d+(?:\.\d+)*/);
      if (m) return m[0];
    }
  }
  return null;
};
const cmp = (a, b) => {
  const A = a.split('.').map(Number), B = b.split('.').map(Number);
  for (let i = 0; i < Math.max(A.length, B.length); i++) {
    const d = (A[i] || 0) - (B[i] || 0);
    if (d) return d;
  }
  return 0;
};

function releases() {
  const out = [];
  const CAP = 50;
  for (let page = 1; page <= CAP; page++) {
    const body = execFileSync('curl', ['-s', '-H', `Authorization: Bearer ${TOKEN}`,
      `https://api.github.com/repos/${REPO}/releases?per_page=100&page=${page}`], { maxBuffer: 64 << 20 }).toString();
    const batch = JSON.parse(body);
    if (!Array.isArray(batch) || !batch.length) break;
    out.push(...batch);
    if (batch.length < 100) break;
    if (page === CAP) throw new Error(`the release listing hit the ${CAP}-page cap with a full page, so some releases were not read`);
  }
  return out;
}

const all = releases();
const rows = [];
const problems = [];
for (const [product, fams] of Object.entries(PRODUCTS)) {
  if (ONLY && product !== ONLY) continue;
  const found = {};
  for (const [plat, prefixes] of Object.entries(fams)) {
    if (!prefixes) continue;
    let best = null;
    for (const r of all) {
      if (r.draft) continue;
      const v = verOf(r.tag_name, prefixes);
      if (!v) continue;
      if (!(r.assets || []).some((a) => fits(a.name, plat))) continue;
      if (!best || cmp(v, best.v) > 0) best = { v, tag: r.tag_name, at: r.published_at };
    }
    if (best) found[plat] = best;
    else found[plat] = null;
  }
  const have = Object.entries(found).filter(([, v]) => v);
  for (const [plat, v] of Object.entries(found)) {
    rows.push({ product, platform: plat, version: v ? v.v : '(no published release)', tag: v ? v.tag : '' });
  }
  // The web family numbers a payload build (v816, v270), not the product, so it is printed for
  // context and kept out of the comparison. Everything else has to agree.
  const versions = [...new Set(have.filter(([plat]) => plat !== 'web').map(([, v]) => v.v))];
  if (versions.length > 1) problems.push({ product, versions, found });
}

// A versionName is only half of an Android release. A phone compares versionCodes, so the next cut
// needs a versionName whose derived code clears the last one that actually went out - 1.12.8 is
// 11208 and it clears 11207, and a cut at 1.12.7 would have been 11207 and refused. That floor is a
// file the Android workflow writes on publish; print it here so a parity run cannot miss it.
const FLOOR_FILE = resolve(dirname(fileURLToPath(import.meta.url)), '../../tools/published-versioncode.txt');
let floor = null;
if (existsSync(FLOOR_FILE)) {
  floor = readFileSync(FLOOR_FILE, 'utf8').trim().split(/\s/)[0] || null;
} else {
  console.error(`FAIL: the Android versionCode floor was not read: ${FLOOR_FILE} does not exist, so this run cannot say what the next cut has to clear`);
  process.exitCode = 1;
}

if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ rows, problems, android_versioncode_floor: floor }, null, 2));
} else {
  const w = (s, n) => String(s).padEnd(n);
  console.log(w('product', 10) + w('platform', 9) + w('version', 14) + 'tag');
  for (const r of rows) console.log(w(r.product, 10) + w(r.platform, 9) + w(r.version, 14) + r.tag);
  console.log('');
  if (floor) console.log(`android versionCode floor: ${floor} (tools/published-versioncode.txt) - the next Android cut needs a versionName whose derived code clears it; check-versioncode.py enforces both halves.`);
  if (!problems.length) console.log('version-parity: every product carries one version across its platforms');
  else {
    for (const p of problems) console.log(`version-parity: ${p.product} carries ${p.versions.length} versions: ${p.versions.join(', ')}`);
    process.exitCode = 1;
  }
}
