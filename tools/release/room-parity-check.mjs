#!/usr/bin/env node
// Does the installed Al-Hayat Room app carry what the room's site is serving?
//
// The rule is one line and it is months old: every app carries what its web version carries. EON answers it with
// tools/parity-check.mjs in its own repository - build ids, packs and marker counts, app against live. The room
// had nothing that asked it: its deploy dispatches the APK cut and its cut publishes, but no check ever held the
// packaged page against the served one, so a packaged page left behind would have gone unnoticed until somebody
// opened the app and found it stale.
//
// The room is not EON in one respect that decides the shape of this check. EON bundles a copy of the site and
// serves the same files, so the two sides can be compared file by file. The room packages one inlined app.html
// and serves an index plus separate scripts, so the bytes cannot be equal by construction. What both sides do
// carry is the build label, and what the package carries is a machine-readable identity document -
// assets/build-identity.json - whose capabilities are a list of strings that must be present and absent in the
// page. So this check compares the label both sides state, and then holds BOTH pages to the same capability
// list: a page that lost the credit line, or grew a per-room join code, or stopped naming its server, is caught
// on whichever side it happened, whether or not anybody remembered to bump a number.
//
// USAGE
//   node tools/release/room-parity-check.mjs [--apk FILE | --apk-url URL] [--site ORIGIN]
//   node tools/release/room-parity-check.mjs --self-test
//
// EXIT: 0 in parity, 1 drift, 3 could not run (a side could not be read - which is not a verdict).
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const LABEL = /<meta\s+name="build"\s+content="([^"]+)"/i;
const SCRIPT = /<script[^>]+src="([^"]+)"/gi;

function labelOf(html) {
  const m = LABEL.exec(html || '');
  return m ? m[1] : null;
}

// A capability is a rule, not a sentence: strings that must be there and strings that must not.
function holdCapability(cap, text) {
  const missing = (cap.present || []).filter((s) => !text.includes(s));
  const grew = (cap.absent || []).filter((s) => text.includes(s));
  return { ok: missing.length === 0 && grew.length === 0, missing, grew };
}

export function compare(app, live) {
  const problems = [];
  const lines = [];
  lines.push(`the installed app : build ${app.label || '(no label in the packaged page)'}, ${app.capabilities.length} capability rule(s) from its identity document`);
  lines.push(`the live site     : build ${live.label || '(no label in the served page)'}, service worker version ${live.swVersion || '(unreadable)'} (read at ${live.readAt})`);

  if (!app.label) problems.push('the packaged page carries no build label, so the app cannot say which build it is');
  if (!live.label) problems.push('the served page carries no build label, so the site cannot say which build it is');
  if (app.label && live.label && app.label !== live.label) {
    problems.push(`the app is build ${app.label} and the site is build ${live.label}`);
  }
  /* THE VERSION IS THE CLAIM, NOT THE HASH THAT FOLLOWS IT. A room service worker names its cache
     `<version>-<hash>` - the live one on 2026-12-23 was 1.5.147-64fa500f - while the page's label carries
     the version alone (alhayat-room-web-1.5.147). Requiring the label to end with the whole cache name made
     a page and a worker that agree on 1.5.147 read as "the site disagrees with itself", which is a drift
     reported by a check that could not see the difference between a version and its digest. The version is
     the part before the first dash; a page at 1.5.146 against a worker at 1.5.147-... still drifts, and the
     self-test holds both directions. */
  /* SINCE 2026-12-27 THE LABEL IS A CONTENT ID, SO THE VERSION IS NO LONGER IN IT. The page prints the build
     the bytes are (v-plus-hex) and keeps the release number in the alhayat-web marker beside it, because the
     fleet's served-document checker reds a display stamp in that meta. So the self-agreement question changes
     with the label: an id-shaped label has to be carried by the worker's cache name (alhayat-<version>-<id>-<hash>),
     and a display label keeps the version rule this check has always had. Both shapes are tested below, because
     an APK cut from an older tree still carries the old shape and this check reads it. */
  const labelIsId = /^v[0-9a-f]{7,}$/.test(String(live.label || ''));
  const swVersionOnly = live.swVersion ? String(live.swVersion).split('-')[0] : '';
  if (live.label && live.swVersion && labelIsId) {
    if (!String(live.swVersion).includes(live.label)) {
      problems.push(`the served page calls itself ${live.label} while its service worker says ${live.swVersion}, so the site disagrees with itself`);
    }
  } else if (live.label && swVersionOnly && !live.label.endsWith(swVersionOnly)) {
    problems.push(`the served page calls itself ${live.label} while its service worker says ${live.swVersion}, so the site disagrees with itself`);
  }

  // The content rules, held against both pages. This is the half that a label cannot cover: two pages can wear
  // the same label and differ, and the label is written by the same lane that could forget to bump it.
  let agreed = 0;
  for (const cap of app.capabilities) {
    const inApp = holdCapability(cap, app.text);
    const inLive = holdCapability(cap, live.text);
    if (inApp.ok && inLive.ok) { agreed++; continue; }
    if (!inApp.ok && !inLive.ok) {
      // Neither side holds it: the rule is no longer true of the product at all, which is a fact about the rule
      // rather than about parity. Said out loud so it cannot read as agreement.
      lines.push(`  note: capability '${cap.id}' holds on neither side (missing in both: ${[...new Set([...inApp.missing, ...inLive.missing])].join(', ') || 'none'}; present in both: ${[...new Set([...inApp.grew, ...inLive.grew])].join(', ') || 'none'}) - not counted as agreement`);
      continue;
    }
    const side = inApp.ok ? 'the live site' : 'the installed app';
    const bad = inApp.ok ? inLive : inApp;
    problems.push(`capability '${cap.id}' (${cap.says || 'no description'}) holds in ${inApp.ok ? 'the app' : 'the site'} and fails in ${side}: missing ${bad.missing.join(', ') || 'nothing'}; present but must not be ${bad.grew.join(', ') || 'nothing'}`);
  }
  lines.push(`  capabilities   : ${agreed} of ${app.capabilities.length} hold on both sides`);

  return { problems, lines, agreed, total: app.capabilities.length };
}

