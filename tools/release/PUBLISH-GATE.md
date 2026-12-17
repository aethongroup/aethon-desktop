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
