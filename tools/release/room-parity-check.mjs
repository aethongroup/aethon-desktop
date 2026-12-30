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
import { createHash } from 'node:crypto';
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
    builtAt: identity.builtAt || null,
    // THE WHOLE DOCUMENT, because a check that reads three fields of an identity cannot notice the ones that
    // would have answered the question. Measured 2026-12-30: this file's own author reported "the identity
    // carries no commit" from the first forty lines of a sorted-key JSON whose capabilities array sits
    // between "capabilities" and "commit". It carries one, and so do the payload digest and the version.
    commit: identity.commit || null,
    versionName: identity.versionName || null,
    payload: identity.payload || null,
    payloadBytes: identity.payloadBytes || null,
    runId: identity.runId || null,
    sha256: createHash('sha256').update(readFileSync(htmlPath)).digest('hex'),
    bytes: readFileSync(htmlPath).length
  };
}

/* ---- PARITY: the package against itself, and no network at all ----
   The room's site redeploys on every push, so a parity that reads the live tip goes red whenever anything lands
   between cuts. Measured 2026-12-30: the site redeployed five times in six minutes on 29 Dec, one per push, and
   the row was red from then on with nothing wrong behind it. Parity is a correctness question: the package must
   carry the page its own identity describes, and that is a fact about the artifact which cannot move.
   Three comparisons, all local: the page's build label is the identity's build; the page's digest is the
   identity's payload and its length is payloadBytes; and every capability the identity declares holds in the
   packaged page. A fetch anywhere in here would make it the freshness row by accident. */
export function parity(app) {
  const problems = [];
  const lines = [];
  lines.push(`the installed app : commit ${app.commit || '(none named)'}, version ${app.versionName || '(none named)'}, build ${app.label || '(no label in the packaged page)'}, run ${app.runId || '(unrecorded)'}`);
  if (!app.label) problems.push('the packaged page carries no build label, so the package cannot say which build it is');
  if (!app.identityBuild) problems.push('assets/build-identity.json names no build, so there is nothing to hold the packaged page against');
  else if (app.label && app.label !== app.identityBuild) problems.push(`the packaged page is build ${app.label} and the identity document says ${app.identityBuild}`);
  if (!app.payload) problems.push('the identity names no payload digest, so nothing in the package ties the identity to the bytes it carries');
  else {
    if (app.payload !== app.sha256) problems.push(`the identity says the page is sha256 ${app.payload} and the page inside the APK is ${app.sha256}`);
    if (app.payloadBytes && Number(app.payloadBytes) !== app.bytes) problems.push(`the identity says the page is ${app.payloadBytes} bytes and the page inside the APK is ${app.bytes}`);
  }
  let held = 0;
  for (const cap of app.capabilities) {
    const inApp = holdCapability(cap, app.text);
    if (inApp.ok) { held++; continue; }
    problems.push(`capability '${cap.id}' (${cap.says || 'no description'}) does not hold in the packaged page: missing ${inApp.missing.join(', ') || 'nothing'}; present but must not be ${inApp.grew.join(', ') || 'nothing'}`);
  }
  lines.push(`  capabilities   : ${held} of ${app.capabilities.length} hold in the packaged page`);
  return { problems, lines, held, total: app.capabilities.length };
}

/* ---- FRESHNESS: the package against the live page, with a threshold that means something ----
   This row SHOULD move, and it is the honest version of the signal parity was producing by accident. It reports
   behind-by always - which build the site serves against which build the package carries, and how old the
   package is - and goes red only on the fact that is actionable: the live page is a different build AND the
   package is more than STALE_HOURS old. A package cut this morning against a page that moved this afternoon is
   not a defect; a package older than a day that nobody re-cut is. */
export const STALE_HOURS = 24;

