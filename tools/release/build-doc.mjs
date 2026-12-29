#!/usr/bin/env node
/* build-doc.mjs - /build.json is written from /version.json at deploy, never committed.
 *
 * WHY THIS EXISTS. datum-tv served two build documents that disagreed: /build.json said version 1.0.5,
 * versionCode 10005, builtAt 2026-12-20, and carried no commit at all, while /version.json said 1.0.9,
 * builtAt 2026-12-27, source_commit 64e9640. The older document was a file in the tree that nobody
 * regenerated, so it froze on the day it was committed while the site moved on for eleven days. Anything that
 * reads build.json first was told the live build was eleven days old - source-zip.mjs did exactly that until
 * 2026-12-29, and refused a product on the strength of a stale file while the fresh one named its tree.
 *
 * ONE TRUE ANSWER, NOT TWO. build.json is a projection of version.json: the same commit, the same version,
 * the same build, written by the deploy that uploads the bytes. It is not committed, so it cannot go stale
 * between deploys, and a tree that has no version.json to project from refuses rather than writing a document
 * with nothing in it.
 *
 * usage:
 *   node tools/release/build-doc.mjs --tree datum-tv/web        write <tree>/build.json from <tree>/version.json
 *   node tools/release/build-doc.mjs --verify <url> [--verify <url>...] [--settle-seconds 90]
 *       reads both documents at each URL until they agree or the deadline passes, printing every read and
 *       the URL it read. Pass the deployment URL the deploy made AND the alias: the deployment is what the
 *       run produced, the alias is a moving reference that must not condemn a publish on one read.
 *   node tools/release/build-doc.mjs --selftest
 *
 * --verify is the read-back: it fetches both documents from a live site and fails when they disagree about the
 * commit, the version or the build. That is the check the served pair never had, and it is what proves the
 * fix after a deploy rather than before it.
 *
 * exit: 0 they agree (or the document was written); 1 they disagree; 3 nothing could be measured.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const k = process.argv[i];
  if (!k.startsWith('--')) continue;
  const v = process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[++i] : 'true';
  args[k.replace(/^--/, '')] = v;
}
const say = (m) => console.log(m);
const fail = (m) => { console.error(`FAIL: ${m}`); process.exit(1); };
const couldNotMeasure = (m) => { console.error(`COULD-NOT-MEASURE: ${m}`); process.exit(3); };

/* THE FIELDS A READER OF build.json ACTUALLY READS. version and versionCode are the site's own number; commit
   is what makes the document answer "which tree is this"; build is the content id. counts travels when
   version.json carries it, because the page shows those numbers and a document that dropped them would be a
   second, poorer copy rather than a projection. */
function project(vj, repo) {
  if (!vj || typeof vj !== 'object') throw new Error('version.json is not an object, so build.json cannot be projected from it');
  const commit = String(vj.source_commit || vj.commit || '');
  if (!/^[0-9a-f]{40}$/.test(commit)) {
    throw new Error(`version.json names no 40-hex commit (source_commit ${JSON.stringify(vj.source_commit || null)}, commit ${JSON.stringify(vj.commit || null)}), so a build.json projected from it would say nothing about which tree is live`);
  }
  const doc = { repository: vj.repository || repo || '', commit, version: vj.version, build: vj.build, generated: vj.generated || vj.builtAt || null, generator: 'tools/release/build-doc.mjs (projected from version.json at deploy)' };
  if (vj.versionCode != null) doc.versionCode = vj.versionCode;
  if (vj.counts != null) doc.counts = vj.counts;
  return doc;
}

function fetchJson(url) {
  try { return JSON.parse(execFileSync('curl', ['-fsSL', '--max-time', '25', url], { encoding: 'utf8' })); }
  catch (e) { couldNotMeasure(`${url} could not be read (${String(e.stderr || e.message).trim().split('\n')[0]}), so the two documents were not compared`); }
}

/* THE COMPARISON, AS A FUNCTION, SO A FIXTURE CAN DRIVE IT WITHOUT A NETWORK. */
function compare(b, v) {
  const bc = String(b.commit || ''), vc = String(v.source_commit || v.commit || '');
  const rows = [];
  const cmp = (field, a, c) => { if (String(a) !== String(c)) rows.push(`${field}: build.json says ${JSON.stringify(a)}, version.json says ${JSON.stringify(c)}`); };
  cmp('commit', bc, vc);
  cmp('version', b.version, v.version);
  cmp('build', b.build, v.build);
  if (!/^[0-9a-f]{40}$/.test(bc)) rows.push(`commit: build.json names ${JSON.stringify(b.commit ?? null)}, which is not a 40-hex commit`);
  return { rows, bc, version: b.version, build: b.build };
}

/* A CHECK THAT READS A MOVING REFERENCE ONCE CANNOT TELL A WRONG PUBLISH FROM A SLOW ONE.
 *
 * Measured 2026-12-30 on run 52625849646: the deploy published datum-tv 1.0.10 / vcab6e7afd7e2 correctly,
 * and this function read the alias once, 0.4s after the upload, and got the PREVIOUS deployment's pair -
 * build.json 1.0.5 with no commit beside version.json 1.0.9 / v29fc16a3ff4f - and failed the run on it.
 * Minutes later the alias served the consistent pair. That is the second time this lane went red on
 * propagation rather than on content, and both times the content was right.
 *
 * So: every URL is read until the pair agrees or the deadline passes, every read is printed, and the URL is
 * printed in every sentence - including the failure. The deployment URL is the thing the run actually made
 * and is the one that must be right; the alias is a moving reference, and it is checked too because it is
 * what a person opens, but it no longer decides anything on a single read.
 */
