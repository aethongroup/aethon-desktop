#!/usr/bin/env node
/* THE PAGE AND THE APK MUST NAME THE SAME VERSION, because the APK carries the page.

 * Why this exists: on 2026-12-23 the served version.json said 1.5.146 and offered an APK whose own bundled page
 * was 1.5.141 - five cuts behind - and nothing noticed. The rule that produced the gap ("the APK is a shell that
 * loads the live page, so a page fix reaches every phone") was false: the published APK's classes.dex carries no
 * file:// and no android_asset, and carries http:// and 127.0.0.1 - the WebView is served the app's own
 * assets/app.html from a loopback server inside the app. So the phone renders the bundled page, and a page
 * deploy that does not move the pointer leaves every installed copy on the older page while the site offers the
 * newer one.

 * What it compares, and why these two fields: `version` is the number the APK can prove (it is what the pointer
 * serves), `versionName` is the pointer's own number. They are the same fact written twice, so a difference is
 * not a preference, it is one half of the product being older than the other.

 * A GAP IS A WARNING FOR ONE HOUR AND A FAILURE AFTER IT. A warning that stays a warning forever is the thing
 * that let this gap live: the old rule said the cheaper sentence every time and nobody had to act on it. So the
 * check measures how long the page has named its version and escalates on that age:
 *   - they agree: pass, and the age is irrelevant.
 *   - they disagree and the page has named its version for less than the limit: a warning, with the minutes, and
 *     the sentence says when it will fail.
 *   - they disagree and it has been the limit or more: a failure that says how long, not only that.
 * The age is not remembered in a file and not carried in an artifact: it is read from git, from the commit that
 * last set this version in alhayat-room/app/version.json. That is the moment the page started naming it, it
 * cannot drift from the tree, and it needs no state a workflow has to write back. When git cannot answer (no
 * history, no such commit) the check says so and does not fail: an unmeasurable age is not evidence of a fresh
 * gap, and a check that fails on its own blindness teaches people to ignore it.

 * Usage:
 *   node tools/release/check-apk-pointer.mjs [--served-file PATH | --url URL] [--version-file PATH] [--max-lag-minutes N] [--json]
 *   node tools/release/check-apk-pointer.mjs --self-test
 * Exit: 0 the two agree, or they disagree and the gap is younger than the limit; 1 they disagree and the gap is
 *       older than the limit, or the pointer is missing; 3 the served document could not be read.
 */
import { execFileSync } from 'node:child_process';

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const has = (n) => argv.includes('--' + n);
const URL_DEFAULT = 'https://alhayat-room.aethongroup.workers.dev/version.json';
const VERSION_FILE = 'alhayat-room/app/version.json';

/* When the page started naming this version, from the commit that last set it. Null when git cannot answer. */
function namedSince(version, versionFile) {
  try {
    const out = execFileSync('git', ['log', '-1', '--format=%ct', '-S', '"version": "' + version + '"', '--', versionFile],
      { encoding: 'utf8', timeout: 20000 }).trim();
    const secs = Number(out);
    return Number.isFinite(secs) && secs > 0 ? secs * 1000 : null;
  } catch (e) {
    return null;
  }
}

/* The escalation, with the age passed in so a test can plant it instead of waiting an hour for one. */
function escalate(page, apk, since, limit) {
  const ageMin = since == null ? null : Math.floor((Date.now() - since) / 60000);
  const base = 'the page has named ' + page + ' and the APK pointer still names ' + apk +
    ' - the APK carries its own bundled page, so every installed copy is showing ' + apk + ' content while the site offers ' + page + '.';
  if (ageMin == null) {
    return { code: 0, line: 'WARNING: ' + base + ' The age of the gap could not be read from git, so it is not escalated; cut the APK from this tree.' };
  }
  if (ageMin >= limit) {
    return { code: 1, line: 'FAIL: the page has named ' + page + ' for ' + ageMin + ' minutes and the APK pointer still names ' + apk +
      ' - so every installed copy has been showing ' + apk + ' content while the site offered ' + page + ' for ' + ageMin + ' minutes. Cut the APK from this tree.' };
  }
  return { code: 0, line: 'WARNING: ' + base + ' The page has named ' + page + ' for ' + ageMin + ' minutes; this fails at ' + limit + '.' };
}

