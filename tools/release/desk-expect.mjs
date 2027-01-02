#!/usr/bin/env node
/* Build the expectations file tools/release/publish-gate.sh asserts against, for a desktop family whose legs
 * write build-identity-<container>.json.
 *
 * WHY A GENERATOR AND NOT A HAND-WRITTEN FILE. The gate takes one line per container:
 * {"container":"win","asset":"CORTEX-Setup-5.162.21-70.exe","identity":"build-identity-win.json"}. The asset
 * name carries a per-run build number (70 there), so no file committed ahead of the cut can name it - and a
 * file that guessed would refuse every release, which is how CORTEX desktop ended up off this gate on
 * 2026-12-18 in the first place. So the container names and the file suffixes come from products.json, which
 * is where this repository already declares which platforms a family must ship, and the asset names are read
 * off the release that exists now.
 *
 * WHAT IT REFUSES, and every refusal names its rule:
 *   [no-family-declared]              the family is not in products.json release_platforms
 *   [no-identity-container-declared]  a declared platform does not say which container its leg writes, so a
 *                                     platform added later cannot quietly publish without an identity
 *   [platform-has-no-asset]           a declared platform has no file on the release
 * Exit 0 wrote the file; 1 refused; 3 could not look.
 *
 * usage:
 *   desk-expect.mjs --family cortex-desktop --assets assets.json --out expect.json
 *   desk-expect.mjs --self-test
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const here = path.dirname(new URL(import.meta.url).pathname);
const args = process.argv.slice(2);
const arg = (n, d = '') => { const i = args.indexOf('--' + n); return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : d; };

function build(data, family, assets) {
  const fam = (data.release_platforms || {})[family];
  if (!fam) return { code: 1, why: `[no-family-declared] products.json declares no release_platforms.${family}, so which platforms must ship together is not data and this file would invent it` };
  const platforms = fam.platforms || [];
  const containers = fam.identity_container || {};
  /* WHAT KIND OF PAYLOAD EACH CONTAINER HOLDS, SAID RATHER THAN LEFT TO BE INFERRED. publish-gate.sh refuses a
     row with no payload field, because an empty answer used to skip its web checks in silence - and measured
     2027-01-02 on cortex 5.162.47 that refusal fired on row 1 of this file's own output: the generator never
     wrote the field, so the gate could not answer "is this a web payload" and said so. A desktop family ships
     native containers, so that is the default here and the declaration in products.json can name any platform
     that is not. */
  const payloads = fam.payload || {};
  const KNOWN_PAYLOADS = ['web', 'native'];
  const out = [];
  for (const p of platforms) {
    const c = containers[p];
    if (!c) return { code: 1, why: `[no-identity-container-declared] platform "${p}" declares no identity_container, so the gate would assert an identity for a container name nobody wrote. Add "identity_container": {"${p}": "<the name its leg passes to --container>"} to release_platforms.${family}` };
    const suffix = (fam.assets || {})[p]?.[0];
    if (!suffix) return { code: 1, why: `[no-asset-suffix-declared] platform "${p}" declares no file suffix, so which file is its artifact is not data` };
    const hits = assets.filter((a) => a.endsWith(suffix)).sort();
    if (hits.length === 0) return { code: 1, why: `[platform-has-no-asset] platform "${p}" declares suffix "${suffix}" and no file on this release carries it, so this release does not ship that platform` };
    /* MORE THAN ONE FILE IS NORMAL, NOT AMBIGUOUS. The mac platform ships two architectures (arm64 and x64 dmgs
       on cortex-desktop-v5.162.21), and the gate asserts a container's identity, not its file count - the
       completeness of a platform's files is publish-platforms.sh's job, from the same declaration. So the
       representative is the first by name, chosen the same way every run, and the count is printed so nobody
       reads one file as the whole platform. */
    const kind = payloads[p] || 'native';
    if (!KNOWN_PAYLOADS.includes(kind)) return { code: 1, why: `[unknown-payload-kind] platform "${p}" declares payload "${kind}", and publish-gate.sh knows ${KNOWN_PAYLOADS.join(' and ')} - a row it cannot classify is a row whose web checks are skipped in silence` };
    out.push({ container: p, identity_container: c, asset: hits[0], identity: `build-identity-${c}.json`, files: hits.length, payload: kind });
  }
  return { code: 0, expect: out };
}

/* --list-missing answers the other question the same data can answer: which declared platforms this release
 * does NOT carry. The allow_missing path publishes anyway, so what matters there is that the absence is
 * DECLARED on the release and in the run, not that a check was skipped quietly. Exit 0 with the lists; 3 when
 * the release's assets or the declaration could not be read. */
if (args.includes('--list-missing')) {
  const fam = arg('family'); const ap = arg('assets');
  if (!fam || !ap) { console.log('COULD-NOT-RUN: --family and --assets are required'); process.exit(3); }
  let list;
  try { list = JSON.parse(fs.readFileSync(ap, 'utf8')); } catch { console.log(`COULD-NOT-RUN: ${ap} does not parse as a JSON array of asset names`); process.exit(3); }
  const data = JSON.parse(fs.readFileSync(path.join(here, 'products.json'), 'utf8'));
  const entry = (data.release_platforms || {})[fam];
  if (!entry) { console.log(`COULD-NOT-RUN: products.json declares no release_platforms.${fam}`); process.exit(3); }
  const present = []; const missing = [];
  for (const pl of entry.platforms || []) {
    const suffix = (entry.assets || {})[pl]?.[0];
    (suffix && list.some((a) => a.endsWith(suffix)) ? present : missing).push(pl);
  }
  console.log(JSON.stringify({ present, missing }));
  process.exit(0);
}

