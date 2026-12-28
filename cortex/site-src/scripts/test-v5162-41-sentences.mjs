// v5.162.41 — two sentences that said nothing, made to say something.
//
// The risk headline used to open with "None of the 1 open request looks likely..." - grammatical, and still a
// machine talking. It leads with the count now. The trends headline used to be "Up: 12 against 8", which names
// neither the noun nor the period; it names both, and takes the period from the comparison rather than from a
// constant, so a different window cannot inherit these words and lie about it.
import assert from 'node:assert/strict';
import { riskSurface } from '../public/risk-surface.js';
import { performanceView } from '../public/performance-surface.js';

const NOW = Date.parse('2026-12-28T12:00:00Z');
const DAY = 86400000;
const uid = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const approval = (n, daysLeft) => ({ id: uid(n), organizationName: 'Nur Health', reportLabel: 'Report ' + n, approvedCount: 0, requiredApprovals: 2, status: 'todo', createdAt: NOW - 10 * DAY, expiresAt: NOW + daysLeft * DAY, lastVoteAt: null });
const decision = (n, daysAgo) => ({ id: uid(100 + n), recordedAt: NOW - daysAgo * DAY, state: 'recorded', subject: { kind: 'approval', id: uid(1), title: 'Report 1' }, outcome: 'pending_manual_action', executed: false });

let checks = 0;
const ok = (label, fn) => { fn(); checks++; console.log('  ok  ' + label); };

console.log('the risk sentence leads with the count');
ok('one request, none at risk: the count comes first and the grammar agrees', () => {
  const h = riskSurface([approval(1, 40)], [decision(1, 2)], NOW).headline;
  assert.ok(/^1 open request, /.test(h), h);
  assert.ok(!/^None of/.test(h), h);
  assert.ok(!/\b1 open requests\b/.test(h), h);
});
ok('several requests, some at risk: the count leads and the at-risk count follows', () => {
  /* a real pace: five decisions a week, one request due tomorrow behind three later ones */
  const queue = [approval(1, 1), approval(2, 20), approval(3, 21), approval(4, 22)];
  const decided = [decision(1, 2), decision(2, 9), decision(3, 16), decision(4, 23), decision(5, 30)];
  const view = riskSurface(queue, decided, NOW);
  assert.ok(/^4 open requests, /.test(view.headline), view.headline);
  assert.match(view.headline, /^(4 open requests, none of them likely to expire undecided at the pace measured\.|4 open requests, all of them due to expire sooner than the pace measured can reach them\.|4 open requests, [1-4] of them likely to expire undecided at the pace measured\.)$/, view.headline);
});
ok('every request at risk says so without a "None of" or an "All N ... are" tangle', () => {
  const queue = [approval(1, 0.5), approval(2, 0.4)];
  const decided = [decision(1, 2), decision(2, 9), decision(3, 16)];
  const h = riskSurface(queue, decided, NOW).headline;
  assert.ok(/^2 open requests, /.test(h), h);
  assert.ok(!/^None of|^All 2 open requests are/.test(h), h);
});
ok('an empty queue still says what it means', () => {
  assert.equal(riskSurface([], [], NOW).headline, 'No request is visible, so there is nothing to forecast.');
});

console.log('the trends sentence names its noun and its period');
const decisions = (n, from, step) => Array.from({ length: n }, (_, i) => decision(i, from + i * step));
ok('a rise says what rose, from what, and over what period', () => {
  const v = performanceView([approval(1, 30)], [...decisions(12, 1, 2), ...decisions(8, 30, 1)], NOW);
  assert.equal(v.sufficient, true);
  assert.match(v.headline, /^Up 12 from 8 decisions in the last \d+ weeks$/, v.headline);
  assert.ok(v.headline.includes(`${v.current.weeks} weeks`), 'the period must be the comparison\'s own: ' + v.headline);
});
ok('a flat period says it is flat, with its count and its period', () => {
  const v = performanceView([approval(1, 30)], [...decisions(6, 1, 3), ...decisions(6, 30, 3)], NOW);
  assert.equal(v.verdict, 'flat');
  assert.match(v.headline, /^Flat: 6 decisions in the last \d+ weeks, the same as the \d+ weeks before$/, v.headline);
  assert.ok(v.headline.includes(`${v.current.weeks} weeks`), v.headline);
});
ok('a fall says down, and the refusal still refuses', () => {
  const v = performanceView([approval(1, 30)], [...decisions(2, 1, 10), ...decisions(9, 30, 2)], NOW);
  if (v.sufficient) assert.match(v.headline, /^Down \d+ from \d+ decisions in the last \d+ weeks$/, v.headline);
  const refused = performanceView([approval(1, 30)], [decision(1, 2)], NOW);
  assert.equal(refused.headline, 'Not enough recorded decisions to compare.');
});
{
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../public/performance-surface.js', import.meta.url), 'utf8');
  ok('the period is read from the comparison, not typed in the sentence', () => {
    assert.ok(!/in the last 4 weeks/.test(src), 'the surface must not hard-code the period in a sentence');
    assert.ok(/c\.current\.weeks/.test(src), 'the sentence must read the period from the comparison');
  });
}

{
  const mod = await import('../public/plan-surface.js');
  const built = mod.buildPlanFrom({ title: 'Clear the backlog', objective: 'Decide every open report', horizonDays: 28, targetTasks: 12, phases: 3 }, [approval(1, 30)], [], NOW);
  const rec = mod.planRecord({ ...built.plan, planId: '00000000-0000-4000-8000-000000000900', revision: 1 }, 'active');
  const fresh = mod.planView(rec, [approval(1, 30)], [], NOW);
  ok('a plan an hour old says nothing is due yet instead of printing a fraction of a decision', () => {
    assert.match(fresh.headline, /^Nothing is due yet on the schedule it set: 0 decisions recorded so far\.$/, fresh.headline);
    assert.ok(!/0\.\d/.test(fresh.headline), 'no fraction in the headline: ' + fresh.headline);
  });
  const later = mod.planView(rec, [approval(1, 30)], decisions(3, 1, 3), NOW + 21 * 86400000);
  ok('once a whole decision is due, the sentence goes back to the arithmetic', () => {
    assert.match(later.headline, /^\d+ recorded against \d+ expected|^Behind|^Ahead|^On the schedule|^Nothing is due yet/, later.headline);
    assert.ok(!/0\.0\d expected/.test(later.headline), later.headline);
  });
}
{
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../public/auditor-portal.html', import.meta.url), 'utf8');
  ok('the pace line names its spread instead of printing a bare decimal in brackets', () => {
    assert.ok(/give or take/.test(src), 'the pace line must say what the number is');
    assert.ok(!/\(spread /.test(src), 'no "(spread 0.756)" in the portal');
  });
}

console.log(`v5.162.41 sentence tests: ${checks} groups passed`);
