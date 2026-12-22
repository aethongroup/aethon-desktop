#!/usr/bin/env node
// A declaration that was true when it was written and silently stopped being true.
//
// usage: node tools/ci/lint-logcat-declarations.mjs [--root DIR] [--self-test]
//
// `.github/actions/android-emu` fails a gate whose /tmp/gate-logcat.txt is empty, unless the call site declares
// `logcat-declared: none` - the product saying its gate does not read that file. Seventy call sites carry that line. The day
// one of those products starts reading the capture, the line stays, the step passes, and nothing says so.
//
// So this check reads both halves and compares them: every workflow that declares `none`, and every file in the repository
// that names the capture path. A workflow that declares `none` while a file its own tree carries names the path is a
// declaration that is already false, and it is refused by name - the workflow, the file, and the line in the workflow that
// declares it.
//
// It is deliberately a reference check, not an execution trace: it cannot know what a shell script does at run time, but it
// can know that the workflow runs a file that names the path - or names the path itself - which is the fact that makes the
// declaration stale. A looser rule ("the workflow mentions the directory the file lives in") was tried first and refused
// forty-three honest declarations, because almost every workflow mentions tools/android or .github/workflows for something
// else. A check that fires on a directory name is a check that gets switched off.
import { readFileSync, readdirSync, statSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, dirname, sep } from 'node:path';

const CAPTURE = '/tmp/gate-logcat.txt';
const SKIP_DIRS = new Set(['.git', 'node_modules', 'downloads']);
// Files that legitimately name the capture path and are not a product's gate.
const SELF = new Set([
  'tools/ci/gate-logcat-verdict.sh',
  'tools/ci/lint-logcat-declarations.mjs',
  '.github/actions/android-emu/action.yml',
]);

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const p = join(dir, name);
    let st;
    try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) walk(p, out);
    else if (st.size < 2_000_000) out.push(p);
  }
  return out;
}

