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
ok('no engine or surface writes "(s)" any more', () => {
  const dir = new URL('../public/', import.meta.url).pathname;
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.js'));
  /* app.js is the desk application bundle, a different surface with its own release: its four "(s)" strings
     are named here rather than silently allowed, so this list cannot grow without someone noticing. */
  const known = ['app.js'];
  const offenders = [];
  for (const f of files) {
    if (known.includes(f)) continue;
    const src = fs.readFileSync(dir + f, 'utf8');
    for (const m of src.matchAll(/`[^`]*\(s\)[^`]*`/g)) offenders.push(f + ': ' + m[0].slice(0, 80));
  }
  assert.deepEqual(offenders, [], offenders.join('\n'));
  const desk = (fs.readFileSync(dir + 'app.js', 'utf8').match(/`[^`]*\(s\)[^`]*`/g) || []).length;
  assert.ok(desk > 0, 'the desk bundle is the named exception; if it is clean now, remove the exception');
});

console.log(`v5.162.40 plural tests: ${checks} groups passed (the desk bundle still carries its own count strings: ${(fs.readFileSync(new URL('../public/app.js', import.meta.url).pathname, 'utf8').match(/`[^`]*\(s\)[^`]*`/g) || []).length} of them, reported not fixed)`);
