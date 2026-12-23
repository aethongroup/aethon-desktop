/* THE MISSING LOG IS A VERDICT, NOT A SHELL ERROR.
   Run: node tools/release/live-vars-check.test.mjs
   Measured 2026-12-23 on run 51337983842: the vars step read /tmp/wrangler.log with a bare grep after a deploy
   step that had been skipped, grep exited 2, `set -e` killed the step, and the job reported a failure on a check
   that had compared nothing. These cases plant the missing log and hold the script to the verdict it already
   had a branch for: could-not-run (3). The first case is the one that goes red if this ever returns 2 again. */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const script = new URL('./live-vars-check.sh', import.meta.url).pathname;
let failed = 0;
const ok = (name, cond, detail = '') => { if (cond) console.log('PASS  ' + name); else { failed++; console.log('FAIL  ' + name + (detail ? ': ' + detail : '')); } };

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'live-vars-'));
const run = (args) => spawnSync('bash', [script, ...args], { encoding: 'utf8' });

// 1. THE CASE THAT MATTERS: no log at all. Must be could-not-run, in its own words, never a shell error.
{
  const log = path.join(tmp, 'no-such-wrangler.log');
  const r = run(['alhayat-room', '--config', 'x.jsonc', '--log', log, '--run', 'true']);
  ok('an absent log exits 3 (could-not-run), not 2', r.status === 3, 'got ' + r.status + ' stderr=' + JSON.stringify(r.stderr.slice(0, 120)));
  ok('an absent log says the live vars were not read', /the live vars were not read/.test(r.stdout), JSON.stringify(r.stdout.slice(0, 160)));
  ok('an absent log writes nothing to stderr - it is a verdict, not a crash', r.stderr.trim() === '', JSON.stringify(r.stderr.slice(0, 160)));
}

// 2. An empty log is the same state as no log: the deploy wrote nothing.
{
  const log = path.join(tmp, 'empty.log');
  fs.writeFileSync(log, '');
  const r = run(['alhayat-room', '--config', 'x.jsonc', '--log', log, '--run', 'true']);
  ok('an empty log exits 3', r.status === 3, 'got ' + r.status);
}

// 3. A log with no version line still reaches the check, and the check's own code is what the step returns.
{
  const log = path.join(tmp, 'plain.log');
  fs.writeFileSync(log, 'Uploaded alhayat-room\n');
  const r = run(['alhayat-room', '--config', 'x.jsonc', '--log', log, '--run', 'bash', '-c', 'echo stub-ran; exit 0']);
  ok('a log with no version line runs the check and passes its 0 through', r.status === 0 && /stub-ran/.test(r.stdout), 'got ' + r.status);
}

// 4. The version id the deploy printed is handed to the check.
{
  const log = path.join(tmp, 'version.log');
  fs.writeFileSync(log, 'Current Version ID: 1234abcd-0000-1111-2222-333344445555\n');
  const r = run(['alhayat-room', '--config', 'x.jsonc', '--log', log, '--run', 'bash', '-c', 'echo "args=$*"', '_']);
  ok('the version id reaches the check as --version-id', /--version-id 1234abcd-0000-1111-2222-333344445555/.test(r.stdout), JSON.stringify(r.stdout.slice(0, 200)));
}

// 5. The check's own could-not-run is passed through with its sentence, and drift stays a failure.
{
  const log = path.join(tmp, 'v2.log');
  fs.writeFileSync(log, 'Current Version ID: 1234abcd\n');
  const r3 = run(['alhayat-room', '--config', 'x.jsonc', '--log', log, '--run', 'bash', '-c', 'exit 3']);
  ok('a check that could not read its sides exits 3 and says so', r3.status === 3 && /the live vars were not read/.test(r3.stdout), 'got ' + r3.status);
  const r1 = run(['alhayat-room', '--config', 'x.jsonc', '--log', log, '--run', 'bash', '-c', 'exit 1']);
  ok('drift stays a failure', r1.status === 1, 'got ' + r1.status);
}

fs.rmSync(tmp, { recursive: true, force: true });
console.log(failed ? '\n' + failed + ' case(s) failed' : '\nall cases pass');
process.exit(failed ? 1 : 0);
