# v5.162.6 — the newest vote on an approval, so the ageing signal stops approximating

## What shipped

v5.162.5 shipped the decision panel beside the auditor approval queue and stated one approximation about
itself: the approvals feed carried `created_at`, `expires_at` and a count of approving votes and nothing
else, so the engine's "last movement" for a request was its creation time, and the stale-approval signal
was conservative by construction. This release removes the approximation.

- **The feed carries `lastVoteAt`.** `GET /v1/auditor/approvals` now returns the time of the newest vote
  on each request, read from `cortex_auditor_org_approval_votes.created_at` with a subquery. No
  migration, no new table, no column added to an existing one, and every field the feed carried before
  it still carries. `null` when nobody has voted.
- **The surface uses it.** `public/decision-surface.js` maps the engine's `updatedAt` - the field
  `lastMovement` reads - to the newest vote when there is one, and to creation time only when there is
  no vote, where creation genuinely is the last time anything happened. `0`, a negative or anything
  non-numeric is treated as absent rather than as the epoch, which would make a request look decades
  stale.
- **A site deployed before the worker still behaves.** A feed that does not carry the field at all maps
  exactly as it did in v5.162.5, so the order of the two deploys does not matter and a cached response
  cannot produce a wrong ranking.
- **The engine is untouched.** `public/decision-engine.js` is not modified, and its version stays 1.0.0.
  `SURFACE_VERSION` moves to 1.1.0 because the adapter now consumes a field it did not before, and the
  record the portal stores carries that version beside the engine's.

## What this changes on screen

Nothing new to click. The same cards, the same three actions, the same record shape. What changes is the
ranking: a request that was created long ago but voted on an hour ago is no longer described as having
sat untouched, because it has not.

## Defects found and fixed while building

1. **The version record shipped null.** `tools/release/stamp-build.mjs` writes `public/version.json`
   with the build id and the server id but not the product version, because the product's own
   `build.mjs` is what fills that field. Restamping the tree with the shared stamper alone therefore
   left `/version.json` reporting `"version": null` for a release whose `package.json` says 5.162.6 - an
   artefact describing a state that is not true. The record is written with the real version here, and
   the value now matches `package.json`. Found by reading the file the stamp produced instead of trusting
   the stamp's success message.

## Tests, and what they prove

`scripts/test-v5162-6-lastvote.mjs`, 12 groups, all passing:

- a request with a vote moves at the newest vote, and the engine's own `lastMovement` reads it;
- a request nobody has voted on moves at its creation, asserted as the truth for that request rather than
  as a fallback;
- a feed without the field and a feed with `null` map to the same row, so an older server is safe;
- `0`, a negative, a string, `NaN`, an object and an array are all absent, not the epoch;
- the adapter mutates neither the approval nor its own output twice;
- a voted and an unvoted request differ only in their movement, which is the point of the release;
- the surface still ranks a queue that carries the field and every card names a request that is in it;
- `SURFACE_VERSION` is 1.1.0 and `DECISION_ENGINE_VERSION` is still 1.0.0;
- the worker carries `lastVoteAt` in exactly one feed, derived from the vote rows, and the feed still
  selects `approvedCount`, `createdAt`, `expiresAt` and `requiredApprovals`.

The four test files this release builds on still pass unchanged: `test-v580-engine.mjs` (31 groups),
`test-v581-forecast.mjs` (30 groups), `test-v5162-5-surface.mjs` (31 groups), `test-v5162-5-wiring.mjs`
(14 groups), `test-v5162-5-api.mjs` (25 groups, run against the real worker with a stub D1).

## Still true, and not touched by this release

The decision panel remains advisory: it cannot approve, reject, expire or otherwise change a report, and
every action it records is `pending_manual_action` with `executed: false`. A decision is still visible
only to the auditor who recorded it. Who else should see one is still a product question that has not
been answered, and this release does not answer it by accident.