export function freshness(app, live, { now = new Date(), staleHours = STALE_HOURS } = {}) {
  const problems = [];
  const lines = [];
  const built = app.builtAt ? Date.parse(app.builtAt) : NaN;
  const ageHours = Number.isFinite(built) ? (now.getTime() - built) / 3600000 : null;
  const moved = Boolean(live.label && app.identityBuild && live.label !== app.identityBuild);
  lines.push(`the installed app : build ${app.identityBuild || '(none named)'}, cut ${app.builtAt || '(unrecorded)'}${ageHours === null ? '' : `, ${ageHours.toFixed(1)}h old`}`);
  lines.push(`the live site     : build ${live.label || '(no label in the served page)'} (read at ${live.readAt}; the page's build is a content id of the served tree, so a different id means different bytes, not a different release number)`);
  lines.push(`  behind-by      : ${moved ? 'yes - the site serves a different build from the one this package carries' : 'no - the site serves the build this package carries'}`);
  if (ageHours === null) {
    problems.push('the identity records no readable builtAt, so the package has no age and staleness cannot be decided');
  } else if (moved && ageHours > staleHours) {
    problems.push(`the package is ${ageHours.toFixed(1)}h old and carries build ${app.identityBuild}, while the site serves ${live.label}: the page has moved since this cut and the re-cut that would carry it is overdue (threshold ${staleHours}h)`);
  }
  return { problems, lines, moved, ageHours, staleHours };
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

  /* THE TWO ROWS, EACH PROVED IN BOTH DIRECTIONS. A row that has only ever been seen green has not been tested:
     the question is not whether it can pass, it is whether it fails for the reason it exists. */
  const realApp = (over = {}) => ({
    label: 'vca4d35282d2f', identityBuild: 'vca4d35282d2f', builtAt: '2026-12-30T06:38:54Z',
    commit: '7ae9f7592a1e1bee44a885d166f95fc9fc2fa77a', versionName: '1.5.340', runId: '52696232855',
    payload: 'a'.repeat(64), sha256: 'a'.repeat(64), bytes: 5782944, payloadBytes: 5782944,
    text: 'مركز الحياة page', capabilities: caps, ...over
  });
  let pr = parity(realApp());
  ok(pr.problems.length === 0 && pr.held === 2, 'PARITY green: a package whose page, digest and capabilities agree with its own identity');

  pr = parity(realApp({ sha256: 'b'.repeat(64) }));
  ok(pr.problems.some((x) => /identity says the page is sha256 a+ and the page inside the APK is b+/.test(x)), 'PARITY red: a page that is not the bytes the identity names');

  pr = parity(realApp({ identityBuild: 'v0000000000000' }));
  ok(pr.problems.some((x) => /packaged page is build vca4d35282d2f and the identity document says v0000000000000/.test(x)), 'PARITY red: a page whose label is not the identity build');

  pr = parity(realApp({ payloadBytes: 1 }));
  ok(pr.problems.some((x) => /identity says the page is 1 bytes/.test(x)), 'PARITY red: a length the page does not have');

  pr = parity(realApp({ payload: null }));
  ok(pr.problems.some((x) => /names no payload digest/.test(x)), 'PARITY red: an identity that ties itself to no bytes');

  pr = parity(realApp({ text: 'مركز الحياة page DATUM' }));
  ok(pr.problems.some((x) => /capability 'names-no-datum'/.test(x)), 'PARITY red: a capability the packaged page breaks');

  const liveAt = (over = {}) => ({ label: 'vca4d35282d2f', readAt: '2026-12-30T10:00:00Z', ...over });
  let fr = freshness(realApp(), liveAt(), { now: new Date('2026-12-30T10:40:00Z') });
  ok(fr.problems.length === 0 && fr.moved === false, 'FRESHNESS green: a package cut this morning against the page it carries');

  fr = freshness(realApp(), liveAt({ label: 'v0newpage00000' }), { now: new Date('2026-12-30T10:40:00Z') });
  ok(fr.problems.length === 0 && fr.moved === true, 'FRESHNESS green: a page that moved four hours after the cut is reported behind, not red');

  fr = freshness(realApp(), liveAt({ label: 'v0newpage00000' }), { now: new Date('2026-12-31T14:00:00Z') });
  ok(fr.problems.some((x) => /the page has moved since this cut and the re-cut that would carry it is overdue/.test(x)), 'FRESHNESS red: a page that moved and a package more than a day old');

  fr = freshness(realApp(), liveAt(), { now: new Date('2026-12-31T14:00:00Z') });
  ok(fr.problems.length === 0, 'FRESHNESS green: an old package still carrying the page the site serves');

  fr = freshness(realApp({ builtAt: null }), liveAt({ label: 'v0newpage00000' }), { now: new Date('2026-12-31T14:00:00Z') });
  ok(fr.problems.some((x) => /no readable builtAt/.test(x)), 'FRESHNESS could-not-decide: no age recorded is a problem, not a pass');

  if (fails) { console.error(`SELF-TEST FAILED: ${fails} case(s)`); process.exit(1); }
  console.log('SELF-TEST OK: the label rules in both directions; PARITY green on a package that agrees with its identity and red on a wrong digest, a wrong label, a wrong length, a missing digest and a broken capability; FRESHNESS green on a fresh cut against a moved page and on an old cut against an unchanged one, red on a moved page behind a package older than a day, and a problem when the age is unrecorded.');
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--self-test')) { selfTest(); return 0; }
  const flag = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
  const wantParity = args.includes('--parity');
  const wantFresh = args.includes('--freshness');
  const both = !wantParity && !wantFresh;
  const site = flag('site', 'https://alhayat-room.aethongroup.workers.dev');
  const staleHours = Number(flag('stale-hours', STALE_HOURS));
  const now = flag('now', null) ? new Date(flag('now', null)) : new Date();
  let apk = flag('apk', null);
  const apkUrl = flag('apk-url', 'https://datum-dl.pages.dev/latest/alhayat-room/android');
  if (!apk) {
    apk = join(mkdtempSync(join(tmpdir(), 'room-dl-')), 'app.apk');
    execFileSync('curl', ['-sSL', '--max-time', '180', apkUrl, '-o', apk], { stdio: 'inherit' });
  }
  let appModel;
  try { appModel = readApk(apk); }
  catch (e) { console.error(`COULD-NOT-RUN: the APK could not be read (${e.message}). Nothing was decided about the app.`); return 3; }

  let code = 0;
  if (wantParity || both) {
    const { problems, lines } = parity(appModel);
    for (const l of lines) console.log(l);
    if (problems.length) {
      console.log('');
      for (const pr of problems) console.log('PARITY BROKEN: ' + pr);
      console.log('\nPARITY BROKEN: the package does not carry the page its own identity describes. This is a fact about the artifact and it does not depend on what the site serves today; the next cut from the current tree is what fixes it.');
      code = 1;
    } else {
      console.log('\nIN PARITY: the packaged page is the build, the bytes and the capabilities its own identity names.');
    }
  }
  if (wantFresh || both) {
    let liveModel;
    try { liveModel = await readLive(site); }
    catch (e) { console.error(`COULD-NOT-RUN: the live site could not be read (${e.message}). Freshness was not decided; that is not evidence about the app.`); return 3; }
    const { problems, lines } = freshness(appModel, liveModel, { now, staleHours });
    console.log('');
    for (const l of lines) console.log(l);
    if (problems.length) {
      for (const pr of problems) console.log('STALE: ' + pr);
      code = code || 1;
    } else {
      console.log('\nFRESH ENOUGH: the package carries the page the site serves, or it is young enough that a newer page is not a defect yet.');
    }
  }
  return code;
}

main().then((c) => process.exit(c)).catch((e) => { console.error('COULD-NOT-RUN: ' + (e && e.message ? e.message : e)); process.exit(3); });
