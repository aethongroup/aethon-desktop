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
