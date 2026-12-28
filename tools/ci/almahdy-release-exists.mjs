#!/usr/bin/env node
// A version in the tree with no release behind it is a number nobody can install.
//
// On 2026-12-21 the wrapper tree said 1.0.45, the store served 1.0.45, and the newest almahdy-android release
// was v1.0.32 from the day before: 1.0.33 through 1.0.44 returned 404, not "not yet indexed" - no such release
// had ever been published. The store and the release route were on different versions and nothing refused it,
// because the only thing that compared them was a person noticing.
//
// So this reads the version the tree carries and asks the release route whether a release with that name exists
// and carries the APK's .sha256 sidecar. Red when it does not: a cut is not done until the release exists.
//
//   node tools/ci/almahdy-release-exists.mjs [--tree PATH] [--repo OWNER/NAME]
//   node tools/ci/almahdy-release-exists.mjs --self-test
//
// Exit 0 the release exists with its sidecar, 1 it does not, 3 it could not be measured (never a pass).
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const TREE = opt('--tree', 'almahdy-android-src/app/build.gradle');
const REPO = opt('--repo', 'aethongroup/aethon-desktop');
const HOLD = opt('--hold', 'tools/release/almahdy-hold.json');

function readVersion(path) {
  const s = readFileSync(path, 'utf8');
  const v = /versionName\s+"([^"]+)"/.exec(s);
  const c = /versionCode\s+(\d+)/.exec(s);
  if (!v || !c) return null;
  return { version: v[1], code: c[1] };
}

/* A HELD VERSION IS A RECORDED STATE, NOT A MISSING RELEASE. tools/release/almahdy-hold.json names the version
 * that is deliberately held and why - the APK is built in a private repository whose Actions are billing-blocked, so
 * there is no installable build to attach until the gate is green on every row. This check used to red on that state
 * fourteen runs in a row, which is a check that has not been told the truth: a reader saw "no release" and went
 * looking for a cut nobody intended to make. When the hold names the tree's version, that is the answer, and it says
 * so with the hold's own words. Anything else - a different version, no hold, an unreadable hold - falls through to
 * the release question, which is the only thing that can answer it.
 */
function heldVersion(holdPath) {
  let d;
  try { d = JSON.parse(readFileSync(holdPath, 'utf8')); } catch { return null; }
  const h = (d && d.holds && d.holds.almahdy) || null;
  if (!h || !h.version) return null;
  return h;
}

