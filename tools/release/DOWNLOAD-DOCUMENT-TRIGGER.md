# The download document: what triggers it, what does not, and the one item still open

Written 2026-12-25, after three products in one day were found serving routes from a document older than
their own releases: ORION android 0.6.36 (published 10:40:03Z, document 10:26:31Z), LUCID (routes 45 minutes
behind), alhayat-room (1.5.183 on three platforms while /latest redirected to 1.5.219).

## What was measured, not assumed

- **The release trigger works.** `downloads-page.yml` has `on: release: [published]`, and ORION's release at
  10:40:03Z produced three generation runs at 10:40:04Z. LUCID's android publish dispatched a rebuild five
  seconds after the release went public. alhayat-room's publisher is a caller of the shared
  `desktop-release.yml`, which asks for a rebuild.
- **Releases created with `GITHUB_TOKEN` cannot fire it.** GitHub does not create a workflow run for an event
  a workflow raised with the default token. Of the 184 workflows that create or upload release assets, 12 ask
  the feed to rebuild, 94 name `RELEASE_TOKEN` somewhere, 20 name only `GITHUB_TOKEN`, and 70 name neither.
  The twenty are a real gap and a token swap fixes each of them; they are not what held any of the three
  products measured above.
- **So the failure is not the trigger. It is the generation landing.** Runs queue, arrivals take the single
  pending slot and cancel the arrival that held it, and a run can conclude success without the document being
  rewritten. Measured on 2026-12-25: 6 successes, 3 cancellations and 8 unfinished generations in one window,
  with the document unchanged throughout.

## What is in place now

- `downloads-page.yml` verdict job: the document's own `generated` stamp is compared with the run's start. A
  deploy that succeeded while the document predates the run fails, naming both stamps; a run that deployed
  nothing says so; an unreadable run start, document or stamp is COULD-NOT-MEASURE and claims nothing. The
  run's start is used rather than a second reading after the deploy, deliberately: one fewer value that can
  itself be stale.
- `generation-queue.py` rule 1b: an arrival that finds a newer run still waiting stops and names it, instead
  of taking the pending slot and cancelling it. Self-test 24 cases.

## The item still open, and the condition that makes it acceptable

**A pending generation is never lost.** No rule inside a job can promise that, because the cancellation
happens at the workflow's concurrency layer before any job starts. The mechanism that can hold it is a single
generation triggered by releases only, with no concurrency group, relying on the deploy's own serialisation
(`edge-deploy`, `deploy-datumhq`).

It is acceptable only if it delivers: **a release produces a regenerated document within one minute, proved
twice, on two different products, with no timer involved.** If it cannot do that, the concurrency group stays
and the weaker guarantee is what we have: the newest arrival always generates, and a product whose newest
arrival dies waits for the next one.

Do not replace the queue with a redesign that has not met that condition.
