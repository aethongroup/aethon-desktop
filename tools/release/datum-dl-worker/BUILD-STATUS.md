# Show a cut in progress without replacing the published download

The fleet download document keeps its release schema. `buildStatusUrl` names the live companion at
`/build-status.json`; `/versions.json?include=build-status` on either Worker provides the two together.
For a given product and platform, the published side is `state: published` plus `published: <version>`,
`absent`, or `retired`. A separate `building` list can coexist with any published release. It has a
version plus `startedAt` and `expiresAt`, never a download link. A site must check `verified` and expire
notes even if its page is left open. It must never infer building from a gap, a stale release, a queue,
or a product's newer site version. An uncheckable state leaves the old download alone.

## Writer

Use `write-build-lease.mjs begin cut` immediately before the job that actually packages a cut intended
for public release. Give its job `id-token: write` without changing its other permissions (including
at the caller of a reusable job). Pass `DATUM_BUILD_PRODUCT`, `DATUM_BUILD_PLATFORMS` (a comma-separated
list of the files the job actually builds), and `DATUM_BUILD_VERSION` (the build's own resolved version).
Do not instrument readbacks, dispatch guards, dry runs, draft-only builds, queued legs, or candidate tests.
An `always()` step runs `finish cut`. If a packaging job hands off its successful artifact to a separate
job, it may instead stop renewing with `end-phase cut`; the bounded remainder covers a brief handoff
and is never carried forward indefinitely. Rename nothing and do not make a release depend on reporting.

The writer authenticates through the existing GitHub Actions OIDC issuer only, with a distinct audience,
immutable repo/owner binding, main-only claims, and a signed run/retry/check identity. The registry uses
server time on receipt. A heartbeat renews every 40s; a dead job's last lease expires in no more than
125s. An old heartbeat cannot revive an expired or finished lease. The runner cleans up the tracked
child on job end. Three hours is the maximum cut lifetime even if a runner keeps trying to renew it.

## Reader and rollout

`aethon-dl` owns one SQLite Durable Object, with `datum-dl` pointing to the same namespace, so no read
needs to call GitHub or keep a second copy of state. Deploy `aethon-dl` first via the existing router
workflow; its pinned account is where the migration and shared object live. Before enabling the site
renderer, read back the two worker aliases with a cache buster, check that `/build-status.json` returns
`verified: true`, and that `/build-status/write` refuses an unauthenticated request. Do not send a made-up
production lease to test it. Watch the next authorized cut which uses these hooks and compare its build
step, the feed and a real browser page during the build and after finish. Existing jobs started at older
commits cannot register retroactively.

`/build-status.js` is a shared view, not a second source. Add a small hidden element beside an existing
row with `data-datum-build-product`, `data-datum-build-platform`, and optionally
`data-datum-build-published`. It does not change links, labels, release versions or enabled state.
Do not use the legacy short Al-Room handout as the baseline for its richer production handout;
`patch-alroom-build-status.mjs` expects the live/Mac-aware source and refuses other shapes.

Checks: `node --test tools/release/datum-dl-worker/build-status.test.mjs` (Node 22), and
`node tools/release/derive-downloads.mjs --self-test`. The integration test exercises the actual SQL
lease store behind the worker using in-memory SQLite, not synthetic production state. There is still
one rollout obligation: inspect one real, authorized run after deploy and check every surface being claimed.
