# What the download worker's request rate actually measures

The `aethon-dl` worker's hourly request count is quoted whenever someone wonders whether downloads are
healthy. **It is mostly our own CI polling the feed, not people downloading.** A drop in it is not a
drop in demand, and reading it as one is the mistake this page exists to prevent.

## Measured 2026-12-10, 07:00Z to 09:12Z

| hour (UTC) | requests to `aethon-dl` | errors |
|---|---|---|
| 07:00 | 1,922 | 0 |
| 08:00 | 1,556 | 0 |
| 09:00-09:12 | 75 | 0 |

**1,396** of those requests were `GET /versions.json` on `datum-dl.pages.dev` - the feed every workflow
reads to decide whether anything moved. In the same window the repository produced **735 workflow runs**.
When the pushes stopped around 09:11Z, the rate fell from about 1,800 an hour to about 75.

So the number tracks how busy the repository is, not how many people are downloading. Both halves of
that are worth knowing: the worker is cheap, and the traffic it serves is ours.

## How this was measured, so it can be repeated

- Cloudflare GraphQL Analytics: `workersInvocationsAdaptive` filtered to `scriptName: "aethon-dl"`,
  summed into hours; and `httpRequestsAdaptiveGroups` with `clientRequestPath_like: "%versions%"` for the
  path breakdown. Window `2026-12-10T07:00:00Z` to `2026-12-10T09:12:00Z`.
- GitHub Actions API: `GET /repos/aethongroup/aethon-desktop/actions/runs?created=>=2026-12-10T07:39:39Z`
  for the run count in the same window.

## What this page does not claim

- **No unique-visitor number.** These are request counts; one CI job makes several, and one person
  downloading makes one or two.
- **No 24-hour baseline is restated here.** An earlier figure of 9,397 was quoted in conversation without
  its window or method, so it is not repeated as if it were measured the same way. Re-measure before
  comparing against it.
- The split between our CI and everyone else is inferred from the path and the timing, not from a field
  that labels a request's origin. A request with no user-agent is indistinguishable from a workflow's.

## What is still walking the router, counted 2026-12-12

The account's Workers Free plan allows 100,000 requests a day, shared by every Worker and every Pages
Function, and it returned Error 1027 on both Worker hosts on the afternoon of 2026-12-12 while static
documents on the same hosts answered in 0.19 s. Static asset requests are free; anything that runs
Worker code is not. So the question is not "how much traffic does the site get" but "which checks run
Worker code, and how often".

Counted from the workflows and the scripts they call, with the multiplier named:

| workflow | fires | requests that run Worker code, per run | where the multiplier comes from |
|---|---|---|---|
| `feed-freshness.yml` (`Update feeds stay fresh`) | `*/15`, 96 a day at most | 188 | `edge-route-audit.mjs` walks all 94 routes on both hosts |
| `door-reconcile.yml` | hourly, 24 a day | 188 | `door-reconcile.mjs` reads `/latest` on the router and on the Pages door for each of 94 routes |
| `dl-worker-deploy.yml` | on dispatch | ~200-280 | `dl-latest-parity.py` reads `/latest` and `/version` per row |
| `downloads-page.yml` | on push and on dispatch | ~91 | `derive-downloads.mjs --check-links` fetches every row through the proxy (59 links) and hashes 3.13 GB, plus ~32 reads from `check-download-links.py` |
| `installer-sweep.yml` | daily | ~2 per product | one feed read and one installer download per product |
| `dl-route-watch.yml` | on push | 1-2 | it reads `/versions.json` once (a static file, free) and then works from local copies |

Measured over the 24 hours to 2026-12-12T15:40Z: 400 workflow runs, of which 275 were push-triggered,
82 dispatch, 20 release, 15 workflow_run and only 8 schedule fires. The repository's own activity, not
its clocks, is what drives the number: every push starts dozens of workflows.

That sample puts the counted walkers at roughly **6,600 requests** for the day, and at roughly
**25,000** on a day when every cron fires at its full cadence. **It does not account for 100,000.** The
missing instrument is Cloudflare's own per-script analytics (`workersInvocationsAdaptive`, the query
above); the CI token carries zone read but its zone list is empty, so the only token the fleet holds
cannot read the account's Workers usage at all. Until someone reads that number from the dashboard, any
total here is a floor and not a measurement, and this page should be read that way.

Two cuts made on 2026-12-12, both of them duplication rather than coverage:

- `door-reconcile.yml` hourly to every six hours. Every publisher already runs `door-reconcile.mjs --fix`
  as its last job, and `feed-freshness.yml` walks the same routes every fifteen minutes; this workflow
  is the backstop for publishers not wired yet, and a backstop does not need to run first.
- The edge walk inside `feed-freshness.yml` now runs when the feed it audits has changed, or when the
  last walk is more than two hours old. The staleness bound is the point: a router that breaks while the
  feed stands still is exactly what that audit exists to see, so "nothing changed" can never mean "skip
  for good". A skipped run prints its own sentence, and a skip is not a pass.