function verdict(doc, opts) {
  const o = opts || {};
  const limit = o.limit == null ? 60 : o.limit;
  if (!doc || typeof doc !== 'object') {
    return { code: 3, line: 'COULD-NOT-RUN: the served document is not an object, so what the page names was not read' };
  }
  const page = doc.version == null ? '' : String(doc.version);
  const apk = doc.versionName == null ? '' : String(doc.versionName);
  if (!page) {
    return { code: 3, line: 'COULD-NOT-RUN: the served document carries no version, so there is nothing to compare the APK pointer with' };
  }
  if (!apk) {
    return { code: 1, line: 'FAIL: the page names ' + page + ' and the served document carries no APK pointer (versionName), so no installed copy can be offered this page' };
  }
  if (page === apk) return { code: 0, line: 'ok: the page and the APK both name ' + page };
  const since = o.since === undefined ? namedSince(page, o.versionFile || VERSION_FILE) : o.since;
  return escalate(page, apk, since, limit);
}

/* The request says which check made it. A fetch with no user agent arrives at the Worker as "node", a
   bucket every node script in this repository shares, so an hour of /version traffic cannot be attributed
   to any of them - measured 2026-12-24, "node" was the second largest bucket on the Worker host after a
   Cloudflare address, spread over 310 distinct runner IPs. Named, it is attributable on the next reading. */
const UA = 'aethon-check-apk-pointer/1';

async function served() {
  const file = arg('served-file', '');
  if (file) {
    const { readFileSync } = await import('node:fs');
    return JSON.parse(readFileSync(file, 'utf8'));
  }
  const url = arg('url', URL_DEFAULT);
  const r = await fetch(url, { signal: AbortSignal.timeout(20000), headers: { 'user-agent': UA } });
  if (!r.ok) throw new Error('the served document answered ' + r.status);
  return r.json();
}

if (has('self-test')) {
  /* A version this tree does not carry, so git answers null for it and the unmeasurable-age branch is exercised
     by the doc cases; the escalation itself is exercised below with the age planted. */
  /* THE AGE IS PLANTED IN EVERY CASE THAT HAS ONE, because reading it from git makes a case depend on the
     repository it runs in: the first version of this self-test asked git for 1.5.141, got an answer locally and
     none in the deploy's fresh checkout, and the "ahead" case then took the unmeasurable-age branch and failed
     a deploy that had landed. A self-test that depends on history is not a test of the rule. */
  const HOUR_AGO = Date.now() - 63 * 60000;
  const FIVE_MIN_AGO = Date.now() - 5 * 60000;
  const cases = [
    ['the page and the APK agree', { version: '1.5.146', versionName: '1.5.146' }, { limit: 60 }, 0],
    ['the APK is behind the page and the gap is over the limit', { version: '1.5.146', versionName: '1.5.141' }, { since: HOUR_AGO, limit: 60 }, 1],
    ['the APK is behind the page and the gap is young', { version: '1.5.146', versionName: '1.5.141' }, { since: FIVE_MIN_AGO, limit: 60 }, 0],
    ['the APK is ahead of the page', { version: '1.5.141', versionName: '1.5.146' }, { since: HOUR_AGO, limit: 60 }, 1],
    ['the document carries no pointer at all', { version: '1.5.146' }, { limit: 60 }, 1],
    ['the document carries no page number', { versionName: '1.5.146' }, { limit: 60 }, 3],
    ['the document is not an object', null, { limit: 60 }, 3],
    ['the gap is real and the age cannot be read, so it warns rather than failing', { version: '9.9.999', versionName: '9.9.141' }, { since: null, limit: 60 }, 0]
  ];
  let bad = 0;
  for (const [name, doc, opts, want] of cases) {
    const got = verdict(doc, opts);
    const ok = got.code === want;
    if (!ok) bad += 1;
    console.log((ok ? 'PASS' : 'FAIL') + ' self-test: ' + name + ' (expected exit ' + want + ', got ' + got.code + ')');
  }
  for (const [mins, want] of [[5, 0], [63, 1]]) {
    const line = escalate('1.5.146', '1.5.141', Date.now() - mins * 60000, 60);
    const ok = line.code === want && line.line.includes(mins + ' minutes');
    if (!ok) bad += 1;
    console.log((ok ? 'PASS' : 'FAIL') + ' self-test: a gap of ' + mins + ' minutes (expected exit ' + want + ', got ' + line.code + ') -> ' + line.line.slice(0, 100));
  }
  process.exit(bad ? 1 : 0);
}

try {
  const doc = await served();
  const got = verdict(doc, { limit: Number(arg('max-lag-minutes', '60')), versionFile: arg('version-file', VERSION_FILE) });
  if (has('json')) console.log(JSON.stringify({ code: got.code, line: got.line, version: doc && doc.version, versionName: doc && doc.versionName }));
  else console.log(got.line);
  process.exit(got.code);
} catch (e) {
  console.log('COULD-NOT-RUN: the served document could not be read (' + String(e.message || e).slice(0, 160) + ')');
  process.exit(3);
}
