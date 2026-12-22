#!/usr/bin/env node
/* The refusal probe: what a person actually sees when no provider can build.
 *
 * The unit test in tests/lucid-build-contract.mjs proves the validator separates a document from an
 * outline. It cannot prove the refusal message reaches anyone, because that path only runs when every
 * provider fails. A refusal path that has never run is the same shape as a guard that writes its own
 * baseline: the first person to see it is a user.
 *
 * So this probe is pointed at a build where no provider can answer: deploy a copy of lucid-web with
 * every model id replaced by a name that does not exist, the Gemini key forced empty, and the daily
 * limit check skipped (it answers 503 before the provider path is reached), then run:
 *
 *   node tools/release/build-refusal-probe.mjs --base https://<preview>.lucid-aethon.pages.dev
 *
 * And it will not grade a surface it cannot prove it is on. --marker <id> is the value the copy under test
 * stamps into a response header; when the answer does not carry it, this probe says COULD-NOT-RUN and exits
 * 3 instead of calling the refusal missing. Run 49091992191 is why: the copy answered HTML for /api/chat,
 * x-lucid-build was null, and that reads exactly like "the refusal did not fire" - it was "no worker here".
 *
 * Usage:
 *   node tools/release/build-refusal-probe.mjs --base URL [--marker RUN_ID]
 *
 * Exit: 0 every case refused visibly on the marked surface. 1 a case was graded on the marked surface and
 * did not refuse. 3 the surface could not be proved (no marker, or the request failed) - never a pass.
 */
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;
const argOf = (name) => {
  const eq = process.argv.find(a => a.startsWith(name + '='));
  if (eq) return eq.slice(name.length + 1);
  const i = process.argv.indexOf(name);
  return i > 0 ? String(process.argv[i + 1] || '') : '';
};
const base = argOf('--base');
const marker = argOf('--marker');

/* One case, graded. Returns ['ok'|'fail'|'unmeasured', the line to print]. Pulled out of the loop so the
 * self-test can drive it against a local server: a refusal path nobody has run is the shape this file
 * exists to catch, and that includes its own three verdicts. */
async function gradeCase(baseUrl, marker, name, prompt, expected) {
  const t0 = Date.now();
  try {
    const r = await fetch(baseUrl.replace(/\/+$/, '') + '/api/chat', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: prompt }] })
    });
    const body = await r.text();
    const flag = r.headers.get('x-lucid-build');
    const surface = r.headers.get('x-lucid-probe');
    /* The marker is the difference between "this copy's worker answered and did not refuse" and "something
     * answered here". Without it, nothing about the refusal path can be concluded. */
    if (marker && surface !== marker) {
      const type = r.headers.get('content-type') || 'no content-type';
      return ['unmeasured', 'COULD-NOT-RUN ' + name + ': the answer did not come from the copy under test (x-lucid-probe='
        + JSON.stringify(surface) + ', expected ' + JSON.stringify(marker) + ', HTTP ' + r.status + ', ' + type
        + '), so nothing here is a verdict on the refusal path. It said ' + JSON.stringify(body.slice(0, 60))];
    }
    let text = '';
    try { text = JSON.parse(body).choices[0].message.content || ''; } catch (e) { text = body; }
    const ok = flag === 'unavailable' && text.includes(expected);
    return [ok ? 'ok' : 'fail', (ok ? 'ok   ' : 'FAIL ') + name + ': x-lucid-build=' + flag + ', ' + (Date.now() - t0) + 'ms, says ' + JSON.stringify(text.slice(0, 80))];
  } catch (e) {
    return ['unmeasured', 'COULD-NOT-RUN ' + name + ': ' + e.message];
  }
}

const cases = [
  ['English', 'make me a landing page for a coffee shop', 'The build is busy right now'],
  ['Arabic', 'اعمل لي صفحة هبوط لمقهى', 'البناء مشغول']
];

