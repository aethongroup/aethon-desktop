# How often the downloads-page schedule actually fires

Measured 2026-12-14 06:08Z. Re-measure before re-arguing: the query is at the bottom and costs one API call
per page.

## The numbers

| | |
| --- | --- |
| Sample | every schedule-event run of "Download page and update feeds", 2026-12-11T05:10:04Z to 2026-12-14T02:23:06Z |
| Fires observed | 33 over 69.2 hours |
| Requested by the cron | `*/30 * * * *` asks for 138 fires in that span |
| Delivered | 32, 23% of what the cron asks for |
| Mean gap | 130 minutes |
| Median gap | 91 minutes |
| Gaps over 60 minutes | 29 of 32 |
| Longest gap | 876 minutes (14.6 hours) |

The cron is registered and does fire: the first run after the 2026-12-13 pause was lifted is
2026-12-14T02:23:06Z, success, run 49198036723. The workflow's state is `active`, and the file on the
default branch is the one carrying the crons (blob sha `cd8eb9db` at the time of measurement). Nothing is
blocking; GitHub delivers this workflow's schedule at roughly a quarter of its stated rate.

## Why this matters more than a missing run

"The sweep will pick it up" has been untrue at the cadence anyone assumed. A page whose freshness depends
on this cron is up to ~2 hours stale in the ordinary case and 14.6 hours stale in the observed worst case,
which is the mechanism behind the page standing stale on 2026-12-10 and the feed going stale on 2026-12-13.
It is not a regression and no commit caused it.

## What follows

1. Drive the sweep from a schedule that demonstrably lands on time, and keep `*/30 * * * *` as a backstop.
2. Label every freshness claim with the measured cadence, not the requested one. The 180-minute source-age
   refusal in tools/release/route-freshness.py is set from the cron expression today; it should be set from
   this measurement, or it will keep calling a normal gap a could-not-run.
3. Treat any other workflow in this fleet whose correctness depends on its cron firing on time as suspect
   until measured the same way.

## The runs

| created | conclusion | id |
| --- | --- | --- |
| 2026-12-11T05:10:04Z | failure | 48718606255 |
| 2026-12-11T05:15:47Z | failure | 48719343313 |
| 2026-12-11T07:08:28Z | success | 48733879047 |
| 2026-12-11T09:24:21Z | success | 48753765600 |
| 2026-12-11T11:07:06Z | failure | 48770047408 |
| 2026-12-11T12:55:31Z | failure | 48786963812 |
| 2026-12-11T14:44:51Z | failure | 48805689280 |
| 2026-12-11T16:27:48Z | failure | 48825217968 |
| 2026-12-11T17:59:13Z | failure | 48842277750 |
| 2026-12-11T19:19:02Z | failure | 48856868483 |
| 2026-12-11T20:45:59Z | failure | 48872228148 |
| 2026-12-11T21:58:51Z | failure | 48884501032 |
| 2026-12-11T23:07:23Z | failure | 48895104246 |
| 2026-12-12T00:25:07Z | failure | 48905582704 |
| 2026-12-12T02:13:42Z | failure | 48917857427 |
| 2026-12-12T03:57:51Z | success | 48928041918 |
| 2026-12-12T04:59:52Z | success | 48933756533 |
| 2026-12-12T05:21:49Z | success | 48935796678 |
| 2026-12-12T06:51:56Z | success | 48943843578 |
| 2026-12-12T08:42:05Z | success | 48953652357 |
| 2026-12-12T10:13:10Z | failure | 48961917767 |
| 2026-12-12T11:34:52Z | failure | 48969362880 |
| 2026-12-12T13:00:05Z | failure | 48977172904 |
| 2026-12-12T14:44:17Z | cancelled | 48987149580 |
| 2026-12-12T15:55:04Z | failure | 48994299255 |
| 2026-12-13T02:17:40Z | failure | 49055579032 |
| 2026-12-13T04:16:10Z | success | 49065739311 |
| 2026-12-13T05:41:18Z | success | 49072858197 |
| 2026-12-13T06:39:51Z | cancelled | 49077778151 |
| 2026-12-13T08:56:06Z | cancelled | 49089782856 |
| 2026-12-13T10:26:22Z | success | 49098205812 |
| 2026-12-13T11:46:58Z | failure | 49105652515 |
| 2026-12-14T02:23:06Z | success | 49198036723 |

## Re-measure

    gh api 'repos/aethongroup/aethon-desktop/actions/runs?event=schedule&per_page=100' --paginate \
      -q '.workflow_runs[] | select(.name=="Download page and update feeds") | "\(.created_at) \(.conclusion) \(.id)"'

Then recompute the gaps; do not compare a fresh number against these without re-reading the sample window,
because a quiet night and a busy one are different windows.
