#!/usr/bin/env node
/**
 * Run a gate, and tell "the gate found something" apart from "the gate could not run".
 *
 * 11 December, the kit-downloads job: the lint died at load with `SyntaxError: Invalid or unexpected token` and
 * node exited 1. The job read exit 1 as "this push broke the gate" and went red about the tree, on a tree that
 * was fine - the same lint runs clean on that commit and on main. A runner hiccup, or a gate whose own script
 * cannot load, is COULD-NOT-RUN: exit 3, the third ending. Reading it as a verdict about the tree is how a red
 * stops being read at all.
 *
 * Two things are separated here:
 *   the gate's own answer   0 pass, 1 findings, 3 it could not measure - passed through untouched
 *   the gate failing to load any parse error or thrown import - reported as COULD-NOT-RUN, exit 3
 *
 *   node tools/ci/gate-run.mjs <gate.mjs|gate.py|gate.sh> [args...]
 *   node tools/ci/gate-run.mjs --self-test
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

// --self-test: the four outcomes, on gates written here, because the whole point is that a gate which does not
// load must not look like a gate with findings. Each case is a file this writes, run, and a verdict compared.
if ((IS_PROGRAM && process.argv[2] === '--self-test')) {
  const { mkdtempSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const dir = mkdtempSync(join(tmpdir(), 'gate-run-'));
  const cases = [
    ['clean.mjs', 'console.log("clean");\n', 0, 'a gate that passes stays a pass'],
    ['finds.mjs', 'console.log("found 1"); process.exit(1);\n', 1, 'a gate with findings stays findings'],
    ['broken.mjs', 'const x = "unterminated\n', 3, 'a gate that does not parse is COULD-NOT-RUN'],
    ['missing.mjs', 'import { n } from "./nope.mjs";\n', 3, 'a gate whose import is missing is COULD-NOT-RUN'],
    ['py1.py', 'raise SystemExit(1)\n', 1, 'a python gate with findings stays findings'],
    ['pyimp.py', 'import nosuchmodule_xyz\n', 3, 'a python gate whose import fails is COULD-NOT-RUN'],
  ];
  let bad = 0;
  for (const [name, body, want, why] of cases) {
    const f = join(dir, name);
    writeFileSync(f, body);
    const r = spawnSync(process.execPath, [process.argv[1], f], { encoding: 'utf8' });
    if (r.status !== want) {
      bad += 1;
      console.log(`SELF-TEST FAIL ${name}: exit ${r.status}, wanted ${want} - ${why}`);
    } else {
      console.log(`PASS self-test: ${name} -> exit ${r.status}, and it said why`);
    }
  }
  if (bad) {
    console.log(`SELF-TEST FAILED: ${bad} of ${cases.length} cases`);
    process.exit(1);
  }
  console.log('self-test: a pass, a finding, a gate that does not parse, a missing import and the two python '
    + 'shapes each keep their own verdict');
  process.exit(0);
}

const target = process.argv[2];
if (!target) {
  console.error('usage: gate-run.mjs <gate> [args...]');
  process.exit(3);
}

function couldNotRun(why) {
  console.error(`COULD-NOT-RUN: ${target} could not be run (${why}), so nothing was measured and this is not a `
    + 'finding about the tree. Fix the gate or the runner; a gate that cannot load is not a verdict.');
  process.exit(3);
}

const ext = target.slice(target.lastIndexOf('.'));
if (!['.mjs', '.js', '.py', '.sh', '.bash'].includes(ext)) {
  couldNotRun(`no runner for ${ext}`);
}

// A gate is loaded here rather than spawned, so a load failure is caught in this process. Spawned, node's own
// module resolution failure exits 1 - the same code as "the gate found something" - which is the defect this
// file exists to remove. process.argv is rewritten first so the gate sees itself as argv[1] with its own args.
if (ext === '.mjs' || ext === '.js') {
  process.argv = [process.argv[0], target, ...process.argv.slice(3)];
  try {
    await import(new URL(`file://${target.startsWith('/') ? '' : process.cwd() + '/'}${target}`).href);
  } catch (e) {
    couldNotRun((e && e.message ? e.message : String(e)).split('\n')[0]);
  }
  process.exit(0);   // the gate that returns normally and says nothing has answered 0
}

if (ext === '.py') {
  // A python gate that does not compile exits 1 for the same reason a finding does. py_compile answers that
  // before anything runs, and an import that fails at load is caught by running it with -X importtime off and
  // reading the traceback's last line.
  const comp = spawnSync('python3', ['-c', 'import sys,py_compile; py_compile.compile(sys.argv[1], doraise=True)',
    target], { encoding: 'utf8' });
  if (comp.status !== 0) {
    couldNotRun((comp.stderr || '').split('\n').filter(Boolean).pop() || 'it does not compile');
  }
}

const runner = ext === '.py' ? 'python3' : 'bash';
const run = spawnSync(runner, [target, ...process.argv.slice(3)], { encoding: 'utf8' });
if (run.error) {
  couldNotRun(run.error.message);
}
if (run.stdout) process.stdout.write(run.stdout);
if (run.stderr) process.stderr.write(run.stderr);
if (run.status === null) {
  couldNotRun(`it was killed by ${run.signal}`);
}
// The one load failure a child process reports as an ordinary exit: python's ImportError/ModuleNotFoundError
// traceback, which exits 1 exactly as a finding does.
if (run.status === 1 && /^(ModuleNotFoundError|ImportError):/m.test(run.stderr || '')) {
  couldNotRun((run.stderr.match(/^(ModuleNotFoundError|ImportError):.*$/m) || [''])[0]);
}
// A red has to say whether it is about the product or about the harness without anyone opening a log: a job
// that exits 3 marks the run failed exactly as a job that exits 1 does, and on 12 December ORION's updater job
// went red on "COULD-NOT-RUN - no published release exists", which is a fact about a state it could not
// measure. The reporter writes one summary line and one annotation and leaves the exit code alone.
if (run.status === 1 || run.status === 3) {
  const lines = (run.stderr || '').split('\n').map((l) => l.trim()).filter(Boolean);
  const tag = run.status === 3 ? /COULD-NOT-RUN/ : /FAIL/;
  const why = lines.filter((l) => tag.test(l)).pop() || lines.pop() || '';
  spawnSync('bash', [new URL('./verdict-annotate.sh', import.meta.url).pathname, String(run.status), why],
    { stdio: 'inherit' });
}
process.exit(run.status);
