#!/usr/bin/env node
/* A DISPATCH DEFAULT THAT NAMES A VERSION IS A PROOF WITH AN EXPIRY DATE ON IT.
 *
 * Why this exists: on 2026-12-28 the alhayat-room desktop update proof went red with "FAIL: no offer of 1.5.329"
 * while the app was correctly offering 1.5.330. That workflow's own text was clean - its expect_version is a
 * required input with no default, and the version came in through the dispatch - which is why this rule is about
 * the DEFAULT and the workflow's shape together, not about grepping for version strings.
 *
 * The class it refuses: a workflow_dispatch input whose default is a three-part version, on a workflow that reads a
 * feed or an update path. Those are the proofs that rot: the feed moves and the default does not, and every run
 * between then and someone noticing is a run that measured the wrong number and said so in green.
 *
 * What it does NOT touch, deliberately: a per-release gate whose literal IS the subject (cortex-apk-511 asserting
 * versionName=5.11.0), a build's "version this app carries" input that a person sets per release with a check that
 * refuses empty, and a default that is a tag or a description rather than a bare version. A sweep over those would
 * rewrite hundreds of lines to fix one.
 *
 * THE SAME ROT ONE STEP AWAY, written down so the next person finds the note instead of rediscovering it: eight
 * dispatch inputs default to a TAG that carries a version - alhayat-room-android-v1.5.25 and v1.5.26,
 * prism-android-v1.0.95, and five more across the alhayat-room, prism and sentrix lanes. A tag default expires
 * exactly like a version default; it is out of scope here only because this rule was scoped to three-part versions.
 * If you are here because a tag default bit you, widen the VERSION pattern to also match -v<semver> and fix the
 * eight, rather than adding an exception.
 *
 * NAMED EXCEPTIONS, because a rule with no exception mechanism gets disabled the first time it is right and
 * inconvenient. An exception lives in tools/ci/version-literal-exceptions.json with the reason written beside it, so
 * it is a decision in the file rather than a hole in the rule. Two things keep exceptions honest: an exception whose
 * finding no longer exists FAILS the check (the exception has rotted and must be deleted), and an exception with no
 * reason fails too.
 *
 * WHAT TO WRITE INSTEAD, which the refusal says in words because a lint that only says no gets turned off: make the
 * input required with no default, or read the version from the feed the proof tests against at the moment it runs.
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const VERSION = /^\s*['"]?(\d+\.\d+\.\d+)['"]?\s*$/;
const FEED_SHAPED = /datum-dl|workers\.dev|releases\/download|\/latest\/|feed|offering|check for updates|update path/i;
const PROOF_NAMED = /(proof|probe|watch|audit|gate|verify)/i;
const EXCEPTIONS = join(HERE, 'version-literal-exceptions.json');

export function findExpiringDefaults(files) {
  const findings = [];
  for (const [path, text] of files) {
    const feedShaped = FEED_SHAPED.test(text) || PROOF_NAMED.test(path);
    if (!feedShaped) continue;
    const lines = text.split('\n');
    let inInputs = false;
    let inputName = null;
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (/^\s{2,6}inputs:\s*$/.test(l)) { inInputs = true; continue; }
      if (inInputs && /^\s{0,4}[A-Za-z_][\w-]*:\s*$/.test(l) && !/^\s{6,}/.test(l)) { inInputs = false; inputName = null; }
      if (!inInputs) continue;
      const id = /^\s{4,8}([a-z0-9_-]+):\s*$/.exec(l);
      if (id) { inputName = id[1]; continue; }
      const def = /^\s{6,10}default:\s*(.+)$/.exec(l);
      if (def && VERSION.test(def[1])) findings.push({ path, line: i + 1, input: inputName || '(unnamed)', version: VERSION.exec(def[1])[1] });
    }
  }
  return findings;
}

export function applyExceptions(findings, exceptions) {
  const out = [];
  const used = new Set();
  for (const f of findings) {
    const name = basename(f.path);
    const ex = exceptions.find((e) => (e.path === f.path || basename(e.path) === name) && e.input === f.input);
    if (ex) { used.add(ex); out.push({ ...f, excused: true, reason: ex.reason }); }
    else out.push({ ...f, excused: false });
  }
  const problems = [];
  for (const e of exceptions) {
    if (!e.reason || !String(e.reason).trim()) problems.push(`exception for ${e.path} ${e.input} has no reason - an exception without a reason is a hole in the rule`);
    if (!used.has(e)) problems.push(`exception for ${e.path} ${e.input} no longer matches a finding - the exception has rotted, delete it`);
  }
  return { findings: out, problems };
}

function load() {
  const dir = join(HERE, '..', '..', '.github', 'workflows');
  return readdirSync(dir).filter((f) => f.endsWith('.yml')).map((f) => [join('.github/workflows', f), readFileSync(join(dir, f), 'utf8')]);
}
function loadExceptions() { return existsSync(EXCEPTIONS) ? JSON.parse(readFileSync(EXCEPTIONS, 'utf8')) : []; }

function selftest() {
  let pass = 0, fail = 0;
  const check = (ok, what) => { if (ok) { pass++; console.log('PASS ' + what); } else { fail++; console.log('FAIL ' + what); } };
  const bad = [['x-proof.yml', "on:\n  workflow_dispatch:\n    inputs:\n      expect_version:\n        description: v\n        default: '1.5.329'\n        required: false\n      mode:\n        default: 'offer'\nrun: curl https://datum-dl.pages.dev/latest/x\n"]];
  const good = [['x-proof.yml', 'on:\n  workflow_dispatch:\n    inputs:\n      expect_version:\n        description: v\n        required: true\nrun: curl https://datum-dl.pages.dev/latest/x\n']];
  const perRelease = [['cortex-apk-511.yml', "on:\n  workflow_dispatch:\n    inputs:\n      version:\n        default: '5.11.0'\nrun: grep -q versionName=5.11.0\n"]];
  const plain = [['plain.yml', "on:\n  workflow_dispatch:\n    inputs:\n      v:\n        default: '1.2.3'\nrun: echo hi\n"]];
  const f = findExpiringDefaults(bad);
  check(f.length === 1, 'a proof-shaped workflow with a version default is refused');
  check(f[0] && f[0].input === 'expect_version', 'and the refusal names the input');
  check(findExpiringDefaults(good).length === 0, 'required with no default is not a finding');
  check(findExpiringDefaults(perRelease).length === 0, 'a per-release gate whose literal is its own subject is not a finding');
  check(findExpiringDefaults(plain).length === 0, 'a workflow that reads no feed is not in this class');
  const excused = applyExceptions(f, [{ path: '.github/workflows/x-proof.yml', input: 'expect_version', reason: 'the guard refuses empty and the pin is the subject of the run' }]);
  check(excused.findings[0].excused === true && excused.problems.length === 0, 'a named exception excuses the finding');
  const stale = applyExceptions(f, [{ path: '.github/workflows/gone.yml', input: 'version', reason: 'x' }]);
  check(stale.problems.length === 1 && /rotted/.test(stale.problems[0]), 'an exception that matches nothing fails, so exceptions cannot rot');
  const mute = applyExceptions(f, [{ path: '.github/workflows/x-proof.yml', input: 'expect_version', reason: '  ' }]);
  check(mute.problems.some((p) => /no reason/.test(p)), 'an exception with no reason fails');
  console.log(`version-literal defaults self-test: ${pass} passed, ${fail} failed`);
  return fail ? 1 : 0;
}

// Imported (by a test, or by another checker) this module must not run the tree check. Run as a program it must.
// A FLAG THIS RULE DOES NOT KNOW IS REFUSED, NOT IGNORED. The same lesson as check-workflow-hygiene.py on 2026-12-28:
// a lane ran that tool with a flag it had never accepted and got a confident answer about a tree nobody named. This
// rule takes --self-test and nothing else, and it says so by name rather than scanning the repository anyway.
const KNOWN_FLAGS = ['--self-test'];
const unknownFlags = process.argv.slice(2).filter((a) => a.startsWith('-') && !KNOWN_FLAGS.includes(a));
if (unknownFlags.length) {
  console.error(`REFUSED: unknown flag(s) ${unknownFlags.join(', ')}. This rule knows ${KNOWN_FLAGS.join(', ')} only; a flag it ignored would answer a question about a tree nobody named.`);
  process.exit(2);
}
const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain && process.argv.includes('--self-test')) process.exit(selftest());
if (!isMain) { /* exported for tests only */ } else {
const { findings, problems } = applyExceptions(findExpiringDefaults(load()), loadExceptions());
let live = 0, excused = 0;
for (const f of findings) {
  if (f.excused) { excused++; console.log(`EXCUSED ${f.path}:${f.line} input "${f.input}" defaults to ${f.version} - ${f.reason}`); continue; }
  live++;
  console.log(`${f.path}:${f.line}: input "${f.input}" defaults to ${f.version}, and this workflow reads a feed - the feed moves and the default does not. Make the input required with no default, or read the version from the feed this proof tests against at the moment it runs.`);
}
for (const p of problems) console.log('EXCEPTION: ' + p);
console.log(live || problems.length
  ? `FAIL: ${live} dispatch input(s) default to a version on a workflow that reads a feed, so each is a proof that expires silently.` + (problems.length ? ` ${problems.length} exception problem(s) above.` : '')
  : `ok: no dispatch input defaults to a version on a workflow that reads a feed` + (excused ? ` (${excused} named exception, each with its reason)` : ''));
process.exit(live || problems.length ? 1 : 0);
}