/* The three verdicts, fired against a local server that answers each shape on purpose. Without this the
 * probe had no case that made any of its own refusals fire: every one of them was reached for the first
 * time by whoever pointed it at a real build. */
async function selfTest() {
  const { createServer } = await import('node:http');
  let n = 0;
  const ok = (c, what) => { if (!c) { console.log('FAIL: ' + what); process.exitCode = 1; } else { console.log('  ok ' + what); n++; } };
  const server = createServer((req, res) => {
    req.on('data', () => {});
    req.on('end', () => {
      if (req.url.startsWith('/norefusal')) {
        res.writeHead(200, { 'content-type': 'application/json', 'x-lucid-probe': 'run-1', 'x-lucid-build': 'ok' });
        res.end(JSON.stringify({ choices: [{ message: { content: 'Here is your page' } }] }));
      } else if (req.url.startsWith('/unmarked')) {
        res.writeHead(200, { 'content-type': 'text/html' });
        res.end('<html>not the worker</html>');
      } else {
        res.writeHead(503, { 'content-type': 'application/json', 'x-lucid-probe': 'run-1', 'x-lucid-build': 'unavailable' });
        res.end(JSON.stringify({ choices: [{ message: { content: 'The build is busy right now' } }] }));
      }
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const local = 'http://127.0.0.1:' + server.address().port;
  try {
    const [good] = await gradeCase(local, 'run-1', 'English', 'x', 'The build is busy right now');
    ok(good === 'ok', 'a marked surface that refuses in the expected words grades ok');
    const [bad, badLine] = await gradeCase(local + '/norefusal', 'run-1', 'English', 'x', 'The build is busy right now');
    ok(bad === 'fail' && badLine.startsWith('FAIL '), 'a marked surface that answers a build instead of refusing grades FAIL, which is what makes the run say the refusal case(s) did not refuse visibly');
    const [unmarked, unmarkedLine] = await gradeCase(local + '/unmarked', 'run-1', 'English', 'x', 'The build is busy right now');
    ok(unmarked === 'unmeasured' && unmarkedLine.includes('did not come from the copy under test'),
      'an unmarked surface is COULD-NOT-RUN and not a missing refusal: the answer did not come from the copy under test');
    const [dead] = await gradeCase('http://127.0.0.1:1', 'run-1', 'English', 'x', 'The build is busy right now');
    ok(dead === 'unmeasured', 'a request that cannot be made is COULD-NOT-RUN, so a dead host is never read as a pass');
  } finally {
    server.close();
  }
  console.log('\nself-test: ' + n + ' case(s) passed');
}

if ((IS_PROGRAM && process.argv.includes('--self-test'))) {
  await selfTest();
  process.exit(process.exitCode || 0);
}

if (!base) { console.log('usage: node tools/release/build-refusal-probe.mjs --base https://preview.example'); process.exit(2); }

let bad = 0, unmeasured = 0;
for (const [name, prompt, expected] of cases) {
  const [verdict, line] = await gradeCase(base, marker, name, prompt, expected);
  console.log(line);
  if (verdict === 'fail') bad++;
  if (verdict === 'unmeasured') unmeasured++;
}
if (unmeasured && !bad) {
  console.log('\nCOULD-NOT-RUN: ' + unmeasured + ' case(s) could not be proved to be on the surface under test'
    + (marker ? ' (marker ' + marker + ' absent)' : '') + ', so this run says nothing about the refusal path');
  process.exit(3);
}
if (bad) {
  console.log('\nFAIL: ' + bad + ' refusal case(s) did not refuse visibly'
    + (unmeasured ? ', and ' + unmeasured + ' could not be measured' : ''));
  process.exit(1);
}
if (unmeasured) { console.log('\nCOULD-NOT-RUN: ' + unmeasured + ' case(s) could not be measured'); process.exit(3); }
console.log('\nPASS: with no provider able to build, the user is told the build is busy, in both languages');
