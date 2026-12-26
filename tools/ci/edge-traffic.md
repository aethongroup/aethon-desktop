# What our own edge sees

Read at 2026-12-26T05:24:09Z over 2026-12-25T05:24:09Z .. 2026-12-26T05:24:09Z (24 hours). Written by `tools/ci/edge-traffic.mjs`, committed by the workflow of the same name so that reading it needs no token.

## What this page cannot see

A 429 served by the `*.workers.dev` edge **before** a Worker is invoked is in neither table below: `workers.dev` is not a zone, so it is not in the zone request counts, and a request refused at the edge is not an invocation, so it is not in the Workers counts. A `1027` on a `workers.dev` host is absent from this page by construction, not because it did not happen. Naming which client caused one needs the Worker to write its own Analytics Engine datapoint, or a Logpush job; neither exists for these hosts today.

## The zone half is deliberately not read

This page reads the account's Workers analytics, which answered the question it was built for. It does not read per-zone request counts: that needs `CF_API_TOKEN` widened to zone analytics, and on 2026-12-22 that was considered and declined - a wider token is a cost with no decision hanging on it, since the Workers dataset already names the volume. If a later question needs the zone half, the widening is a decision to take deliberately, not a gap to patch quietly.

## COULD-NOT-RUN

Datasets this run tried to read and could not. Each one is named, and none of them is reported as zero:

- the run list for site-datum (HTTP 404 on page 1)

## Requests per hour, per zone

_Read with the limit above: these are zone numbers only. A 429 refused at the workers.dev edge is not among them._

_No zone was read, and that is a decision rather than a failure - see "The zone half is deliberately not read" above._
## Workers invocations, by script, per hour

_Read with the same limit: a request the edge refused never became an invocation, so it is not counted here either._

| script | requests (24h) | errors |
| --- | ---: | ---: |
| `aethon-dl` | 74,811 | 0 |
| `sentrix` | 4,172 | 0 |
| `alhayat-room` | 3,617 | 0 |
| `majlis-rooms-live` | 324 | 0 |
| `datum-dl` | 192 | 0 |
| `alhayat-bridge` | 128 | 0 |
| `datum-tr` | 117 | 0 |
| `cortex-cloud-api` | 95 | 0 |
| `aethon-api` | 4 | 0 |

## Which of our workflows made the runs

Runs, not requests: a run that asks one host ten times counts once. This names the lane that is asking; it does not measure what it asks for.

A count marked `+` means the run list could not be paged to the end of the window, so it is a floor and not a total. Unmarked counts are complete.

| repo | runs in 24h | runs in the last hour | most runs in 24h |
| --- | ---: | ---: | --- |
| aethon-desktop | 1000+ | 82+ | Surface record (85); Pins follow the releases (81); Every workflow can run (54) |
| eon | 19 | 1 | asset shrink (5); Hygiene (4); The app carries what the site carries (4) |
| orion-web | 130 | 1 | The brand list is the same in both repositories (38); ORBIT site deploy (35); The deployment audit, from the committed tree (23) |

Runs in the last hour, by workflow (where a workflow is responsible for most of a repository's traffic, this is the line that names it):

- **aethon-desktop**: Surface record (5), Hygiene checks (5), .github/workflows/main-rewrite-guard.yml (5), Every workflow can run (5), The push that just landed did not remove what main's table carries (5), LUCID web deploy - the site is the tree, and the tree is the site (4), Release tools guard (3), i18n route fill - one slice on a runner, with its spend recorded (3), Every container that writes an identity document still delivers it (3), Record fold (2)
- **eon**: asset shrink (1)
- **orion-web**: The deployment audit, from the committed tree (1)