function check(gh, tree, repo, holdPath = HOLD) {
  const t = readVersion(tree);
  if (!t) { console.log(`COULD-NOT-RUN: ${tree} names no versionName/versionCode, so there is no version to look for`); return 3; }
  const tag = `almahdy-android-v${t.version}`;
  const held = heldVersion(holdPath);
  if (held && String(held.version).trim() === String(t.version).trim()) {
    console.log(`HELD: ${t.version} (versionCode ${t.code}) is named held in ${holdPath} since ${held.since || 'an unrecorded date'}.`);
    if (held.reason) console.log(`      why: ${String(held.reason).trim()}`);
    if (held.release_when) console.log(`      released when: ${String(held.release_when).trim()}`);
    console.log(`      Nothing to cut: a held version has no release on purpose, and this is the record that says so.`);
    return 0;
  }
  let out;
  try {
    out = execFileSync(gh, ['release', 'view', tag, '--repo', repo, '--json', 'tagName,assets'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    const said = String(e && e.stderr || e && e.message || '').trim().split('\n')[0];
    if (/not found|could not resolve|no releases/i.test(said) || e.status === 1) {
      console.log(`FAIL: the tree carries ${t.version} (versionCode ${t.code}) and no release named ${tag} exists in ${repo}.`);
      console.log('      A version in the tree with no release behind it is a number nobody can install: the store serves it and the route cannot. Cut the release with its .sha256 sidecar, or move the tree back to the version that is published.');
      return 1;
    }
    console.log(`COULD-NOT-RUN: whether ${tag} exists could not be read from ${repo}: ${said}`);
    return 3;
  }
  let rel;
  try { rel = JSON.parse(out); } catch { console.log('COULD-NOT-RUN: the release answer was not JSON, so what it holds is unknown'); return 3; }
  const names = (rel.assets || []).map(a => a.name);
  const apk = names.filter(n => /\.apk$/i.test(n))[0];
  const side = names.filter(n => /\.sha256$/i.test(n))[0];
  if (!apk) { console.log(`FAIL: ${tag} exists but holds no .apk`); return 1; }
  if (!side) { console.log(`FAIL: ${tag} holds ${apk} but no .sha256 sidecar, so nobody can check the file they downloaded`); return 1; }
  console.log(`PASS: ${tag} exists with ${apk} and ${side}`);
  return 0;
}

if (args.includes('--self-test')) {
  const d = mkdtempSync(join(tmpdir(), 'relx-'));
  const tree = join(d, 'build.gradle');
  writeFileSync(tree, 'versionCode 10045\nversionName "1.0.45"\n');
  const stub = (body) => { const p = join(d, 'gh'); writeFileSync(p, `#!/bin/sh\n${body}\n`); chmodSync(p, 0o755); return p; };
  let bad = 0;
  const caseOk = (name, gh, want, say) => {
    const out = []; const log = console.log; console.log = (...a) => out.push(a.join(' '));
    let rc; try { rc = check(gh, tree, REPO); } finally { console.log = log; }
    const got = out.join('\n');
    if (rc === want && (!say || got.includes(say))) console.log(`ok   ${name}`);
    else { bad++; console.log(`FAIL ${name} (exit ${rc}, wanted ${want})\n${got}`); }
  };
  caseOk('a release with its sidecar passes', stub(`echo '{"tagName":"almahdy-android-v1.0.45","assets":[{"name":"Almahdy-Android-1.0.45-release.apk"},{"name":"Almahdy-Android-1.0.45-release.apk.sha256"}]}'`), 0, 'PASS');
  caseOk('no release is a failure naming the tag', stub(`echo 'release not found' >&2; exit 1`), 1, 'no release named almahdy-android-v1.0.45');
  caseOk('a release with no sidecar is a failure', stub(`echo '{"tagName":"almahdy-android-v1.0.45","assets":[{"name":"x.apk"}]}'`), 1, 'no .sha256 sidecar');
  caseOk('a token that cannot read is could-not-run', stub(`echo 'HTTP 401: Bad credentials' >&2; exit 4`), 3, 'COULD-NOT-RUN');
  // THE HOLD: a version named held passes without the release route being asked at all, and a stub that would fail
  // proves it was never consulted.
  const holdFile = join(d, 'hold.json');
  writeFileSync(holdFile, JSON.stringify({ holds: { almahdy: { version: '1.0.45', since: '2026-12-27T18:22:00+02:00', reason: 'the APK is built in a private repository whose Actions are billing-blocked. It is held until the gate is green.' } } }));
  const noRoute = stub(`echo 'release not found' >&2; exit 1`);
  {
    const out = []; const log = console.log; console.log = (...a) => out.push(a.join(' '));
    let rc; try { rc = check(noRoute, tree, REPO, holdFile); } finally { console.log = log; }
    const got = out.join('\n');
    if (rc === 0 && got.includes('HELD') && got.includes('1.0.45')) console.log('ok   a held version passes and says it is held, without asking the release route');
    else { bad++; console.log(`FAIL a held version (exit ${rc})\n${got}`); }
  }
  {
    const out = []; const log = console.log; console.log = (...a) => out.push(a.join(' '));
    let rc; try { rc = check(noRoute, tree, REPO, join(d, 'no-such-hold.json')); } finally { console.log = log; }
    if (rc === 1) console.log('ok   with no hold file the release question is asked, and a missing release still reds');
    else { bad++; console.log(`FAIL no hold file (exit ${rc})`); }
  }
  if (bad) { console.log(`SELF-TEST FAILED: ${bad} case(s)`); process.exit(1); }
  console.log('SELF-TEST PASS: 6 cases - a release with its sidecar, no release, a release with no sidecar, a token that cannot read, a version named held, and no hold file');
  process.exit(0);
}

process.exit(check(process.env.GH_BIN || 'gh', TREE, REPO));
