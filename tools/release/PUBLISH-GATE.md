# One publisher, and what it refuses

`publish-gate.sh` is the only thing in this repository that may set `--draft=false`.

Publishing is not a step; it is a permission. Until this gate existed every leg held it: each lane waited
for its siblings inside its own job and then published, so the first leg to finish made the release visible
to everyone. Two shapes came out of that.

- 10 December: `lucid-desktop-v1.10.5` went public carrying the dmgs only, while every Windows run that day
  was failing. Windows kept serving 1.9.97 from an earlier release for a day.
- 17 December: `lucid-desktop-v1.10.72` was published by two separate legs in the same hour. Both were right
  about their own asset and neither could see the whole release.

Neither was a mistake by a person. Each leg's check was true and the check was local.

## What it asserts, in order

1. the tag exists and is still a draft - a published release is not ours to touch
2. every expected container has its artifact in the release
3. every container's `build-identity-<container>.json` is in the release
4. that file's `version` is the version the release publishes under
5. its `container` is the container it sits under
6. every container names the same `build` and the same `source_commit`

Only then `--draft=false`, and then it reads the release back and refuses to claim a publish it cannot see.

## The rule the refusals keep

Every refusal leaves the release a **draft**. A draft is invisible; a half-served release is not. So the
gate fails in the safe direction, and `COULD-NOT-RUN` (exit 3) is kept separate from `REFUSED` (exit 1):
a release it could not read is not a release it found wrong.

`publish-gate.test.sh` proves it against a fake `gh`: a clean pass, a publish, a missing artifact, an
identity from the previous version, two legs from different builds, and an already-public release. The
fixture earned its place twice before this landed - it caught `// ""` turning a published release's `false`
into "cannot tell", and a readback that depended on `gh --jq` and so reported a publish it had not
verified.

## Adding a lane

Write the expectations file (one entry per container: `container`, optional `identity_container`, `asset`,
`identity`) and call the gate from ONE job that runs after every leg. Do not add a second caller that runs
per leg - that is the shape this replaces.

## The mac exception, and what has to be true before it applies

Every-leg is the rule: a release goes public when every platform its family builds for is on it, or it does
not go public at all. There is one narrow exception, and it exists because a surface nobody can build
should not hold the three he actually runs.

**mac may be absent, and only mac.** Windows, Linux or Android missing is a hard refusal, always.

**And only on the leg's own record.** `publish-gate.sh --mac-not-acquired RUN_ID` makes the gate read that
run's own jobs and annotations rather than trusting the dispatch to describe itself. It publishes with mac
absent only when every mac job in that run is `cancelled` with `started_at: null` *and* its annotation says
the runner was never acquired ("The job was not acquired by Runner of type hosted even after multiple
attempts"). Anything else refuses:

- a mac leg that RAN and failed is a defect in the build, and a runner the job never got excuses a missing runner, not
  a broken build;
- a mac job that is merely `cancelled` with no such annotation could be a concurrency cancel, so it refuses;
- a record that cannot be read is COULD-NOT-RUN, and nothing is published.

**The product comes from the artifact, never from a declaration.** `unblock-gate.sh` reads it from the release
tag (`lucid-desktop-v1.10.179` names `lucid`) and cross-checks it against the asset names: an installer whose
name does not start with the product, or a caller-declared product that contradicts the tag, is refused. A
field a caller has to remember is a field that goes missing - on 2026-12-27 the expectations' product was
missing three times in one night and each time a complete release did not publish.

**And a cut that never had a mac leg is not excused at all.** The record is read, it carries no mac job, and
that is a hole in the dispatch rather than a runner the account refused: the gate refuses it in those words.
Dispatched-and-no-runner is a reason; never-dispatched is a hole. Measured 2026-12-27, when the room's and
LUCID's mac legs were both cancelled by the platform with no runner and the run id in the body was the only
thing that let a later reader tell that apart from a cut that was never asked for mac.

**The release body says so, in one line that names the reason and the run.** On the exception path the gate
writes `macOS: not built - no runner was available for this cut (run RUN_ID: "The job was not acquired by
Runner of type hosted even after multiple attempts")`, quoting the run's own annotation rather than asserting
a cause, and rewrites the body before the flip. "mac is not carried" alone is true and useless to whoever has
to explain the release a week later.

Why it exists, in the words that belong in the rules rather than in a chat: hosted mac runners are blocked
on this public repository - about one mac job in three, intermittent - and shipping Windows and Linux now is worth more than holding
them behind a surface nobody can build. Measured 2026-12-23: LUCID 1.10.139's desktop family was refused by
this gate with "2 of 5 containers did not hold" after the mac leg ended `cancelled` with
`started_at: never` and that annotation, while win and linux both built.