function verify(site, settleSeconds) {
  const base = String(site).replace(/\/$/, '');
  const started = Date.now();
  const deadline = started + settleSeconds * 1000;
  let attempt = 0;
  let last = null;
  for (;;) {
    attempt += 1;
    const b = fetchJson(`${base}/build.json`);
    const v = fetchJson(`${base}/version.json`);
    const r = compare(b, v);
    if (!r.rows.length) {
      const took = Math.round((Date.now() - started) / 1000);
      say(`SETTLED after ${took}s and ${attempt} read(s) at ${base}: build.json and version.json agree - commit ${r.bc.slice(0, 12)}, version ${r.version}, build ${r.build}`);
      return true;
    }
    last = r;
    if (Date.now() >= deadline) break;
    say(`read ${attempt} at ${base}: the two documents disagree (${r.rows.length} field(s)) - waiting 10s for the reference to move`);
    try { execFileSync('sleep', ['10']); } catch (e) { /* no sleep on this box: the deadline still bounds the loop */ }
  }
  fail(`${base} serves two build documents that disagree after ${attempt} read(s) over ${Math.round(settleSeconds)}s:\n  ${last.rows.join('\n  ')}`);
}

function writeTree(dir) {
  const vjPath = path.join(dir, 'version.json');
  if (!existsSync(vjPath)) fail(`${vjPath} does not exist, so there is nothing to project build.json from`);
  const vj = JSON.parse(readFileSync(vjPath, 'utf8'));
  let doc;
  try { doc = project(vj, process.env.GITHUB_REPOSITORY || 'aethongroup/aethon-desktop'); }
  catch (e) { fail(e.message); }
  const out = path.join(dir, 'build.json');
  writeFileSync(out, JSON.stringify(doc, null, 2) + '\n');
  say(`wrote ${out}: commit ${doc.commit.slice(0, 12)}, version ${doc.version}, build ${doc.build}`);
}

function selftest() {
  const fails = [];
  const want = (c, m) => { console.log((c ? 'PASS self-test: ' : 'SELF-TEST FAIL: ') + m); if (!c) fails.push(m); };
  const sha = 'a'.repeat(40);
  const d = project({ version: '1.0.9', versionCode: 10009, build: 'v29fc16a3ff4f', source_commit: sha, counts: { live: 70 } }, 'aethongroup/aethon-desktop');
  want(d.commit === sha && d.version === '1.0.9' && d.build === 'v29fc16a3ff4f', 'the projection carries the commit, version and build');
  want(d.counts && d.counts.live === 70, 'counts travel when version.json carries them');
  want(d.versionCode === 10009, 'versionCode travels when version.json carries it');
  want(project({ version: '1', commit: sha }, '') .commit === sha, 'the "commit" spelling is accepted too');
  const threw = (() => { try { project({ version: '1', source_commit: 'abc' }, ''); return false; } catch { return true; } })();
  want(threw, 'a version.json with no full commit is refused rather than projected');
  /* THE PAIR THAT FAILED A CORRECT PUBLISH ON 2026-12-30, as a case: the previous deployment's documents,
     read off the alias before it moved. build.json 1.0.5 with no commit beside version.json 1.0.9. */
  const stale = compare({ version: '1.0.5', build: undefined, commit: '' },
                        { version: '1.0.9', build: 'v29fc16a3ff4f', source_commit: '64e9640705d2aac19ab113d79c0794cb1e8d45a4' });
  want(stale.rows.length >= 3, 'the previous deployment\'s pair is caught: commit, version and build all disagree');
  const good = compare({ version: '1.0.10', build: 'vcab6e7afd7e2', commit: sha },
                       { version: '1.0.10', build: 'vcab6e7afd7e2', source_commit: sha });
  want(good.rows.length === 0, 'an agreeing pair produces no finding, so a settled deploy passes');
  const nobuild = compare({ version: '1.0.10', commit: sha }, { version: '1.0.10', build: 'vcab6e7afd7e2', source_commit: sha });
  want(nobuild.rows.some((r) => r.startsWith('build:')), 'a build.json with no build id is still a disagreement');
  if (fails.length) { console.log(`self-test FAILED: ${fails.length} case(s)`); return 1; }
  console.log('self-test passed');
  return 0;
}

if (args.selftest) process.exit(selftest());
const sites = [];
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i] === '--verify' && process.argv[i + 1]) sites.push(process.argv[++i]);
}
if (sites.length) {
  const settle = Number(args['settle-seconds'] || 90);
  let bad = 0;
  for (const site of sites) { try { verify(site, settle); } catch (e) { bad += 1; } }
  process.exit(bad ? 1 : 0);
}
if (args.tree) { writeTree(args.tree); process.exit(0); }
console.error('usage: build-doc.mjs --tree <dir> | --verify <site> | --selftest');
process.exit(2);
