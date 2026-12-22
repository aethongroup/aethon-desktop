#!/usr/bin/env node
/* The /suggest row, proved against the real source rather than a copy of it.
 *
 * Why this exists: askModel answers {text, code}, and the handler used to read that object as a string, so every
 * outcome was truthy - a refusal came back as the draft body and labelled 'model'. That is a dead model reading as
 * a working answer on the staff AI-draft button, and no reading of the code showed it; only running the row does.
 *
 * The function is lifted out of worker.mjs by its own text so the test cannot pass against a copy that has drifted
 * from the file that ships. Exit 3 when the source no longer holds the function, because a test that cannot find
 * what it measures has not measured anything.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = readFileSync(path.join(here, 'worker.mjs'), 'utf8');
const m = src.match(/function suggestRow\(res, fallback\) \{[\s\S]*?\n        \}/);
if (!m) {
  console.log('COULD-NOT-RUN: worker.mjs carries no suggestRow(res, fallback) - this test measures that function, so it measured nothing');
  process.exit(3);
}
const suggestRow = new Function('res', 'fallback', m[0].replace(/^function suggestRow\(res, fallback\) \{/, '').replace(/\}$/, ''));

const fallback = { body: 'MENU', rule: 'rule:menu' };
const cases = [
  ['the model answered', { text: 'twenty sacks', code: '' }, { body: 'twenty sacks', rule: 'model' }],
  ['the door refused with a code', { text: null, code: '4006' }, { body: 'MENU', rule: 'refused:4006' }],
  ['a timeout is ours, not the provider\'s', { text: null, code: 'timeout' }, { body: 'MENU', rule: 'timeout' }],
  ['a network failure keeps its own name', { text: null, code: 'network' }, { body: 'MENU', rule: 'network' }],
  ['nothing said at all falls back to the rule', null, { body: 'MENU', rule: 'rule:menu' }],
];
let bad = 0;
for (const [name, res, want] of cases) {
  const got = suggestRow(res, fallback);
  const ok = got.body === want.body && got.rule === want.rule;
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} -> ${JSON.stringify(got)}${ok ? '' : ' wanted ' + JSON.stringify(want)}`);
}
if (bad) { console.log(`${bad} of ${cases.length} failed`); process.exit(1); }
console.log(`${cases.length} assertions pass`);
