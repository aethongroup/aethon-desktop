#!/usr/bin/env node
/* What a child process actually said, when it failed.
 *
 * Why this exists: a gate that shells out and reports `e.stdout` alone loses the reason whenever the child
 * writes to stderr, or never starts. Measured 2026-12-14, cortex/site-src/tests/open-mark-embedded.mjs spent
 * a whole deploy run printing
 *
 *     tools/make-open-mark.py --check failed:
 *
 * with nothing after the colon, because the child's message was on stderr and the interpreter's complaint
 * never reached the log. The check was failing and it was also broken, and nobody could tell which.
 *
 * So: one line that carries stdout, stderr and the exit status, and says so plainly when all three are
 * empty. Every gate that runs a child process should answer with this rather than with whichever stream the
 * author happened to reach for.
 *
 * Usage:
 *   import { whyFailed } from '../../../tools/ci/child-failure.mjs';
 *   try { execFileSync('node', ['x.mjs'], { stdio: 'pipe' }); }
 *   catch (e) { fails.push('x.mjs failed: ' + whyFailed(e)); }
 *
 *   node tools/ci/child-failure.mjs --self-test
 *
 * The lint that keeps this from regressing is tools/ci/lint-child-failures.py, and it checks something
 * narrower than "report both streams", on purpose. Measured 2026-12-14: of 15 catches that read one stream,
 * 11 already reported the child's message (`e.stderr || e.message`); a lint demanding both would have flagged
 * those eleven and taught the tree to ignore it. So the rule is: name the exit status, and say something when
 * the child printed nothing. Both are decidable from the source, and both are what actually went silent here.
 */
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const first = (s, n = 3) => String(s || '').trim().split('\n').filter(Boolean).slice(0, n).join(' | ');

// A traceback puts its reason on the LAST line, so keeping only the first three loses the exception and keeps
// the frame headers. Measured 2026-12-14: a python child died in the deploy and the log said
// "Traceback (most recent call last): | File ... line 77 | raise SystemExit(main())" and nothing else.
const keep = (s, n = 3) => {
  const all = String(s || '').trim().split('\n').filter(Boolean);
  if (all.length <= n) return all.join(' | ');
  return all.slice(0, n - 1).join(' | ') + ' | ... last: ' + all[all.length - 1];
};

/**
 * whyFailed(error) -> a single line naming what the child said and how it ended.
 * @param {any} e the error a child-process call threw
 * @param {number} lines how many lines of each stream to keep
 */
export function whyFailed(e, lines = 3) {
  if (e == null) return 'it failed with no error object at all, so nothing here can say why';
  const out = keep(e.stdout, lines);
  const err = keep(e.stderr, lines);
  const ended = e.status != null ? 'exit ' + e.status : (e.signal ? 'killed by ' + e.signal : 'exit unknown');
  const parts = [];
  if (err) parts.push('stderr: ' + err);
  if (out) parts.push('stdout: ' + out);
  if (!parts.length) {
    // The case that cost the hour: nothing on either stream. Say that, rather than printing a bare colon.
    parts.push('it printed nothing on stdout or stderr, so the reason is not in this log'
      + (e.message ? ' (the call itself said: ' + first(e.message, 1) + ')' : ''));
  }
  return ended + ' - ' + parts.join('; ');
}

const selfTest = () => {
  const cases = [
    ['stderr only', { status: 1, stdout: '', stderr: 'python3: not found\n' }, ['exit 1', 'python3: not found']],
    ['stdout only', { status: 2, stdout: 'a name is missing\n', stderr: '' }, ['exit 2', 'a name is missing']],
    ['both', { status: 3, stdout: 'out line\n', stderr: 'err line\n' }, ['exit 3', 'err line', 'out line']],
    ['neither', { status: 127, stdout: '', stderr: '' }, ['exit 127', 'printed nothing on stdout or stderr']],
    ['no error object', null, ['no error object']],
    ['signalled', { signal: 'SIGKILL', stdout: '', stderr: '' }, ['killed by SIGKILL']],
    ['a traceback', { status: 1, stdout: '', stderr: 'Traceback (most recent call last):\n  File "a.py", line 77\n    raise SystemExit(main())\nModuleNotFoundError: No module named \'PIL\'\n' },
      ['ModuleNotFoundError', 'line 77']],
  ];
  let fails = 0;
  for (const [name, err, wants] of cases) {
    const got = whyFailed(err);
    const missing = wants.filter((w) => !got.includes(w));
    if (missing.length) { console.log('FAIL: ' + name + ' -> ' + got + ' (missing ' + missing.join(', ') + ')'); fails++; }
    else console.log('PASS: ' + name + ' -> ' + got);
  }
  // And the shape that matters: a real child that exits non-zero with a message on stderr only.
  try {
    execFileSync(process.execPath, ['-e', 'console.error("the real reason"); process.exit(4)'], { stdio: 'pipe' });
  } catch (e) {
    const got = whyFailed(e);
    if (got.includes('the real reason') && got.includes('exit 4')) console.log('PASS: a real child -> ' + got);
    else { console.log('FAIL: a real child -> ' + got); fails++; }
  }
  if (fails) { console.log('child-failure self-test: FAILED (' + fails + ')'); process.exit(1); }
  console.log('child-failure self-test: every shape names what the child said');
};

if ((IS_PROGRAM && process.argv.includes('--self-test'))) selfTest();
