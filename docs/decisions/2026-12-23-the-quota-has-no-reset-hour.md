# The Workers allowance has no boundary hour

The account's free Workers allowance answers Cloudflare error 1027 when it is spent. Three times now the
recovery has been written down as a time - "until 02:00", "resets at 00:00 UTC", "wait for the reset" - and
the door's own behaviour on 2026-12-22 and 2026-12-23 says there is no such hour.

What was measured, by the lane that probes the AI door hourly and by the room:

| day | shape of the day |
| --- | --- |
| 2026-12-22 | refused until 02:25Z, answered, then refused again for ten hours in the afternoon |
| 2026-12-23 | open from 01:02Z, and 20 hourly probes with no refusal for the rest of the day |

Same fleet, same plan, opposite shapes. A budget that waits for 02:00 is wrong on the first day and wrong
again on the second, and a note that tells the next person to "re-run after the reset" sends them to a clock
that does not exist.

The rule: **the gate is the door's answer, not a clock.** Ask. A refusal is a refusal; an answer is an
answer. Nothing computes a wait, and nothing schedules work for an hour that is supposed to be after a
reset.

That is already how the code behaves - a 1027 or 429 arrives as COULD-NOT-MEASURE and the work proceeds or
stops on its own terms, never on a timer - so what was left was the prose teaching the wrong model. Fixed on
2026-12-23 in:

- `.github/workflows/console-record-drift.yml` - "the daily allowance answers 429 and 1027 until 02:00" now
  says "until it answers again, and there is no boundary hour to wait for".
- `.github/workflows/dl-route-watch.yml` - the cron's own history said the pass was "held for" the 00:00Z
  reset; it was held until the door answered.
- `.github/workflows/dl-worker-push-deploy.yml` - two verdict lines claimed the quota "resets at 00:00 UTC"
  and told the reader to re-run after the reset. They now name the measured shapes and say to ask again.
- `.github/workflows/downloads-page.yml` - the sweep's own note said it was restored "at the reset".

One reset time in this repository is real and stays: GitHub's REST window, whose `x-ratelimit-reset` header
names a time in seconds (`tools/release/derive-downloads.mjs`). That is a server's own statement about its
own window, not a guess about someone else's.