// A COMMENT IS NOT A DECLARATION AND NOT A REFERENCE. The first version of this file matched the raw text, so the step in
// hygiene-checks.yml that RUNS this check - whose comment explains the rule and names both the key and the capture path -
// was read as a workflow that declares `none` while naming the capture, and refused itself. The check fired on its own
// description of itself, which is the same class of defect as matching a directory name: the pattern was wider than the
// fact. Comments are stripped before anything is matched, so only a real key and a real reference count.
function stripComments(text) {
  return text
    .split('\n')
    .filter((l) => !/^\s*#/.test(l))
    .map((l) => l.replace(/\s+#.*$/, ''))
    .join('\n');
}

function references(root, file) {
  let text;
  try { text = stripComments(readFileSync(file, 'utf8')); } catch { return false; }
  if (!text.includes(CAPTURE)) return false;
  // A binary file that happens to contain the bytes is not a reference a reader can act on.
  return !text.includes('\u0000');
}

export function check(root) {
  const files = walk(root);
  const referencing = files
    .map((f) => relative(root, f).split(sep).join('/'))
    .filter((rel) => !SELF.has(rel) && references(root, join(root, rel)));

  const workflows = files
    .map((f) => relative(root, f).split(sep).join('/'))
    .filter((rel) => rel.startsWith('.github/workflows/') && /\.ya?ml$/.test(rel));

  const violations = [];
  const declarations = [];
  for (const wf of workflows) {
    const raw = readFileSync(join(root, wf), 'utf8');
    const text = stripComments(raw);
    const lines = raw.split('\n');
    const declLines = [];
    lines.forEach((l, i) => {
      if (/^\s*#/.test(l)) return;                       // a comment is not a declaration
      const code = l.replace(/\s+#.*$/, '');
      if (/logcat-declared:\s*none/.test(code)) declLines.push(i + 1);
    });
    if (!declLines.length) continue;
    declarations.push({ workflow: wf, lines: declLines });
    // The workflow names the capture itself, or runs a file that does. Nothing looser: a directory name is not a reference.
    if (text.includes(CAPTURE)) {
      violations.push({ workflow: wf, line: declLines[0], reference: wf, why: 'names the capture itself' });
    }
    for (const ref of referencing) {
      if (text.includes(ref)) {
        const isWorkflow = ref.startsWith('.github/workflows/');
        violations.push({ workflow: wf, line: declLines[0], reference: ref,
          why: isWorkflow ? 'is a workflow that names the capture' : 'runs this file, which names the capture' });
      }
    }
  }
  return { declarations, referencing, violations };
}

function selfTest() {
  let n = 0, fail = 0;
  const case_ = (name, cond, detail = '') => {
    n += 1;
    console.log((cond ? 'ok   ' : 'FAIL ') + name + (cond || !detail ? '' : `  [${detail}]`));
    if (!cond) fail += 1;
  };
  const root = mkdtempSync(join(tmpdir(), 'logcat-decl-'));
  try {
    mkdirSync(join(root, '.github/workflows'), { recursive: true });
    mkdirSync(join(root, 'tools/ci'), { recursive: true });
    mkdirSync(join(root, 'prod-a/gate'), { recursive: true });
    mkdirSync(join(root, 'prod-b/gate'), { recursive: true });
    // A product whose gate reads the capture, and a workflow that declares it does not.
    writeFileSync(join(root, 'prod-a/gate/gate.sh'), `grep -c kill ${CAPTURE}\n`);
    writeFileSync(join(root, '.github/workflows/a.yml'),
      'jobs:\n  g:\n    steps:\n      - uses: ./.github/actions/android-emu\n        with:\n          logcat-declared: none\n          script: bash prod-a/gate/gate.sh\n');
    // A product that does not, declaring the same.
    writeFileSync(join(root, 'prod-b/gate/gate.sh'), 'echo nothing here\n');
    writeFileSync(join(root, '.github/workflows/b.yml'),
      'jobs:\n  g:\n    steps:\n      - uses: ./.github/actions/android-emu\n        with:\n          logcat-declared: none\n          script: bash prod-b/gate/gate.sh\n');
    // A product that reads it and declares nothing: strict, which is the correct state and not a violation.
    writeFileSync(join(root, '.github/workflows/c.yml'),
      'jobs:\n  g:\n    steps:\n      - uses: ./.github/actions/android-emu\n        with:\n          script: bash prod-a/gate/gate.sh\n');
    const r = check(root);
    case_('a declaration contradicted by a file in its own tree is refused',
      r.violations.length === 1 && r.violations[0].workflow === '.github/workflows/a.yml' && r.violations[0].reference === 'prod-a/gate/gate.sh',
      JSON.stringify(r.violations));
    case_('a declaration with nothing behind it passes',
      !r.violations.some((v) => v.workflow === '.github/workflows/b.yml'));
    case_('a workflow that declares nothing is strict and is not a violation',
      !r.violations.some((v) => v.workflow === '.github/workflows/c.yml'));
    case_('the check names the line the declaration is on', r.violations[0] && r.violations[0].line === 6, String(r.violations[0]?.line));
    // A workflow that names the capture in its own text, and still declares it does not read one.
    writeFileSync(join(root, '.github/workflows/d.yml'),
      `jobs:\n  g:\n    steps:\n      - uses: ./.github/actions/android-emu\n        with:\n          logcat-declared: none\n          script: grep kill ${CAPTURE}\n`);
    const r2 = check(root);
    case_('a workflow that names the capture itself is refused',
      r2.violations.some((v) => v.workflow === '.github/workflows/d.yml' && v.why === 'names the capture itself'),
      JSON.stringify(r2.violations.map((v) => v.workflow + ':' + v.why)));
    // THE FALSE POSITIVE THAT LANDED AND WAS CAUGHT IN MINUTES: the workflow that runs this check explains the rule in a
    // comment, naming the key and the capture path. A comment is not a declaration and not a reference.
    writeFileSync(join(root, '.github/workflows/f.yml'),
      `jobs:\n  g:\n    steps:\n      # this check refuses a workflow that declares \`logcat-declared: none\` while naming ${CAPTURE}\n      - run: node tools/ci/lint-logcat-declarations.mjs\n`);
    const r4 = check(root);
    case_('a comment that explains the rule is not a declaration and not a reference',
      !r4.violations.some((v) => v.workflow === '.github/workflows/f.yml'),
      JSON.stringify(r4.violations.filter((v) => v.workflow === '.github/workflows/f.yml')));
    // A directory name is not a reference: a workflow that mentions tools/android for something else must not be refused.
    writeFileSync(join(root, '.github/workflows/e.yml'),
      'jobs:\n  g:\n    steps:\n      - run: cat tools/android/publish-destinations.txt\n      - uses: ./.github/actions/android-emu\n        with:\n          logcat-declared: none\n          script: bash prod-b/gate/gate.sh\n');
    const r3 = check(root);
    case_('a workflow that only mentions the directory is not refused',
      !r3.violations.some((v) => v.workflow === '.github/workflows/e.yml'),
      JSON.stringify(r3.violations.filter((v) => v.workflow === '.github/workflows/e.yml')));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
  console.log(fail ? `SELF-TEST FAILED: ${fail} of ${n}` : `SELF-TEST PASS: ${n} cases`);
  return fail ? 1 : 0;
}

const args = process.argv.slice(2);
if (args.includes('--self-test')) process.exit(selfTest());
const rootIx = args.indexOf('--root');
const root = rootIx !== -1 ? args[rootIx + 1] : process.cwd();
const { declarations, referencing, violations } = check(root);
console.log(`${declarations.length} workflow(s) declare logcat-declared: none; ${referencing.length} file(s) name the capture path outside the action and the checker`);
if (violations.length) {
  for (const v of violations) {
    console.error(`FAIL: ${v.workflow}:${v.line} declares logcat-declared: none, but ${v.reference} ${v.why} and names ${CAPTURE}. Either the declaration or the gate is wrong - a product whose gate reads the capture must not declare that it does not.`);
  }
  process.exit(1);
}
console.log('PASS: no workflow declares it does not read the capture while a file in its own tree names the capture');
