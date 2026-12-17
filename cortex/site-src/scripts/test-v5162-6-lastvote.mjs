// v5.162.6 — the newest vote on an approval, and what the surface does with it.
//
// v5.162.5 shipped the decision panel with one stated approximation: the approvals feed carried creation
// time and a vote count but not the time of the newest vote, so the engine's "last movement" for a
// request was its creation. This file is the test for the release that removes the approximation: the
// feed now carries lastVoteAt from the vote rows, and the adapter uses it whenever there is one.
//
// Three cases matter and are all here: a request that has been voted on moves at its newest vote; a
// request nobody has voted on moves at its creation, which is the truth for it and not a fallback; and a
// feed that does not carry the field at all (an older server, a cached response) maps exactly as it did
// before this release, so the site is safe to deploy before the worker is.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { approvalToRow, decisionSurface, SURFACE_VERSION } from '../public/decision-surface.js';
import { lastMovement, DECISION_ENGINE_VERSION } from '../public/decision-engine.js';

let checks = 0;
const ok = (name, fn) => { fn(); checks++; console.log('ok   ' + name); };

const HOUR = 3600000;
const DAY = 24 * HOUR;
const now = 1_800_000_000_000;
const ID = '11111111-2222-3333-4444-555555555555';
const base = {
  id: ID,
  organizationName: 'Yard',
  reportLabel: 'Q4 statement',
  requiredApprovals: 2,
  approvedCount: 0,
  status: 'pending',
  createdAt: now - 20 * DAY,
  expiresAt: now + 2 * DAY,
};

ok('a request with a vote moves at the newest vote, not at its creation', () => {
  const row = approvalToRow({ ...base, approvedCount: 1, lastVoteAt: now - HOUR }, now);
  assert.equal(row.createdAt, now - 20 * DAY, 'creation is still the creation time');
  assert.equal(row.updatedAt, now - HOUR, 'the last movement is the vote');
  assert.equal(lastMovement(row), now - HOUR, 'the engine reads the vote as the last movement');
});

ok('a request nobody has voted on moves at its creation, which is the truth for it', () => {
  const row = approvalToRow({ ...base, lastVoteAt: null }, now);
  assert.equal(row.updatedAt, now - 20 * DAY);
  assert.equal(lastMovement(row), now - 20 * DAY);
});

ok('a feed that does not carry the field at all maps as it did before this release', () => {
  const withoutField = approvalToRow({ ...base }, now);
  const withNull = approvalToRow({ ...base, lastVoteAt: null }, now);
  assert.deepEqual(withoutField, withNull, 'absent and null are the same row');
  assert.equal(withoutField.updatedAt, now - 20 * DAY);
});

ok('0, a negative and a non-number are absent, not the epoch', () => {
  for (const junk of [0, -1, 'recently', NaN, {}, []]) {
    const row = approvalToRow({ ...base, lastVoteAt: junk }, now);
    assert.equal(row.updatedAt, now - 20 * DAY, 'lastVoteAt=' + String(junk) + ' must fall back to creation');
  }
});

ok('the adapter does not mutate the approval it was given', () => {
  const input = { ...base, approvedCount: 1, lastVoteAt: now - HOUR };
  const copy = JSON.parse(JSON.stringify(input));
  approvalToRow(input, now);
  assert.deepEqual(input, copy);
});

ok('the same approval maps to the same row twice', () => {
  const input = { ...base, approvedCount: 1, lastVoteAt: now - HOUR };
  assert.deepEqual(approvalToRow(input, now), approvalToRow(input, now));
});

ok('a voted request and an unvoted one differ only in their movement', () => {
  const voted = approvalToRow({ ...base, approvedCount: 1, lastVoteAt: now - HOUR }, now);
  const unvoted = approvalToRow({ ...base, lastVoteAt: null }, now);
  assert.equal(voted.createdAt, unvoted.createdAt);
  assert.notEqual(voted.updatedAt, unvoted.updatedAt);
});

ok('the surface still ranks a queue with the field present, and names a request in it', () => {
  const approvals = [
    { ...base, approvedCount: 1, lastVoteAt: now - HOUR },
    { ...base, id: '99999999-2222-3333-4444-555555555555', createdAt: now - DAY, expiresAt: now + HOUR },
  ];
  const surface = decisionSurface(approvals, now);
  assert.equal(surface.approvalsSeen, 2);
  for (const d of surface.decisions) {
    assert.ok(approvals.some((a) => a.id === d.subject.id), 'every card names a request that is in the queue');
  }
});

ok('the surface version moved, and the engine version did not', () => {
  assert.equal(SURFACE_VERSION, '1.1.0');
  assert.equal(DECISION_ENGINE_VERSION, '1.0.0', 'the engine is untouched by this release');
});

const worker = readFileSync(new URL('../api-d1/cortex-worker.js', import.meta.url), 'utf8');

ok('the auditor approvals feed carries the newest vote', () => {
  assert.equal((worker.match(/AS lastVoteAt/g) || []).length, 1, 'exactly one feed carries it');
  assert.ok(/SELECT MAX\(v\.created_at\) FROM cortex_auditor_org_approval_votes v WHERE v\.approval_id=a\.id\) AS lastVoteAt/.test(worker));
});

ok('the field is additive: the feed still carries everything it carried before', () => {
  for (const field of ['AS approvedCount', 'AS createdAt', 'AS expiresAt', 'AS requiredApprovals']) {
    assert.ok(worker.includes(field), 'the feed still selects ' + field);
  }
});

ok('the worker derives it from the vote rows, not from a column added to approvals', () => {
  const schema = readFileSync(new URL('../api-d1/cortex-schema.sql', import.meta.url), 'utf8');
  assert.ok(/CREATE TABLE[^;]*cortex_auditor_org_approval_votes[^;]*created_at/s.test(schema), 'vote rows carry created_at');
});

console.log(`v5.162.6 newest-vote tests: ${checks} groups passed`);
