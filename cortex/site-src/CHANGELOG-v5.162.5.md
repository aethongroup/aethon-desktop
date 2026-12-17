# v5.162.5 — decision intelligence on the approval queue

## What shipped

A decision panel beside the live auditor approval queue. It reads the approvals that auditor can see,
ranks what deserves a decision first, and records what the auditor decided to do about it. It is
advisory: nothing in it can approve, reject, expire or otherwise change a report.

- **The panel.** Beside `Report approval queue`, one card per recommendation: the title, an `observed`
  or `inferred` badge, the score out of 100, the reason, the confidence limits, the risk with its side
  effects, the comparison (expected and worst case), and the request it is about with its vote count and
  expiry. Three actions: Approve, Reject, Defer. Choosing one opens an inline form with a required
  reason; a deferral additionally requires a time, and the form refuses to submit without one.
- **Two routes, both additive.** `GET /v1/auditor/decisions` reads the auditor's own trail, newest
  first, capped at 100. `POST /v1/auditor/decisions` appends one record. Both are session scoped, both
  refuse a foreign origin by omitting the allow-origin header, and neither touches an approval, a vote
  or a report.
- **Storage.** The existing `cortex_auditor_activity` table, `action = 'decision_recorded'`, the record
  in `details_json`, `owner_user_id` left null. No migration, no new table, nothing existing altered.
- **The record.** The decision it came from, its subject (the approval), the action, the state
  (`approved`, `rejected` or `deferred`), the reason, the confidence, the score, the deferral time when
  there is one, `outcome: pending_manual_action` and `executed: false`. The server sets the state, the
  actor and the time, and ignores anything a client sends for them.
- **Visibility.** A decision is visible only to the auditor who recorded it. The panel says so on the
  screen. Who else should see one is a product question that has not been answered, and this release
  does not answer it by accident.
- **The reasoning.** `public/decision-surface.js` adapts approval rows into the shape the v5.80 engine
  reads and calls it unchanged. `public/decision-engine.js` is not modified by this release.

## The engine's input, and the one place it approximates

The approvals feed carries `created_at`, `expires_at` and a count of approving votes, and nothing else.
The adapter maps a request with no vote to `todo`, one with a vote to `in_progress`, a decided or
expired request to a terminal state, and `expires_at` to the engine's due date. It has no newest-vote
time, so the engine's "last movement" for an approval is its creation time. That makes the ageing signal
conservative: it can call something old that is not, never the reverse. It is the only field the mapping
approximates, and it is stated in the module rather than smoothed over.

A decision that names no approval in the queue is dropped before it reaches the screen: a card a person
cannot act on is worse than no card.

## Defects found and fixed while building

1. **An over-long reason was silently truncated.** The record route cleaned the reason to 500 characters
   before validating it, so a 600-character reason was accepted and stored shorter than the auditor wrote
   it. Found by the API test. It is refused now, with `invalid_reason`, because a record that says
   something the auditor did not write is worse than a refusal.
2. **The surface kept rows that could never be recorded.** The adapter accepted any non-empty id, so a
   row whose id was not in the shape the record route accepts could be ranked and shown and then refused
   on save. Found by the adapter test. It now keeps only ids the route would accept.

## Tests, and what they prove

Three files, 68 groups, all passing.

- `scripts/test-v5162-5-surface.mjs`, 29 groups. The adapter's five mappings, junk rows dropped, a
  near-deadline request producing a ranked decision that names it, an empty queue producing none, an
  all-expired queue producing none, every decision naming a request actually in the queue, determinism,
  no mutation of the input, and the whole validation table (action, subject kind, subject id, reason,
  score, confidence, deferral time). Plus the module's inertness: it imports the engine and nothing else
  and contains no `document`, `window`, `fetch`, storage or `new Date(`.
- `scripts/test-v5162-5-api.mjs`, 25 groups. Runs the real worker handlers against a stub D1. No session
  is refused; an empty trail reads back empty and writes nothing; a foreign origin gets no allow-origin
  header; a recorded decision appends exactly one activity row and touches no approval and no vote; the
  three actions produce the three states; a deferral keeps its time; fifteen refusals each naming their
  field; a client cannot choose its own state, outcome, actor or time; the trail reads back newest first
  and every record says nothing was executed; the worker maps exactly three actions to three states and
  serves no task route.
- `scripts/test-v5162-5-wiring.mjs`, 14 groups. The panel exists beside the queue, starts hidden, is
  revealed on sign-in and loaded there; the disclosure text is on the page; the approval decision route
  has exactly one caller, the queue; the panel reads the approval queue and no task feed or task board
  has reappeared in the page or the worker; a deferral asks for a date and time; a failed engine import
  degrades to a sentence; the package's dependencies are unchanged; the version is a live-line version
  that did not go backwards.

The existing suite was run as well: see the report for the count and any change.

## Not run, and why

The Worker runtime, real D1, deployed CORS and a live auditor session. The routes are exercised through
the real handlers with a stub database, which is the strongest check available without deploying. The
panel was rendered in headless Chrome against a stubbed API to prove it draws; that render is not a
deployed session either.

Nothing is deployed by this release, and the site deploy belongs to the site lane.

## Numbering

5.162.5, the next number on the live line. The desktop and Android lines are unaffected by this release;
their own numbers stand where the previous cut left them.
