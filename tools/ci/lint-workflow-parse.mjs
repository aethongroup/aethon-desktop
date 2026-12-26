#!/usr/bin/env node
// A workflow file that does not parse must fail the push.
//
// Why this exists. On 2026-12-11 a job-level `env: FXW: ${{ runner.temp }}/fx` was pushed to
// .github/workflows/desktop-assemble-smoke.yml. GitHub does not allow the runner context in
// jobs.<id>.env, so the file stopped loading: every push created a run with zero jobs, no log, and
// the file path as its name. Nothing in this repo was red. It read as queue depth, and it took a
// human noticing that the run's name had changed to find it. A silent no-op that reads as backlog is
// the worst shape a failure can take, because no one is sent anywhere.
//
// What gates and what does not. actionlint reports four kinds here. Two of them mean the file is
// wrong and stop the push: `syntax-check` (it will not parse) and `expression` (it parses and GitHub
// will refuse it, which is the class above - "context runner is not allowed here"). The other two,
// `runner-label` and `events`, are actionlint's own tables being older than GitHub's: it does not
// know macos-15-intel, and it caps workflow_dispatch at 10 inputs where GitHub takes 25. Gating on
// check - so they are counted and printed, never gated.
//
// THE INPUT COUNT, CLOSED 2026-12-25, because it gets re-opened otherwise. GitHub raised the limit
// from 10 to 25 on 2025-12-04: "You can now use up to 25 inputs on workflows triggered via the
// workflow_dispatch trigger. The previous limit was 10 ... and removes the need for workarounds such
// as consolidating multiple inputs into a single JSON string"
// (github.blog changelog, 2025-12-04-actions-workflow-dispatch-workflows-now-support-25-inputs).
// This tree's largest dispatch form carries 21 inputs (almahdy-android), then 13
// (ident-desktop-release) and 11 (lucid-control-gate) - all legal, none of them a defect, and none of
// them to be grouped into a JSON blob. A form past 25 would be the finding, and the fix would be a
// second workflow rather than a blob.
//
// Findings that predate this check are in tools/ci/actionlint-baseline.json, one line each with why
// it is carried. The list may only shrink: an entry that no longer appears is printed so the next
// person deletes it, and a new finding of a gating kind fails.
//
// Usage: node tools/ci/lint-workflow-parse.mjs [--self-test]
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const GATING = new Set(['syntax-check', 'expression', 'workflow-call']);
const ADVISORY = new Set(['runner-label', 'events', 'shellcheck', 'pyflakes']);
const BASELINE = 'tools/ci/actionlint-baseline.json';
const VERSION = '1.7.7';
const SHA256 = '023070a287cd8cccd71515fedc843f1985bf96c436b7effaecce67290e7e0757';
const URL = `https://github.com/rhysd/actionlint/releases/download/v${VERSION}/actionlint_${VERSION}_linux_amd64.tar.gz`;
const AL = process.env.ACTIONLINT || 'actionlint';

/* Obtaining the binary is part of measuring, not a step before it. A network failure in an install
   step used to leave the next step unrun and the job red for a reason that is not the workflows', or
   worse, a `|| true` on the install and a green that measured nothing. Here the fetch is inside the
   check: if it cannot happen, this exits 3 and says COULD-NOT-RUN, which is a different sentence from
   "no parse errors". */
