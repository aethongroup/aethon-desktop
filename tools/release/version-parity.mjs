#!/usr/bin/env node
// Does one product wear one version across every platform it ships?
//
// The install map found IDENT at 2.2.23 on Android, 2.2.16 on macOS and 2.2.13 on Windows and
// Linux, and LUCID at 1.9.70 on Android with everything else at 1.9.48. Each button was honest
// about its own platform and the product was three versions at once, which is what a person
// comparing a phone and a laptop sees. This reads the releases the download worker reads and
// says, per product, what each platform's newest published build actually is.
//
// It was written on 2026-12-11 and then wired to nothing, so on 2026-12-11 the same page showed
// IDENT at 2.2.13 / 2.2.16 / 2.2.29 and no run anywhere compared them. It is called from the feed
// generator now (derive-downloads.mjs), which already holds every release in both repos, so the
// answer costs no extra request and lands in the feed's own metadata instead of in a log.
//
// Usage: GH_TOKEN=... node tools/release/version-parity.mjs [--product ident] [--json] [--self-test]
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };

// The same tag families the download worker resolves, so this measures what people are served
// rather than a second opinion about it. `eon.mac` was ['eon-mac-v'] and that was wrong: the
// router serves EON's macOS image from the desktop tag (the router's own comment says so), so the
// old table measured a family that stopped carrying the product and reported mac at 1.11.8 while
// the feed served 1.12.14. derive-downloads --self-test now compares this table against the
// router's, platform by platform, so the same staleness cannot come back unnoticed.
export const PRODUCTS = {
  forge: { desk: ['forge-desktop-v'], mac: ['forge-mac-v'], android: ['forge-android-v', 'forge-v'], web: ['forge-web-v'] },
  eon: { desk: ['eon-desktop-v'], mac: ['eon-mac-v', 'eon-desktop-v'], android: ['eon-android-v'], web: ['eon-web-v'] },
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

/* The answer, from a release list the caller already has. Pure on purpose: the feed generator passes
   the releases it fetched for the feed itself, so this can never be measuring a different list, and
   the same function answers the command line. */
export function parityReport(releases, products = PRODUCTS, only = null) {
  const rows = [];
  const problems = [];
  let checked = 0;
  for (const [product, fams] of Object.entries(products)) {
    if (only && product !== only) continue;
    if (!fams || typeof fams !== 'object') continue;
    checked += 1;
    const found = {};
    for (const [plat, prefixes] of Object.entries(fams)) {
      if (!prefixes) continue;
      let best = null;
      for (const r of releases) {
        if (r.draft) continue;
        const v = verOf(r.tag_name, prefixes);
        if (!v) continue;
        if (!(r.assets || []).some((a) => fits(a.name, plat))) continue;
        if (!best || cmp(v, best.v) > 0) best = { v, tag: r.tag_name, at: r.published_at };
      }
      found[plat] = best;
    }
    const have = Object.entries(found).filter(([, v]) => v);
    for (const [plat, v] of Object.entries(found)) {
      rows.push({ product, platform: plat, version: v ? v.v : '(no published release)', tag: v ? v.tag : '' });
    }
    // The web family numbers a payload build (v816, v270), not the product, so it is printed for
    // context and kept out of the comparison. Everything else has to agree.
    const versions = [...new Set(have.filter(([plat]) => plat !== 'web').map(([, v]) => v.v))];
    if (versions.length > 1) {
      problems.push({
        product,
        versions,
        platforms: have.filter(([plat]) => plat !== 'web').map(([plat, v]) => `${plat} ${v.v} (${v.tag})`).join(', ')
      });
    }
  }
  return { rows, problems, products_checked: checked, count: problems.length };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (!isMain) {
  // imported by the feed generator: nothing else runs
} else if (process.argv.includes('--self-test')) {
  // Three planted cases. The first is the fault this file had on the day it was written: EON's macOS
  // image is served from the desktop tag, so a table that only reads eon-mac-v measures a family that
  // stopped carrying the product.
  const failures = [];
  const rel = (tag, names, at) => ({ tag_name: tag, published_at: at, assets: names.map((name) => ({ name })) });
  const eonReleases = [
    rel('eon-desktop-v1.12.14', ['EON-1.12.14-arm64.dmg', 'EON-1.12.14-x64.dmg', 'EON-1.12.14-x64.exe'], '2026-12-10T09:00:00Z'),
    rel('eon-mac-v1.11.8', ['EON-1.11.8-arm64.dmg'], '2026-12-02T09:00:00Z'),
    rel('eon-android-v1.12.14', ['EON-Android-1.12.14.apk'], '2026-12-10T09:00:00Z'),
  ];
  const eon = parityReport(eonReleases, PRODUCTS, 'eon');
  const macRow = eon.rows.find((r) => r.platform === 'mac');
  if (!(macRow && macRow.version === '1.12.14')) {
    failures.push('EON macOS was read from the eon-mac-v family instead of the desktop tag that carries it: ' + JSON.stringify(macRow));
  }
  if (eon.count !== 0) failures.push('EON was reported as carrying more than one version when it does not: ' + JSON.stringify(eon.problems));

  // The shape that was on the page: one product, three numbers.
  const identReleases = [
    rel('ident-v2.2.13', ['IDENT-Setup-2.2.13.exe', 'IDENT-Linux-x64-2.2.13.deb'], '2026-12-07T15:14:07Z'),
    rel('sentrix-mac-v2.2.16', ['IDENT-macOS-arm64.dmg'], '2026-12-08T11:04:06Z'),
    rel('ident-android-v2.2.29', ['IDENT-Android-2.2.29.apk'], '2026-12-10T13:37:27Z'),
    rel('ident-web-v816', ['ident-v816-web.zip'], '2026-12-10T13:00:00Z'),
  ];
  const ident = parityReport(identReleases, PRODUCTS, 'ident');
  const ip = ident.problems[0];
  if (!(ident.count === 1 && ip && ip.versions.join(',') === '2.2.13,2.2.16,2.2.29')) {
    failures.push('a product at three versions was not reported as one problem naming all three: ' + JSON.stringify(ident.problems));
  }
  // The web row numbers a payload build, not the product, and must not count as a fourth version.
  if (ident.rows.find((r) => r.platform === 'web') === undefined) failures.push('the web row was dropped instead of printed for context');
  if (ip && /web/.test(ip.platforms)) failures.push('the web build id was counted as a product version: ' + JSON.stringify(ip));

  // A product whose platforms agree is not a problem, which is what makes the count worth publishing.
  const agree = [
    rel('forge-desktop-v1.0.27', ['FORGE-Setup.exe'], '2026-12-10T00:00:00Z'),
    rel('forge-mac-v1.0.27', ['FORGE-macOS-arm64.dmg'], '2026-12-10T00:00:00Z'),
  ];
  const ok = parityReport(agree, PRODUCTS, 'forge');
  if (ok.count !== 0) failures.push('a product with one version on every platform was reported as drift: ' + JSON.stringify(ok.problems));

  if (failures.length) {
    for (const f of failures) console.error('self-test FAIL: ' + f);
    process.exit(1);
  }
  console.log('version-parity self-test: EON macOS is read from the desktop tag that carries it, a product at three versions is one problem naming all three, the web build id is context and not a version, and a product that agrees is not drift');
} else {
  const REPO = arg('repo', 'aethongroup/aethon-desktop');
  const ONLY = arg('product', null);
  const TOKEN = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';
  if (!TOKEN) { console.error('FAIL: no GH_TOKEN'); process.exit(1); }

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

  const report = parityReport(releases(), PRODUCTS, ONLY);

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
    console.log(JSON.stringify({ rows: report.rows, problems: report.problems, android_versioncode_floor: floor }, null, 2));
  } else {
    const w = (s, n) => String(s).padEnd(n);
    console.log(w('product', 10) + w('platform', 9) + w('version', 14) + 'tag');
    for (const r of report.rows) console.log(w(r.product, 10) + w(r.platform, 9) + w(r.version, 14) + r.tag);
    console.log('');
    if (floor) console.log(`android versionCode floor: ${floor} (tools/published-versioncode.txt) - the next Android cut needs a versionName whose derived code clears it; check-versioncode.py enforces both halves.`);
    if (!report.count) console.log('version-parity: every product carries one version across its platforms');
    else {
      for (const p of report.problems) console.log(`version-parity: ${p.product} carries ${p.versions.length} versions: ${p.versions.join(', ')}`);
      process.exitCode = 1;
    }
  }
}
