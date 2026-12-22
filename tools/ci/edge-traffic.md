# What our own edge sees

Read at 2026-12-22T14:13:05Z over 2026-12-21T14:13:05Z .. 2026-12-22T14:13:05Z (24 hours). Written by `tools/ci/edge-traffic.mjs`, committed by the workflow of the same name so that reading it needs no token.

## What this page cannot see

A 429 served by the `*.workers.dev` edge **before** a Worker is invoked is in neither table below: `workers.dev` is not a zone, so it is not in the zone request counts, and a request refused at the edge is not an invocation, so it is not in the Workers counts. A `1027` on a `workers.dev` host is absent from this page by construction, not because it did not happen. Naming which client caused one needs the Worker to write its own Analytics Engine datapoint, or a Logpush job; neither exists for these hosts today.

## COULD-NOT-RUN

- the run list for site-datum (HTTP 404)

## Requests per hour, per zone

_Read with the limit above: these are zone numbers only. A 429 refused at the workers.dev edge is not among them._

_no zone was read_
## Workers invocations, by script, per hour

_Read with the same limit: a request the edge refused never became an invocation, so it is not counted here either._

| script | requests (24h) | errors |
| --- | ---: | ---: |
| `aethon-dl` | 110,670 | 0 |
| `sentrix` | 5,623 | 0 |
| `alhayat-room` | 2,100 | 0 |
| `majlis-rooms-live` | 999 | 0 |
| `datum-tr` | 639 | 0 |
| `datum-dl` | 410 | 0 |
| `cortex-cloud-api` | 95 | 0 |
| `alhayat-bridge` | 47 | 0 |
| `forge-publish` | 3 | 0 |

## Which of our workflows made the runs

Runs, not requests: a run that asks one host ten times counts once. This names the lane that is asking; it does not measure what it asks for.

| repo | runs in 24h | runs in the last hour | most runs in 24h |
| --- | ---: | ---: | --- |
| aethon-desktop | 100+ | 100 | .github/workflows/main-rewrite-guard.yml (16); Every workflow can run (16); Hygiene checks (15) |
| eon | 67+ | 0 | The app carries what the site carries (18); site deploy (18); Tree check (17) |
| orion-web | 100+ | 5 | ORBIT site deploy (27); The brand list is the same in both repositories (26); The language worker's own tests, run from the repository (18) |

Runs in the last hour, by workflow (where a workflow is responsible for most of a repository's traffic, this is the line that names it):

- **aethon-desktop**: .github/workflows/main-rewrite-guard.yml (16), Every workflow can run (16), Hygiene checks (15), Al-Hayat room web deploy (9), LUCID web deploy - the site is the tree, and the tree is the site (3), Desktop assemble smoke (3), Pins follow the releases (3), LUCID gate tests (2), Build id invariant (2), What our own edge sees (2)
- **orion-web**: The deployment audit, from the committed tree (1), ORBIT site deploy (1), The brand list is the same in both repositories (1), Every API path the page calls has a handler in this tree (1), The language worker's own tests, run from the repository (1)