function obtainActionlint() {
  for (const c of [process.env.ACTIONLINT, 'actionlint'].filter(Boolean)) {
    const r = spawnSync(c, ['--version'], { encoding: 'utf8' });
    if (!r.error && r.status === 0) return { bin: c };
  }
  const dir = mkdtempSync(join(tmpdir(), 'actionlint-'));
  const tgz = join(dir, 'actionlint.tgz');
  const dl = spawnSync('curl', ['-sSL', '--max-time', '120', '-o', tgz, URL], { encoding: 'utf8' });
  if (dl.error || dl.status !== 0) return { error: `the download failed (curl ${dl.status === null ? 'could not run' : 'exited ' + dl.status})${(dl.stderr || '').trim() ? ': ' + (dl.stderr || '').trim().split('\n').pop() : ''}` };
  const sum = (spawnSync('sha256sum', [tgz], { encoding: 'utf8' }).stdout || '').split(/\s+/)[0];
  if (sum !== SHA256) return { error: `the archive hashes to ${sum || 'nothing'}, not the pinned ${SHA256}` };
  const ex = spawnSync('tar', ['-xzf', tgz, '-C', dir, 'actionlint'], { encoding: 'utf8' });
  if (ex.status !== 0) return { error: 'the archive downloaded and matched its hash but tar could not unpack it' };
  return { bin: join(dir, 'actionlint') };
}

function runActionlint(bin, targets, cwd) {
  const args = ['-format', '{{json .}}', ...targets];
  const r = spawnSync(bin, args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.error && r.error.code === 'ENOENT') {
    console.log(`COULD-NOT-RUN: ${bin} could not be executed, so no workflow file was read`);
    process.exit(3);
  }
  const out = (r.stdout || '').trim();
  if (!out) return { findings: [], stderr: r.stderr || '', status: r.status };
  try { return { findings: JSON.parse(out), stderr: r.stderr || '', status: r.status }; }
  catch { return { findings: null, stderr: r.stderr || out, status: r.status }; }
}

/* THE EXPRESSION LENGTH, WHICH NO OTHER CHECK HERE CAN SEE.
   GitHub refuses a workflow_dispatch whose expressions exceed 21,000 characters: "failed to parse workflow:
   Exceeded max expression length 21000". The file loads, actionlint passes, and the refusal only appears when
   somebody tries to start it - so from outside it reads as infrastructure rather than a workflow nobody can
   dispatch. LUCID's mac workflow crossed that line once and could not be dispatched at all.

   What is counted here is the characters inside every ${{ ... }} in the file, which is the closest thing this
   tree can measure without GitHub's own counter. It is a proxy and it is labelled one: a file within a few
   hundred characters of the limit is at the limit for practical purposes, and the fix is to move a long inline
   script out of the workflow rather than to shave an expression. */
const EXPRESSION_LIMIT = 21000;

function expressionReport(root) {
  const dir = join(root, '.github', 'workflows');
  if (!existsSync(dir)) return { files: [], error: 'there is no .github/workflows directory, so nothing was read' };
  const files = [];
  for (const name of readdirSync(dir)) {
    if (!/\.ya?ml$/.test(name)) continue;
    const text = readFileSync(join(dir, name), 'utf8');
    let total = 0, largest = 0, count = 0;
    for (const m of text.matchAll(/\$\{\{([\s\S]*?)\}\}/g)) {
      const n = m[1].length;
      total += n; count++; if (n > largest) largest = n;
    }
    files.push({ file: `.github/workflows/${name}`, total, largest, count });
  }
  files.sort((a, b) => b.total - a.total);
  return { files };
}

