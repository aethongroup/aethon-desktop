# v5.162.37 — strategic planning on the approval queue

## Why this number, and not 5.162.36

5.162.36 is served. https://cortex-datum.pages.dev/version.json answered, at the time this release was
cut: product cortex, version 5.162.36, build v202b4551d4f3, source_commit 56c165f. The deploy gate
(tools/release/web-version-spent.sh) asks the host what it serves and refuses different bytes under a
number the host has already served; the host answered, so the number was spent by a deploy that landed.
This release therefore takes the next number, and it carries two things: the planning surface below, and
the rebuilt risk screen that could not ship under 5.162.36 because that number had already served the
earlier rendering of it.

## What shipped

The v5.82 planning engine had no surface. `public/plan-engine.js` was in the tree, tested on its own
(`scripts/test-v582-plan.mjs`) and imported by nothing. This release gives it one, on the page people
load, beside the decisions and the risk forecast.

- **The panel.** `Plan`, beside `Risk forecast`: the plan's headline in one sentence, the target and the
  horizon, the phases with their dates and their state, and up to three corrective actions, each with the
  arithmetic that produced it. A `Write or replace a plan` form behind a disclosure: title, objective,
  horizon in weeks, target recorded decisions, phases. `Archive plan` records a revision that closes it.
- **The adapter.** `public/plan-surface.js`, pure and tested: the form is turned into the engine's input
  with the engine's own limits applied; the plan is built and measured against the two feeds the other
  panels already read; the record it posts is the shape the trail reads back.
- **Two additive routes.** `GET /v1/auditor/plans` reads the auditor's own plan records newest first;
  `POST /v1/auditor/plans` appends one. Same table as decisions (`cortex_auditor_activity`,
  `action = 'plan_recorded'`), no migration, no new table, nothing existing altered. The server sets the
  actor and the time and ignores anything a client sends for them.
- **Revisions are free.** The activity log only appends, so every revision is a new row and the newest row
  per plan is the current plan. An archived plan is kept and is never shown as current.
- **Nothing acts.** A plan cannot approve, reject, defer, vote or expire anything. The panel posts to its
  own route and to nothing else.

## The mapping, stated because the three panels must not disagree

An approval request is a task row and its expiry is the due date. A decision this auditor recorded is the
completion event, because it is the only completion this page can observe: progress counts decisions
recorded since the plan started, which is a statement of intent per decision, not a vote and not a closed
request. The engine's limits are printed on the panel in those words.

One change in the shared row mapper came with this release: a recorded decision now carries its own
recorded time as its creation time as well. A decision is one event and has no earlier moment; carrying
that time is what lets a plan written afterwards measure the pace it was written against. Before this,
every plan written on this surface had a null pace and could project no finish date at all.

## Tests, and what they prove

`scripts/test-v5162-37-plan.mjs`, 13 groups, all passing: the form refuses an unreadable number rather
than defaulting it, and the limits are the engine's own; a plan is built from the queue and the recorded
decisions with a measured pace (two decisions in four weeks is 0.5 a week); progress counts only
decisions recorded after the plan started; an expired request is not work a plan can count; the headline
speaks the surface's words and never the word task; an empty state is a sentence; a record validates and
an impossible one names its field; the newest row per plan is current and an archived one never is; a
revision is a new record carrying both versions; the module is inert; the page writes a plan and never
reaches the approval decision route; the worker serves the two plan routes and no task route, with no
schema statement anywhere.

`scripts/test-v5162-37-api.mjs`, 7 groups, all passing, against the real worker with a stub D1: no session
is refused and a foreign origin gets no allow-origin header; an empty trail reads back empty and writes
nothing; a plan appends exactly one activity row with the plan action and the plan id, and touches no
approval, no vote and no schema; the client cannot choose its own actor or time; an archived revision is
stored as archived and kept; fifteen refusals each naming its field and writing nothing; invalid JSON is
refused.

The rest of the suite was run as well: see the report for the count. The two failures recorded against
5.162.36 are unchanged and are not this release - `test-v520.mjs` (a JSON import attribute this Node
refuses) and `test-v527.mjs` (inside `src/cloud-sync.js`).

## Not run, and why

The Worker runtime, real D1 and a live auditor session: the routes are exercised through the real handlers
with a stub database, which is the strongest check available without deploying. The plan panel was
rendered in headless Chrome against a stubbed API to prove it draws. Nothing is deployed by this release.

## Numbering

5.162.37 on the live line. The desktop and Android lines are unaffected.
