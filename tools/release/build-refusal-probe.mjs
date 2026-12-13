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
const argOf = (name) => {
  const eq = process.argv.find(a => a.startsWith(name + '='));
  if (eq) return eq.slice(name.length + 1);
  const i = process.argv.indexOf(name);
  return i > 0 ? String(process.argv[i + 1] || '') : '';
};
const base = argOf('--base');
const marker = argOf('--marker');
if (!base) { console.log('usage: node tools/release/build-refusal-probe.mjs --base https://preview.example'); process.exit(2); }

const cases = [
  ['English', 'make me a landing page for a coffee shop', 'The build is busy right now'],
  ['Arabic', 'اعمل لي صفحة هبوط لمقهى', 'البناء مشغول']
];
let bad = 0, unmeasured = 0;
for (const [name, prompt, expected] of cases) {
  const t0 = Date.now();
  try {
    const r = await fetch(base.replace(/\/+$/, '') + '/api/chat', {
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
      console.log('COULD-NOT-RUN ' + name + ': the answer did not come from the copy under test (x-lucid-probe='
        + JSON.stringify(surface) + ', expected ' + JSON.stringify(marker) + ', HTTP ' + r.status + ', ' + type
        + '), so nothing here is a verdict on the refusal path. It said ' + JSON.stringify(body.slice(0, 60)));
      unmeasured++;
      continue;
    }
    let text = '';
    try { text = JSON.parse(body).choices[0].message.content || ''; } catch (e) { text = body; }
    const ok = flag === 'unavailable' && text.includes(expected);
    console.log((ok ? 'ok   ' : 'FAIL ') + name + ': x-lucid-build=' + flag + ', ' + (Date.now() - t0) + 'ms, says ' + JSON.stringify(text.slice(0, 80)));
    if (!ok) bad++;
  } catch (e) {
    console.log('COULD-NOT-RUN ' + name + ': ' + e.message);
    unmeasured++;
  }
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
