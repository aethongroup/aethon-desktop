#!/usr/bin/env node
/* A build record must be written from the commit the leg built, and a leg must resolve that commit itself.
 *
 * WHY. desktop-release.yml builds from source_ref, which is not always the commit the dispatch came from. On
 * 2026-12-23 ferry-v0.1.20 was cut from the tagged commit 966c5d069 while the dispatch came from main, so the
 * Windows build.txt said "at commit f3909f3e" - main's tip - and the provenance check refused the release: a
 * tag naming one tree and a build record naming another. The tag was right and the record was wrong. cdaa9ec2a
 * fixed the writer (each leg exports BUILT_SHA from its own `git rev-parse HEAD`, and the records read it).
 * This is the check that stops the fix coming back, because a fix in a workflow has nothing to hold it: no test
 * imports it, and the only thing that notices it is gone is a release that refuses three runs later.
 *
 * WHAT IT SAYS, per leg that writes a build record:
 *   - the leg resolves its own HEAD (`SHA=$(git rev-parse HEAD)`);
 *   - it exports that value as BUILT_SHA;
 *   - no line that writes a record (build.txt, build-identity-*, desk-identity --commit) names $GITHUB_SHA.
 * A record line that falls back as ${BUILT_SHA:-$GITHUB_SHA} is not a failure while the leg exports BUILT_SHA -
 * the fallback cannot fire - but it is printed as a NOTE, because it is the one shape in which a record could
 * still name the dispatch commit if the export ever disappears.
 *
 *   node tools/desktop/proof/build-record-head.mjs [--workflow FILE] [--self-test]
 *
 * EXIT. 0 every leg that writes a record resolves its own HEAD and writes that; 1 a leg does not; 3 nothing was
 * measured (no workflow, no leg that writes a record) - a walk that found no leg is not a pass.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = process.env.ROOT || path.resolve(here, '../../..');
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const WORKFLOW = path.resolve(opt('workflow', path.join(root, '.github/workflows/desktop-release.yml')));

const RECORD = /(build\.txt|build-identity-|desk-identity\.mjs|--commit\b)/;

function legs(text) {
  const lines = text.split('\n');
  const jobsAt = lines.findIndex((l) => /^jobs:\s*$/.test(l));
  if (jobsAt < 0) return null;
  const out = [];
  let cur = null;
  for (let i = jobsAt + 1; i < lines.length; i++) {
    const l = lines[i];
    const m = /^ {2}([A-Za-z][A-Za-z0-9_-]*):\s*$/.exec(l);
    if (m) { if (cur) out.push(cur); cur = { name: m[1], lines: [] }; continue; }
    if (cur) cur.lines.push(l);
  }
  if (cur) out.push(cur);
  return out;
}

export function check(text) {
  const all = legs(text);
  if (!all) return { couldNotRun: 'no jobs: block, so no leg was read', findings: [], notes: [], checked: 0 };
  const findings = [];
  const notes = [];
  let checked = 0;
  for (const job of all) {
    const body = job.lines.join('\n');
    const writesRecord = job.lines.some((l) => RECORD.test(l));
    if (!writesRecord) continue;
    checked++;
    const resolves = /SHA=\$\(git rev-parse HEAD\)/.test(body);
    const exports = /BUILT_SHA=\$SHA/.test(body);
    if (!resolves) findings.push({ job: job.name, why: 'this leg writes a build record and never resolves its own HEAD (`SHA=$(git rev-parse HEAD)` is absent), so the record can only name whatever commit the run came from' });
    if (!exports) findings.push({ job: job.name, why: 'this leg writes a build record and never exports BUILT_SHA, so the record cannot name the tree it built' });
    for (let i = 0; i < job.lines.length; i++) {
      const l = job.lines[i];
      if (!l.includes('$GITHUB_SHA')) continue;
      // A record line, or the start of a printf whose redirection lands on the next line or two.
      const window = job.lines.slice(i, i + 3).join(' ');
      if (!RECORD.test(l) && !RECORD.test(window)) continue;
      if (/BUILT_SHA/.test(l)) {
        notes.push({ job: job.name, line: l.trim().slice(0, 140), why: 'falls back to $GITHUB_SHA if BUILT_SHA is ever empty' });
        continue;
      }
      findings.push({ job: job.name, why: 'this line writes a build record from $GITHUB_SHA, which is the commit the workflow file came from and not the tree this leg built: ' + l.trim().slice(0, 140) });
    }
  }
  return { findings, notes, checked };
}

if (args.includes('--self-test')) {
  const { spawnSync } = await import('node:child_process');
  const os = await import('node:os');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'record-head-'));
  const wf = (name, body) => {
    const d = path.join(tmp, name);
    fs.mkdirSync(path.join(d, '.github/workflows'), { recursive: true });
    fs.writeFileSync(path.join(d, '.github/workflows/desktop-release.yml'), body);
    return d;
  };
  const runOn = (dir) => {
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--workflow', path.join(dir, '.github/workflows/desktop-release.yml')], { encoding: 'utf8' });
    return { status: r.status, out: (r.stdout || '') + (r.stderr || '') };
  };
  const HEAD = 'jobs:\n';
  const leg = (name, lines) => '  ' + name + ':\n    steps:\n' + lines.map((l) => '      ' + l + '\n').join('');
  let bad = 0;
  const want = (cond, name, detail) => { if (!cond) { console.log('FAIL ' + name + (detail ? ' :: ' + detail : '')); bad++; } else console.log('ok   ' + name); };

  const good = wf('good', HEAD + leg('windows', [
    'run: |',
    '  SHA=$(git rev-parse HEAD)',
    '  echo "BUILT_SHA=$SHA" >> "$GITHUB_ENV"',
    '  printf \'# built at %s\\n\' "${BUILT_SHA:-$GITHUB_SHA}" > "P-1.0-windows.build.txt"']));
  let r = runOn(good);
  want(r.status === 0 && /PASS: 1 leg/.test(r.out) && /NOTE windows/.test(r.out), 'a leg that resolves its own HEAD and writes it passes, and its fallback is printed as a note', 'status ' + r.status + ' ' + JSON.stringify(r.out.slice(0, 200)));

  const bare = wf('bare', HEAD + leg('windows', [
    'run: |',
    '  SHA=$(git rev-parse HEAD)',
    '  echo "BUILT_SHA=$SHA" >> "$GITHUB_ENV"',
    '  printf \'# built at %s\\n\' "$GITHUB_SHA" > "P-1.0-windows.build.txt"']));
  r = runOn(bare);
  want(r.status === 1 && /FAIL\s+windows/.test(r.out) && /GITHUB_SHA/.test(r.out), 'a record written from $GITHUB_SHA is refused by name', 'status ' + r.status);

  const noexport = wf('noexport', HEAD + leg('linux', [
    'run: |',
    '  printf \'# built at %s\\n\' "$GITHUB_SHA" > "P-1.0.build-identity-linux.json"']));
  r = runOn(noexport);
  want(r.status === 1 && /never resolves its own HEAD/.test(r.out), 'a leg that writes a record without resolving its own HEAD is refused', 'status ' + r.status);

  const none = wf('none', HEAD + leg('finalize', ['run: |', '  echo hi']));
  r = runOn(none);
  want(r.status === 3 && /COULD-NOT-RUN/.test(r.out), 'a workflow with no leg that writes a record is could-not-run, not a pass', 'status ' + r.status);

  fs.rmSync(tmp, { recursive: true, force: true });
  process.exit(bad ? 1 : 0);
}

let text;
try { text = fs.readFileSync(WORKFLOW, 'utf8'); }
catch (e) { console.log('COULD-NOT-RUN: ' + WORKFLOW + ' cannot be read (' + e.message + '), so no leg was checked'); process.exit(3); }

const { findings, notes, checked, couldNotRun } = check(text);
if (couldNotRun) { console.log('COULD-NOT-RUN: ' + couldNotRun); process.exit(3); }
if (!checked) { console.log('COULD-NOT-RUN: no leg in ' + WORKFLOW + ' writes a build record, so nothing was checked'); process.exit(3); }
for (const n of notes) console.log('NOTE ' + n.job + ': ' + n.why + '  [' + n.line + ']');
for (const f of findings) console.log('FAIL ' + f.job + ': ' + f.why);
if (findings.length) { console.log('FAIL: ' + findings.length + ' finding(s) in ' + checked + ' leg(s) that write a build record'); process.exit(1); }
console.log('PASS: ' + checked + ' leg(s) write build records, each from a HEAD it resolved itself');
process.exit(0);