if (args.includes('--self-test')) {
  const data = JSON.parse(fs.readFileSync(path.join(here, 'products.json'), 'utf8'));
  let bad = 0;
  const case_ = (name, got, wantCode, wantText, check) => {
    const ok = got.code === wantCode && (!wantText || got.why.includes(wantText)) && (!check || check(got));
    if (ok) { console.log('PASS: ' + name); return; }
    bad += 1;
    console.log(`FAIL: ${name} -> exit ${got.code} (wanted ${wantCode}) ${got.why || JSON.stringify(got.expect)}`);
  };
  // The fixture is the release as it actually is: cortex-desktop-v5.162.21, both mac architectures included.
  const real = ['CORTEX-Setup-5.162.21-70.exe', 'CORTEX-Setup-5.162.21-70.exe.sha256',
    'CORTEX-Linux-5.162.21-amd64.deb', 'CORTEX-Linux-5.162.21-amd64.deb.sha256',
    'CORTEX-Linux-5.162.21-x86_64.AppImage', 'CORTEX-Linux-5.162.21-x86_64.AppImage.sha256',
    'CORTEX-macOS-5.162.21-arm64.dmg', 'CORTEX-macOS-5.162.21-x64.dmg', 'CORTEX-5.162.21-mac.sha256',
    'build-identity-win.json', 'build-identity-linux.json', 'build-identity-mac.json'];
  case_('the real asset list yields one line per declared platform', build(data, 'cortex-desktop', real), 0, '',
    (g) => g.expect.length === 3 && g.expect.map((e) => e.container).join(',') === 'windows,linux,mac'
      && g.expect.every((e) => e.identity === 'build-identity-' + e.identity_container + '.json')
      && g.expect.find((e) => e.container === 'windows').identity_container === 'win');
  // The wrong-name case: a platform whose container is not declared is refused, so a name typed into a
  // workflow can never become the thing the gate asserts.
  const noContainer = JSON.parse(JSON.stringify(data));
  // windows is the platform whose container name differs from its own ("win"), so deleting it is the case a
  // fallback to the platform name would silently pass.
  delete noContainer.release_platforms['cortex-desktop'].identity_container.windows;
  case_('a platform that declares no container name is refused, by name',
    build(noContainer, 'cortex-desktop', real), 1, '[no-identity-container-declared]');
  const noFam = JSON.parse(JSON.stringify(data));
  delete noFam.release_platforms['cortex-desktop'];
  case_('a family that is not declared is refused, by name',
    build(noFam, 'cortex-desktop', real), 1, '[no-family-declared]');
  case_('a platform with no file on the release is refused, by name',
    build(data, 'cortex-desktop', real.filter((a) => !a.endsWith('.dmg'))), 1, '[platform-has-no-asset]');
  // The real mac platform ships two dmgs. That is not ambiguity: one representative is chosen by name, and the
  // count travels with it so a single file is never read as the whole platform.
  case_('a platform shipping two architectures is asserted on the first by name, not refused',
    build(data, 'cortex-desktop', real), 0, '',
    (g) => g.expect.find((e) => e.container === 'mac').asset === 'CORTEX-macOS-5.162.21-arm64.dmg'
      && g.expect.find((e) => e.container === 'mac').files === 2);
  case_('a platform whose suffix nobody carries is refused, by name',
    build(data, 'cortex-desktop', real.map((a) => a.replace('.exe', '.msi'))), 1, '[platform-has-no-asset]');
  if (bad) { console.log(`desk-expect self-test: FAILED (${bad} case(s))`); process.exit(1); }
  console.log('desk-expect self-test: 6 passed');
  process.exit(0);
}

const family = arg('family');
const assetsPath = arg('assets');
const outPath = arg('out');
if (!family || !assetsPath || !outPath) { console.log('COULD-NOT-RUN: --family, --assets and --out are required'); process.exit(3); }
if (!fs.existsSync(assetsPath)) { console.log(`COULD-NOT-RUN: no ${assetsPath}, so what this release carries was not read`); process.exit(3); }
let assets;
try { assets = JSON.parse(fs.readFileSync(assetsPath, 'utf8')); } catch (e) { console.log(`COULD-NOT-RUN: ${assetsPath} does not parse as a JSON array of asset names`); process.exit(3); }
if (!Array.isArray(assets)) { console.log(`COULD-NOT-RUN: ${assetsPath} is not a JSON array of asset names`); process.exit(3); }
const data = JSON.parse(fs.readFileSync(path.join(here, 'products.json'), 'utf8'));
const got = build(data, family, assets);
if (got.code !== 0) { console.log('REFUSED: ' + got.why); process.exit(got.code); }
fs.writeFileSync(outPath, JSON.stringify(got.expect, null, 1) + '\n');
console.log('wrote ' + outPath + ': ' + got.expect.map((e) => `${e.container}=${e.asset}`).join(' '));
