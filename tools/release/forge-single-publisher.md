# FORGE: one publisher, and it should be the one that acts

**A publish nobody can audit is not a publish.** That is the sentence this proposal starts with, and it
is not a tidiness argument. Measured on 2026-12-11 at 03:41Z:

    aethonforge.pages.dev   newest production deployment  2026-12-11T00:31:50Z
                            commit a61374e2  "build: forge-vab8b440 deployed to aethonforge.pages.dev"
                            deployment_trigger: ad_hoc

    aethongroup/forge, forge-ship.yml   last run  2026-12-09T06:09:57Z  dispatch  success
                                        push-started runs: 0

So the live site changed eleven hours after the last recorded ship, and the change came from a
sandbox running scripts/ship.sh by hand. No run, no log, no gate record, nothing that says who did it
or which gates passed. The workflow that exists to run those gates was not involved.

**Publisher of record and publisher that acted are two different things.** Today one of them leaves a
record and the other changes the product. Any rule of the form "a release must have passed its gates"
is therefore true of a path nobody used, and false of the path that shipped.

## What exists now

- `scripts/ship.sh` in the sandbox: the real publisher. Runs the gates, stages, deploys. Used by hand.
- `aethongroup/forge/.github/workflows/forge-ship.yml`: dispatch-only, `deploy` input defaults to
  false, runs the same gates in three invocations so the stamps and the deploy sit on one tree. Its
  own header says why it does not deploy: "two things that can publish the same product are two things
  that can disagree, and tonight showed how long a disagreement takes to find."

That header is right about the hazard and wrong about which side to remove. It kept the publisher with
the record out of the path and left the publisher without one in it.

## What this proposes

1. `forge-ship.yml` becomes the sole publisher: push-triggered on the site tree, with dispatch kept for
   a deliberate cut, and `deploy` no longer an opt-in input on the push path. It already runs the gates
   on a clean runner; this makes that run the thing that ships.
2. The sandbox `scripts/ship.sh` drops to a preview-only build. It keeps the gates and the staging and
   stops at a local preview. It refuses to publish, and says why in one line, so a lane that reaches
   for it learns the rule instead of quietly shipping.

## What it costs

- A push now deploys FORGE, so a red gate means a stale site until it is fixed. That is the honest
  cost of the change and it is visible; the current arrangement hides the same staleness behind a
  publish that leaves no record.
- One more push-triggered deploy in the fleet to keep honest in `deploy-triggers.md`.
- The sandbox path loses its ability to publish in an emergency. That is the point: an emergency
  publish is exactly the publish that must leave a record. If a break-glass route is wanted, it should
  be a dispatch of the same workflow, which leaves the same record.

## What it does not change

Nothing about the product, its URLs, its data or its keys. This is a change to which path is allowed
to write the site, not to what the site is.

## The decision

Approve making `forge-ship.yml` the sole publisher on push and dropping the sandbox `ship.sh` to a
preview-only build. If the answer is no, the fallback is to keep the manual path and accept that
FORGE's live state will keep being set by something with no record; that is a legitimate choice, but
it should be a chosen one, written down, rather than the accident it is now.