async function get(url) {
  const res = await fetch(url, { headers: { 'cache-control': 'no-cache', 'user-agent': 'aethon-room-parity/1.0' } });
  if (!res.ok) throw new Error(`${url} answered HTTP ${res.status}`);
  return await res.text();
}

async function readLive(site) {
  const origin = site.replace(/\/$/, '');
  const index = await get(`${origin}/?parity=${Date.now()}`);
  const swVersion = await (async () => {
    try {
      const sw = await get(`${origin}/sw.js?parity=${Date.now()}`);
      const m = /const\s+VERSION\s*=\s*"([^"]+)"/.exec(sw);
      return m ? m[1] : null;
    } catch { return null; }
  })();
  let text = index;
  const srcs = [...index.matchAll(SCRIPT)].map((m) => m[1]).filter((s) => !/^https?:/.test(s));
  for (const src of srcs) {
    try { text += '\n' + await get(`${origin}/${src.replace(/^\//, '')}?parity=${Date.now()}`); }
    catch (e) { throw new Error(`the served page loads ${src} and it could not be read: ${e.message}`); }
  }
  return { label: labelOf(index), swVersion, text, readAt: new Date().toISOString().replace(/\.\d+Z$/, 'Z'), scriptsRead: srcs.length };
}

function readApk(apk) {
  const dir = mkdtempSync(join(tmpdir(), 'room-apk-'));
  execFileSync('unzip', ['-o', '-q', apk, 'assets/app.html', 'assets/build-identity.json', '-d', dir]);
  const htmlPath = join(dir, 'assets', 'app.html');
  const idPath = join(dir, 'assets', 'build-identity.json');
  if (!existsSync(htmlPath)) throw new Error('the APK carries no assets/app.html, so there is no packaged page to compare');
  const html = readFileSync(htmlPath, 'utf8');
  let identity = {};
  if (existsSync(idPath)) {
    try { identity = JSON.parse(readFileSync(idPath, 'utf8')); } catch (e) { throw new Error(`assets/build-identity.json is not readable JSON: ${e.message}`); }
  }
  return {
    label: labelOf(html),
    text: html,
    capabilities: Array.isArray(identity.capabilities) ? identity.capabilities : [],
    identityBuild: identity.build || null,
    builtAt: identity.builtAt || null
  };
}