function selfTest(bin) {
  const dir = mkdtempSync(join(tmpdir(), 'al-selftest-'));
  try {
    mkdirSync(join(dir, '.github', 'workflows'), { recursive: true });
    const wf = join(dir, '.github', 'workflows', 'bad.yml');
    writeFileSync(wf, [
      'name: the case this check exists for',
      'on:',
      '  push:',
      'jobs:',
      '  a:',
      '    runs-on: ubuntu-latest',
      '    env:',
      '      FXW: ${{ runner.temp }}/fx',
      '    steps:',
      '      - run: echo hi',
      '',
    ].join('\n'));
    const bad = runActionlint(bin, [wf], dir);
    if (!bad.findings) { console.log('FAIL: actionlint answered something that is not JSON, so the self-test could not read its verdict'); process.exit(1); }
    const gating = bad.findings.filter((f) => GATING.has(f.kind));
    if (!gating.length) {
      console.log('FAIL: a workflow with the runner context in a job-level env was NOT reported as a gating finding - this check no longer covers the defect it was built for');
      process.exit(1);
    }
    const good = join(dir, '.github', 'workflows', 'good.yml');
    writeFileSync(good, [
      'name: the same workflow, written so it loads',
      'on:',
      '  push:',
      'jobs:',
      '  a:',
      '    runs-on: ubuntu-latest',
      '    steps:',
      '      - run: echo hi',
      '',
    ].join('\n'));
    const ok = runActionlint(bin, [good], dir);
    if (!ok.findings || ok.findings.filter((f) => GATING.has(f.kind)).length) {
      console.log('FAIL: a workflow that does parse was reported as gating - a check that refuses everything tells you nothing');
      process.exit(1);
    }
    /* The expression rule's two directions, in a fixture directory of its own so the real tree is not read.
       A self-test that asserts only the caught direction cannot tell a rule from a rule that fires on
       everything. */
    const cases = [
      { name: 'the runner context in a job-level env is caught', ok: gating.length > 0 },
      { name: 'a valid workflow is not gating', ok: Boolean(ok.findings) && ok.findings.filter((f) => GATING.has(f.kind)).length === 0 },
    ];
    const expDir = mkdtempSync(join(tmpdir(), 'al-expr-'));
    try {
      mkdirSync(join(expDir, '.github', 'workflows'), { recursive: true });
      const big = '${{ ' + 'x'.repeat(EXPRESSION_LIMIT + 1) + ' }}';
      writeFileSync(join(expDir, '.github', 'workflows', 'big.yml'), [
        'name: an expression past the dispatch limit',
        'on:',
        '  workflow_dispatch:',
        'jobs:',
        '  a:',
        '    runs-on: ubuntu-latest',
        '    steps:',
        `      - run: echo ${big}`,
        '',
      ].join('\n'));
      writeFileSync(join(expDir, '.github', 'workflows', 'small.yml'), [
        'name: an expression inside the limit',
        'on:',
        '  workflow_dispatch:',
        'jobs:',
        '  a:',
        '    runs-on: ubuntu-latest',
        '    steps:',
        '      - run: echo ${{ github.sha }}',
        '',
      ].join('\n'));
      const rep = expressionReport(expDir);
      const over = rep.files.filter((f) => f.total > EXPRESSION_LIMIT).map((f) => f.file);
      cases.push({ name: 'an expression past 21,000 characters is caught', ok: over.length === 1 && over[0].endsWith('big.yml') });
      cases.push({ name: 'a normal expression is not flagged', ok: !rep.files.some((f) => f.file.endsWith('small.yml') && f.total > EXPRESSION_LIMIT) });
    } finally { rmSync(expDir, { recursive: true, force: true }); }
    const expected = 4;
    const wrong = cases.filter((c) => !c.ok).map((c) => c.name);
    if (cases.length !== expected) wrong.push(`${cases.length} cases ran and ${expected} are named`);
    if (wrong.length) { console.log('FAIL: ' + wrong.join('; ')); return 1; }
    console.log(`self-test: all ${expected} cases called correctly (the runner-context case is caught: "${gating[0].message.slice(0, 60)}...")`);
    return 0;
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

const got = obtainActionlint();
if (got.error) { console.log(`COULD-NOT-RUN: actionlint could not be obtained, so no workflow file was read - ${got.error}`); process.exit(3); }

if ((IS_PROGRAM && process.argv.includes('--self-test'))) process.exit(selfTest(got.bin));

const root = process.cwd();
/* No target: actionlint finds the project's .github/workflows from the working directory. Passing the
   directory as an argument is an error ("is a directory"), and passing a glob would hide a new file. */
const { findings, stderr } = runActionlint(got.bin, [], root);
if (findings === null) { console.log('COULD-NOT-RUN: actionlint answered something that is not JSON:\n' + stderr); process.exit(3); }

/* Absent means nothing is excused, which is stricter - and still owes the sentence naming the file. */
let base = { entries: [] };
if (!existsSync(BASELINE)) {
  console.log(`note: no actionlint baseline at ${BASELINE}, so no finding is excused`);
} else {
  base = JSON.parse(readFileSync(BASELINE, 'utf8'));
}
const key = (f) => `${f.filepath || f.file_path}|${f.kind}|${f.message}`;
const allowed = new Set((base.entries || []).map((e) => `${e.file}|${e.kind}|${e.message}`));

const gating = findings.filter((f) => GATING.has(f.kind));
const advisory = findings.filter((f) => ADVISORY.has(f.kind));
const other = findings.filter((f) => !GATING.has(f.kind) && !ADVISORY.has(f.kind));

const fresh = gating.filter((f) => !allowed.has(key(f)));
const seen = new Set(gating.map(key));
const stale = [...allowed].filter((k) => !seen.has(k) && GATING.has(k.split('|')[1]));

for (const f of fresh) console.log(`FAIL: ${f.filepath}:${f.line} [${f.kind}] ${f.message}`);
for (const k of stale) console.log(`the baseline carries a finding that is gone, so delete its line: ${k}`);
if (advisory.length || other.length) {
  console.log(`actionlint also reported ${advisory.length} finding(s) in kinds that are its tables being older than GitHub's (${[...new Set(advisory.map((f) => f.kind))].join(', ')})${other.length ? ` and ${other.length} in ${[...new Set(other.map((f) => f.kind))].join(', ')}` : ''} - counted, not gated.`);
}
if (fresh.length) { console.log(`FAIL: ${fresh.length} workflow finding(s) of a gating kind, so a file GitHub will not load can land. Fix the file or add a line to ${BASELINE} with the reason.`); process.exit(1); }
if (stale.length) { console.log(`FAIL: ${stale.length} baseline line(s) can be deleted. The list may only shrink.`); process.exit(1); }
/* The expression length is measured on every run, printed whether or not it is over, so a file drifting
   towards the limit is visible before GitHub refuses it. It is not excusable by the baseline: a workflow that
   cannot be dispatched is not debt, it is a button that does not work. */
const expr = expressionReport(root);
if (expr.error) {
  console.log(`COULD-NOT-RUN: the expression length could not be measured - ${expr.error}. This is not a pass.`);
  process.exit(3);
}
const over = expr.files.filter((f) => f.total > EXPRESSION_LIMIT);
for (const f of over) {
  console.log(`FAIL: ${f.file} [expression-length] its expressions total ${f.total} characters across ${f.count} expression(s), and GitHub refuses a workflow_dispatch past ${EXPRESSION_LIMIT} ("failed to parse workflow: Exceeded max expression length ${EXPRESSION_LIMIT}"). The file loads and actionlint passes; the refusal only appears when somebody tries to start it. Move the long inline script out of the workflow.`);
}
const near = expr.files.filter((f) => f.total > EXPRESSION_LIMIT * 0.9 && f.total <= EXPRESSION_LIMIT);
for (const f of near) console.log(`note: ${f.file} is at ${f.total} of ${EXPRESSION_LIMIT} expression characters, so it is within a tenth of the dispatch limit`);
const widest = expr.files[0];
console.log(`expression length: ${expr.files.length} workflow file(s) measured, widest is ${widest ? `${widest.file} at ${widest.total} of ${EXPRESSION_LIMIT}` : 'none'}, ${over.length} over the limit`);
if (over.length) { console.log(`FAIL: ${over.length} workflow file(s) cannot be dispatched. This is not the baseline's business: a workflow nobody can start is a button that does not work.`); process.exit(1); }
console.log(`workflow parse: ${findings.length} finding(s), none of a gating kind that is not in the baseline (${gating.length} carried, ${base.entries ? base.entries.length : 0} baseline line(s))`);
