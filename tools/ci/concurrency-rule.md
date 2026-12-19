# Concurrency and cadence: one rule per workflow

Written 2026-12-15 after the runner pool saturated: forty-odd `downloads-page` runs queued at once,
seventeen `Hygiene checks` behind each other, eleven `Pins follow the releases` cancelled, all inside
seventy minutes, while three lanes pushed. The pool has a hard ceiling; the workflows did not.

## The rule

1. **Every workflow declares a concurrency group.** `group: ${{ github.workflow }}-${{ github.ref }}`
   unless the workflow already has a more specific group (a publish keyed by the release tag, for
   instance). A workflow with no group can stack one run behind another with nothing to stop it.

2. **A workflow that is not a publish sets `cancel-in-progress: true`.** A new push supersedes its own
   predecessor. Two runs of a check on trees ten minutes apart are one run and one wasted pool slot, and
   the older one's answer is about a tree nobody will ship.

3. **A publish keeps `cancel-in-progress: false` against the thing it publishes to, and may supersede a
   duplicate build of the same version.** Publishes never cancel each other: a cancelled deploy that never
   re-runs leaves the tree ahead of the site. This is why `downloads-page`, `dl-worker-deploy` and
   `dl-worker-push-deploy` keep `false`, and it is the only reason to. A release build is the exception,
   and the exception is exact: a superseded build publishes nothing, because the tag and the release are
   created only in finalize, so superseding a same-version build while it is still building costs one
   cancelled run and saves a full three-leg build that would have lost at the tag guard. That is why the
   six desktop release workflows key their group on the version with `cancel-in-progress: true` - and the
   group key has to be one a second arrival can join, or the setting never fires. Until 2026-12-17 those
   six keyed on the run id, so it never fired: Al-Hayat Room 1.5.25 was cut twice, both runs built all
   three legs and published, and the second died at finalize against a tag the first had made.

4. **A schedule may not be shorter than the thing it watches.** A feed that changes on releases does not
   need a watcher every fifteen minutes; a nightly sweep does not need a second copy in another file.
   Two workflows watching the same thing is a defect, not redundancy: one of them dispatches the other.

5. **A check that fires on every push in a repo receiving many pushes an hour is either path-scoped or
   moved to a scheduled run.** A hygiene check that runs on every push here is nine runs nobody reads.

## How to check a workflow

    python3 tools/ci/concurrency-audit.py            # the table and the count
    python3 tools/ci/concurrency-audit.py --strict   # exit 1 if any non-publish workflow breaks rule 2

The audit classifies by what the workflow does, not by its name: a workflow whose jobs write to a live
host, upload release assets or deploy is a publish; everything else is a check. When the classification
is wrong for a workflow, the fix is a line in the audit's `PUBLISH` set with the reason, not a silent
exception in the workflow.

6. **A family name is a hint for ordering work, never a fact about a file.** Three times on 2026-12-15 a prefix was
   mistaken for a classification: a PUBLISH set of bare file names read another repository's deploy as a check, a
   regex over `gh release create` called nineteen real publishers checks and four checks publishers, and a family
   batch gave a workflow a group it had deliberately not declared. Plan a sweep from the coarse reading, execute it
   from a per-file check, and say which one produced each line.

## A group belongs on the job that writes, and on no other job

Added 2026-12-19, after a family release lost a leg on every dispatch for a day.

The rule above is about workflows. This one is about jobs inside them, and it is the same mistake one
level down: a group that exists to protect a write had been put on every job that might have written,
rather than on the one that does.

LUCID's three desktop legs each appended the same provenance line to the release body, so each carried
`concurrency: group: release-body-lucid`. GitHub keeps one running and one pending job per group, and a
full-family dispatch starts three legs at once - so the third was cancelled at the second it was created,
with zero steps, no runner and no annotation. `lucid-desktop-v1.10.78` and `-v1.10.79` each lost the linux
leg that way and each built on a re-run once the other legs had finished. A release path that loses a leg
on every dispatch and depends on someone noticing the red is not a release path.

The line was identical on all three legs - one run id, one sha - so one writer is the same guarantee
without the race. The write moved to the publisher job in `lucid-desktop-release.yml`, which already needs
every leg and is the only job that publishes, and that job now holds the group alone. The legs write
nothing to the body and hold no group.

  When a group appears on more than one job, ask what it protects and whether every member performs that
  write. A member that does not is a job being cancelled for someone else's protection. Where several jobs
  contribute to one artifact, they publish their parts and one later job composes and writes.

CORTEX has the same group name across two legs and is NOT the same case: its legs write different sections
(`body2.md`, `body.md`) and nothing runs after both of them, so its fix is a composer, not a move. See the
gate-lessons entry for the prerequisites.