function selfTest() {
  let fails = 0;
  const ok = (c, m) => { if (!c) { console.error('FAIL ' + m); fails++; } else console.log('ok   ' + m); };
  const caps = [
    { id: 'credit-line', says: 'the credit line is in the page', present: ['مركز الحياة'], absent: [] },
    { id: 'names-no-datum', says: 'the page names no DATUM', present: [], absent: ['DATUM'] }
  ];
  const app = (over = {}) => ({ label: 'alhayat-room-web-1.5.39', text: 'مركز الحياة page', capabilities: caps, ...over });
  const live = (over = {}) => ({ label: 'alhayat-room-web-1.5.39', swVersion: '1.5.39', text: 'مركز الحياة page', readAt: 'now', ...over });

  let r = compare(app(), live());
  ok(r.problems.length === 0 && r.agreed === 2, 'the same label and the same content read as in parity');

  r = compare(app(), live({ label: 'alhayat-room-web-1.5.40', swVersion: '1.5.40' }));
  ok(r.problems.some((p) => /the app is build .* and the site is build/.test(p)), 'a site ahead of the app is drift, named');

  r = compare(app({ text: 'مركز الحياة page DATUM' }), live());
  ok(r.problems.some((p) => /names-no-datum.*holds in the site and fails in the installed app/.test(p)), 'a page that grew a forbidden string is drift, named with the capability');

  r = compare(app(), live({ label: 'alhayat-room-web-1.5.39', swVersion: '1.5.40' }));
  ok(r.problems.some((p) => /disagrees with itself/.test(p)), 'a site whose page and service worker disagree is drift');

  // The shape the live site actually serves: a label with the version, a worker cache name with the version
  // and a content hash. Same version, so no drift - measured 2026-12-23 on run 51323314345.
  r = compare(app({ label: 'alhayat-room-web-1.5.147' }), live({ label: 'alhayat-room-web-1.5.147', swVersion: '1.5.147-64fa500f' }));
  ok(!r.problems.some((p) => /disagrees with itself/.test(p)), 'a label and a worker cache name that share a version do not drift');

  // And the other direction still holds with a hash present: 1.5.146 against 1.5.147-... is drift.
  r = compare(app({ label: 'alhayat-room-web-1.5.147' }), live({ label: 'alhayat-room-web-1.5.146', swVersion: '1.5.147-64fa500f' }));
  ok(r.problems.some((p) => /disagrees with itself/.test(p)), 'a version behind the worker still drifts when the worker carries a hash');

  // THE ID SHAPE THE SITE SERVES FROM 2026-12-27: the label is a content id and the worker cache name carries it
  // after the release (alhayat-1.5.321-v3e85444-1ca92289). Same id, so no drift; another id, drift.
  r = compare(app({ label: 'v3e85444' }), live({ label: 'v3e85444', swVersion: '1.5.321-v3e85444-1ca92289' }));
  ok(!r.problems.some((p) => /disagrees with itself/.test(p)), 'an id label the worker cache name carries does not drift');
  r = compare(app({ label: 'v3e85444' }), live({ label: 'v3e85444', swVersion: '1.5.321-v0badf00-1ca92289' }));
  ok(r.problems.some((p) => /disagrees with itself/.test(p)), 'an id label the worker cache name does not carry is drift');

  r = compare(app({ label: null }), live());
  ok(r.problems.some((p) => /packaged page carries no build label/.test(p)), 'an app that cannot name its build is drift');

  r = compare(app({ capabilities: [] }), live());
  ok(r.problems.length === 0 && r.total === 0, 'no capability rules read as zero rules, not as agreement');

  if (fails) { console.error(`SELF-TEST FAILED: ${fails} case(s)`); process.exit(1); }
  console.log('SELF-TEST OK: same label and content in parity; a site ahead of the app drift; a forbidden string in the packaged page drift; a site whose page and service worker disagree drift; an app with no label drift; no rules counted as zero, not as agreement.');
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--self-test')) { selfTest(); return 0; }
  const flag = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
  const site = flag('site', 'https://alhayat-room.aethongroup.workers.dev');
  let apk = flag('apk', null);
  const apkUrl = flag('apk-url', 'https://datum-dl.pages.dev/latest/alhayat-room/android');
  if (!apk) {
    apk = join(mkdtempSync(join(tmpdir(), 'room-dl-')), 'app.apk');
    execFileSync('curl', ['-sSL', '--max-time', '180', apkUrl, '-o', apk], { stdio: 'inherit' });
  }
  let appModel;
  try { appModel = readApk(apk); }
  catch (e) { console.error(`COULD-NOT-RUN: the APK could not be read (${e.message}). Nothing was decided about the app.`); return 3; }
  let liveModel;
  try { liveModel = await readLive(site); }
  catch (e) { console.error(`COULD-NOT-RUN: the live site could not be read (${e.message}). That is not evidence about the app.`); return 3; }

  const { problems, lines } = compare(appModel, liveModel);
  for (const l of lines) console.log(l);
  console.log(`the packaged identity: build ${appModel.identityBuild || '(none)'}, built ${appModel.builtAt || '(unrecorded)'}`);
  if (problems.length) {
    console.log('');
    for (const p of problems) console.log('DRIFT: ' + p);
    console.log('\nDRIFT: the installed app does not carry what the room site carries. The next cut from the current tree is what fixes it; this check re-cuts nothing.');
    return 1;
  }
  console.log('\nIN PARITY: the packaged page and the served page state the same build and hold the same capability rules.');
  return 0;
}

main().then((c) => process.exit(c)).catch((e) => { console.error('COULD-NOT-RUN: ' + (e && e.message ? e.message : e)); process.exit(3); });
