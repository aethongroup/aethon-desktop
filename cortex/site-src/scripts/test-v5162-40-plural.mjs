// v5.162.40 — one plural rule, and no sentence left to write "task(s)".
//
// "None of the 1 open request" is not a typo in a string: it is what a sentence does when it prints a count
// and a fixed plural noun. So the rule is a function, every engine asks it, and this test walks the sentences
// at the count of one, where a broken rule is visible.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { plural, countOf, verb, isOne } from '../public/plural.js';
import { riskSurface } from '../public/risk-surface.js';
import { planView, buildPlanFrom, planRecord, currentPlan } from '../public/plan-surface.js';
import { performanceView } from '../public/performance-surface.js';
import { operationsView } from '../public/operations-surface.js';

const NOW = Date.parse('2026-12-28T12:00:00Z');
const DAY = 86400000;
const uid = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');

let checks = 0;
const ok = (label, fn) => { fn(); checks++; console.log('  ok  ' + label); };

console.log('the rule itself');
ok('one is singular, zero and two are plural', () => {
  assert.equal(plural(1, 'task', 'tasks'), 'task');
  assert.equal(plural(0, 'task', 'tasks'), 'tasks');
  assert.equal(plural(2, 'task', 'tasks'), 'tasks');
  assert.equal(isOne(1), true);
  assert.equal(isOne('1'), true);
});
ok('a count and its noun come out together', () => {
  assert.equal(countOf(1, 'open request', 'open requests'), '1 open request');
  assert.equal(countOf(0, 'open request', 'open requests'), '0 open requests');
  assert.equal(countOf(3, 'open request', 'open requests'), '3 open requests');
  assert.equal(verb(1, 'is', 'are'), 'is');
  assert.equal(verb(2, 'is', 'are'), 'are');
});
ok('a count that is not a number reads as zero, not as "undefined"', () => {
  assert.equal(countOf(undefined, 'task', 'tasks'), '0 tasks');
  assert.equal(countOf(NaN, 'task', 'tasks'), '0 tasks');
});

console.log('the sentences that print a count');
const oneApproval = [{ id: uid(1), organizationName: 'Nur Health', reportLabel: 'Q4 access review', approvedCount: 0, requiredApprovals: 2, status: 'todo', createdAt: NOW - 2 * DAY, expiresAt: NOW + 30 * DAY, lastVoteAt: null }];
const oneDecision = [{ id: uid(50), recordedAt: NOW - 3 * DAY, state: 'recorded', subject: { kind: 'approval', id: uid(1), title: 'Report 1' }, outcome: 'pending_manual_action', executed: false }];

ok('the queue line says one open request, not one open requests', () => {
  const view = operationsView(oneApproval, oneDecision, [], NOW);
  assert.equal(view.rows[0].text, '1 open request, 1 with an expiry.');
});
ok('the risk headline agrees with its count at one', () => {
  const one = riskSurface(oneApproval, oneDecision, NOW).headline;
  assert.ok(!/\b1 (open requests|requests are|requests)\b/.test(one), one);
  assert.ok(/(1 open request|1 request)/.test(one), one);
});
ok('the plan detail has no "(s)" and agrees with its counts at one', () => {
  const built = buildPlanFrom({ title: 'One task', objective: 'Close it', horizonDays: 7, targetTasks: 1, phases: 1 }, oneApproval, oneDecision, NOW);
  const plan = planRecord({ ...built.plan, planId: uid(900), revision: 1 }, 'active');
  const view = planView(currentPlan([plan]), oneApproval, oneDecision, NOW);
  const text = JSON.stringify(view);
  assert.ok(!text.includes('(s)'), 'a sentence still writes "(s)"');
  assert.ok(!/\b1 tasks\b/.test(text), 'a count of one took a plural noun: ' + (text.match(/.{40}1 tasks.{40}/) || [''])[0]);
});
ok('the trends statement agrees with its counts at one', () => {
  const view = performanceView(oneApproval, oneDecision, NOW);
  const text = view.statement || '';
  assert.ok(!/\b1 (decisions|weeks)\b/.test(text), text);
});
ok('no engine or surface writes "(s)" any more, and the desk bundle no longer does either', () => {
  const dir = new URL('../public/', import.meta.url).pathname;
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.js'));
  /* hls.min.js is a vendored player: its bytes are not ours to rewrite, and its "(s)" is inside its own code. */
  /* hls.min.js is a vendored player whose bytes are not ours to rewrite, and app.js is minified: a sweep over
     its template literals matches code, not sentences, so it is held to the noun rule below instead. */
  const vendored = ['hls.min.js', 'app.js'];
  const offenders = [];
  for (const f of files) {
    if (vendored.includes(f)) continue;
    const src = fs.readFileSync(dir + f, 'utf8');
    for (const m of src.matchAll(/`[^`]*\(s\)[^`]*`/g)) offenders.push(f + ': ' + m[0].slice(0, 80));
  }
  assert.deepEqual(offenders, [], offenders.join('\n'));
  /* THE DESK BUNDLE IS NO LONGER AN EXCEPTION. It was named here for six strings, and they are fixed: the count
     and its noun now go through tn(), which picks the form for the count. A template-literal sweep over the
     minified bundle finds variable names rather than sentences - that is how "57 (s)" was counted once when the
     real number was six - so the bundle is held to the nouns instead. */
  /* WHAT THIS SWEEP CANNOT SEE, written here so nobody reads a zero as a proof it does not make.
     It matches a run of letters immediately followed by "(s)" in the bundle's text, so it does not catch:
       - a count and a noun assembled at runtime from separate pieces, e.g. word + '(s)' or a template whose
         '(s)' arrives from a variable - the parens are there, but no word sits in front of them to match;
       - a label built from two dictionary keys, where the "(s)" lives in its own key and reaches the page by
         t(a) + t(b): the keys are in public/i18n/*.json, and this test reads only public/*.js;
       - a noun outside the list below ("row", "message", "vote"): a fixed list cannot grow itself.
     The rule the release shipped is tn(), and the fixture that holds tn() is test-v5162-45-plural.mjs. This
     one holds the sentences that were fixed by hand, and it holds them by name. */
  const desk = fs.readFileSync(dir + 'app.js', 'utf8');
  const nouns = [...desk.matchAll(/\b([a-z]{2,})\(s\)/g)]
    .filter((m) => ['event', 'change', 'update', 'glyph', 'task', 'file', 'item', 'request', 'record', 'decision'].includes(m[1]))
    .map((m) => m[0]);
  assert.deepEqual(nouns, [], 'the desk bundle still prints a count and its noun as "(s)": ' + nouns.join(', '));
});

console.log(`v5.162.40 plural tests: ${checks} groups passed (no exception list: the desk bundle is held to the noun rule too)`);
