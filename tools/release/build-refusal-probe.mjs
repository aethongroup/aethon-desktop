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
 * Usage:
 *   node tools/release/build-refusal-probe.mjs --base URL
 */
const base = (process.argv.find(a => a.startsWith('--base=')) || '').split('=')[1]
  || (() => { const i = process.argv.indexOf('--base'); return i > 0 ? process.argv[i + 1] : ''; })();
if (!base) { console.log('usage: node tools/release/build-refusal-probe.mjs --base https://preview.example'); process.exit(2); }

const cases = [
  ['English', 'make me a landing page for a coffee shop', 'The build is busy right now'],
  ['Arabic', 'اعمل لي صفحة هبوط لمقهى', 'البناء مشغول']
];
let bad = 0;
for (const [name, prompt, expected] of cases) {
  const t0 = Date.now();
  try {
    const r = await fetch(base.replace(/\/+$/, '') + '/api/chat', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: prompt }] })
    });
    const body = await r.text();
    const flag = r.headers.get('x-lucid-build');
    let text = '';
    try { text = JSON.parse(body).choices[0].message.content || ''; } catch (e) { text = body; }
    const ok = flag === 'unavailable' && text.includes(expected);
    console.log((ok ? 'ok   ' : 'FAIL ') + name + ': x-lucid-build=' + flag + ', ' + (Date.now() - t0) + 'ms, says ' + JSON.stringify(text.slice(0, 80)));
    if (!ok) bad++;
  } catch (e) {
    console.log('FAIL ' + name + ': ' + e.message);
    bad++;
  }
}
if (bad) { console.log('\nFAIL: ' + bad + ' refusal case(s) did not refuse visibly'); process.exit(1); }
console.log('\nPASS: with no provider able to build, the user is told the build is busy, in both languages');
