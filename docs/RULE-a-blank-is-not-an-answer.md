# A blank is not an answer, and green is not all clear

THE RULE, ONCE. A check that could not look must say so in the same breath as it reports. A missing line, an empty
list, a zero, a skipped step, a cancelled measurement and a blank summary all render as the same thing to the next
reader - nothing to report - and that is the one reading they must never be given. If the instrument could not look,
the output says COULD-NOT-RUN and names what it could not read. If it looked and found nothing, the output says that
it looked and found nothing. Green never means "all clear" unless the run also states what it measured.

WHERE IT IS ALREADY SAID, in this repository, in nine places and nine sentences. Each of those now points here, so
the rule has one home and the incidents keep their own record:

- `.github/workflows/feed-freshness.yml` - a gap "reads exactly like 'nothing to do'".
- `.github/workflows/hygiene-full.yml` - "green never reads as all clear"; the count stays in the line.
- `.github/workflows/android-migration-gate.yml` - "A migration that reports keys=0, or never reports at all, fails".
- `.github/workflows/almahdy-android.yml` - "SKIPPED - which reads as a green tick in the run list over a version
  that was never published"; and "a heading that reads like a pass, which is worse than saying nothing".
- `.github/workflows/apk-self-update.yml` - how a gap reads as green.
- `.github/workflows/android-offline-frame.yml` - "A cancelled measurement is a gap that reads like" one.
- `.github/workflows/alhayat-room-android-selfupdate.yml` - the instrument could not look, "which is not a pass".
- `.github/workflows/almahdy-gate-store.yml` - "410 is not a pass".

WHY IT KEEPS BEING LEARNED AGAIN. Nine lanes paid for this separately because each found it in its own output and
wrote it down where it happened. The fix is not a tenth sentence; it is this file, and the pointers beneath the nine.
When a new case appears, add the pointer, not the paragraph.

## The other half: a notifier must never be the thing that stops telling you

Written after 2026-12-27, when following the first half of this rule produced the opposite failure.

The hygiene gate's receipt to issue #4032 had been posting 154 comments that promised "each row below names the file
and the line a check printed when it refused" and carried none, because it read three files no step wrote. The fix
was a guard: refuse to post when all three are empty. That guard obeyed "a blank is not an answer" exactly, and it
was still wrong. From the moment it landed, every red posted nothing at all - two runs went unreported - because on a
notifier the blank WAS the alarm: a receipt going silent is the only way a person learns that a red happened, and a
silent receipt tells them nothing happened.

So the rule has two halves and they are not the same rule:

- A CHECK that could not look must say so in the same breath as it reports. It fails closed, because a check that
  passes while measuring nothing is the defect this whole file is about.
- A PATH THAT EXISTS TO TELL A PERSON SOMETHING must never be the thing that stops telling them. It degrades out
  loud: it posts what it has, and when it has no rows it posts a row saying it could not read them. The fallback
  sentence is the alarm, not a blank.

A gate fails closed. A notifier degrades out loud. Before adding a guard to something, ask which of the two it is.

## The third case: a catch-all is not a route

Written 2026-12-28, when the fleet was asked a question it had never been asked: what does each site answer for a
path that cannot exist?

A site whose fallback serves its own shell answers 200 to anything - `/nope.json`, `/missing/app.js`, `/api/nope`.
Every caller that checks the status sees a hit, and every caller that parses the body gets a page it cannot read.
The reader cannot tell "no such route" from "the site is up". That is this file's defect moved from a report into
HTTP, and it is worse in one place: a blank at least looks like nothing, and a 200 looks like an answer.

THE RULE. A site must answer a path that cannot exist with data - a JSON body under a 404 - and never with its own
shell page at 200. A 404 that carries the shell is honest about the status and still wrong for a program; it is
named here, not counted as a pass.

THE INSTRUMENTS, two, and they answer different questions:

- `tools/release/assert-not-found-contract.mjs` asks ONE deployment, with `--base`, and exits 1 on a host that
  answers the shell. It has a self-test with two local hosts, one of each shape, because a check that cannot fail
  on demand is not a gate.
- `tools/ci/catchall-audit.py` asks the WHOLE FLEET, four impossible paths and one identity document per host, and
  prints one class per host. This is the sweep; the gate above is what a single deploy runs before it is called done.

THE CLASSES, and which of them is a red:

- `DATA` - 404/410 with a non-HTML body. The contract holds.
- `SHELL-AT-200` - the missing path answered 200 with the site's own page. A miss shaped like a hit. RED.
- `HTML-404` - honest status, a page where a program asked for JSON. Named, not red.
- `AUTH-BEFORE-ROUTE` - a 401/403 that names itself; the route table sits behind an auth wall. Not a swallow.
- `UNREAD` - the probe could not complete. Says so rather than counting as a pass.

MEASURED 2026-12-28 20:48 EET, 21 hosts, four impossible paths and one identity document each, by
`python3 tools/ci/catchall-audit.py`. The class names below are that tool's own: `CONTRACT-HELD` is the contract
holding, `HTML-404` is an honest status with a page where data was asked, `FALLBACK-SWALLOWED` is the shell served at
200 for a path that cannot exist - the red - and `NO-IDENTITY` is a host with no identity document to read.

| host | product | class | what it answered |
| --- | --- | --- | --- |
| ident-web.pages.dev | IDENT | CONTRACT-HELD | 404 + JSON on 4 of 4 |
| datum-tv.pages.dev | DATUM TV | CONTRACT-HELD | 404 + JSON on 4 of 4 |
| cortex-datum.pages.dev | CORTEX | CONTRACT-HELD | 404 + JSON on 4 of 4 |
| aethon-dl.aethongroup.workers.dev | the router | CONTRACT-HELD | 404 + JSON on 4 of 4 |
| datum-dl.aethongroup.workers.dev | the router | CONTRACT-HELD | 404 + JSON on 4 of 4 |
| alhayat-room.aethongroup.workers.dev | AL-HAYAT ROOM | CONTRACT-HELD | 404, plain or empty body |
| sentrix.aethongroup.workers.dev | IDENT console | CONTRACT-HELD, NO-IDENTITY | 404 + JSON on 4 of 4; no `/version.json` - the console publishes a meta build tag instead, recorded in `apk-behind-sites.tsv` |
| datum-hub-4o8.pages.dev | DATUM hub | FALLBACK-SWALLOWED | shell at 200 on 2 of 4 |
| maktab-library.pages.dev | Maktab Library | FALLBACK-SWALLOWED | shell at 200 on 4 of 4 |
| alroom.pages.dev | AL-HAYAT ROOM page | FALLBACK-SWALLOWED | shell at 200 on 1 of 4 |
| datum-dl.pages.dev | the download door | HTML-404 | 404 + HTML on 4 of 4 |
| aethonforge.pages.dev | FORGE | HTML-404 | 404 + HTML on 4 of 4 |
| datumhq.pages.dev | DATUM HQ | HTML-404 | 404 + HTML on 4 of 4 |
| nur-bpc.pages.dev | NUR | HTML-404 | 404 + HTML on 4 of 4 |
| alhayat-789.pages.dev | AL-HAYAT | HTML-404 | 404 + HTML on 4 of 4 |
| almahdy-store.pages.dev | ALMAHDY | HTML-404 | 404 + HTML on 3; `/api/nope` behind auth |
| almahdy-store-gate.pages.dev | ALMAHDY gate | HTML-404 | 404 + HTML on 3; `/api/nope` behind auth |
| lucid-aethon.pages.dev | LUCID | HTML-404 | 404 + HTML on 3; `/api/nope` 404 JSON |
| prism-axd.pages.dev | PRISM | HTML-404 | 404 + HTML on 3; `/api/nope` 404 JSON |
| aethon-eon.pages.dev | EON | HTML-404 | 404 + HTML on 3; `/api/nope` 404 JSON |
| orion-2t5.pages.dev | ORION / ORBIT | HTML-404 | 404 + HTML on 3; `/api/nope` 404 JSON |

Seven hosts hold the contract, three swallow the fallback, eleven are honest about the status and still answer a page
where a program asked for data.

What moved since the 12:08 read, all of it measured rather than reported: IDENT and DATUM TV went from
`SHELL-AT-200` to `CONTRACT-HELD`, CORTEX and both routers held. HUB is still a red and its handler is in
aethongroup/datum-hub (main `b26a9ebd`, and the branch the pin names as `722c6c63`) with the page deploying from
aethon-desktop main `3d0c27dc5f`; the row above is what the host answered at 20:48, before that deploy landed.
AL-HAYAT ROOM's page appears in this table for the first time and is a red: its handler is in the alhayat-handout
tree and ships with the next deploy of that site. Maktab Library is open and is not a lane's to fix from here - its
repository is the estate's only private one and its Pages project sits on a Cloudflare account whose token answers
403 code 10000.

The class nobody was catching is `FALLBACK-SWALLOWED`: a status check cannot see it, because the status is the thing
that lies.

## A withdrawn address on a pages.dev hostname cannot be purged, so it ages out and that is the whole plan

Written 2026-12-28, when the fleet tried to clear the edge copies of the retired `/sha256/<product>/<os>` addresses
and found there was nothing to call.

There is no purge on a pages.dev hostname: it lives in Cloudflare's own zone and not in any zone this account owns -
a working API token verifies as active and `/zones` answers success with an empty list - so there is no `zone_id` to
send a purge to. A withdrawn address is cleared by ageing out and by nothing else we can do; a custom domain on a
zone we own would be purgeable, but it would not touch these addresses. The reasoning behind the digest-addressed
key is at `tools/release/derive-downloads.mjs:6684` and `:8586` and `tools/release/assert-router-shapes.mjs:374`,
and this paragraph exists so the next person does not go looking for a purge that cannot exist.

Measured the same day, so the shape is on record with the rule: `/sha256/alhayat/windows` unbusted answered 200 with
`cf-cache-status: HIT` and an age of 484,548 s while the same address with a cache-buster answered 404 from the
origin; `/sha256/eon/android/de3894cdfd...` answered 200, which is the address shape that does work. The count of
such copies fell 25 to 20 in eight hours, and the ones left are the oldest, so this is a decay and not an incident.

## A red is two facts, and every list that counts reds must say which one it is counting

Written 2026-12-28, after a run that had been refused for never attempting a generation sat in the run list looking
exactly like a generation that failed.

A red about work has two parts: whether the work was attempted, and whether the attempt succeeded. Those are
different facts, and a list that merges them makes the next reader treat a historical refusal as a live problem - so
the red teaches people to ignore reds, which is the same end state as having no list at all.

So any list, digest or receipt that counts failures says which of the two it is counting, and a run that never
attempted the work is named as REFUSED rather than counted as FAILED. Where the producer can say it itself, it does:
`downloads-page.yml`'s refusal prints `VERDICT: REFUSED-NO-GENERATION` and the run's title says whether that run
could generate at all (a schedule does; a dispatch with `writer=1` does; every other arrival marks and returns).
Where it cannot, the reader infers it from the failing step - and says so, rather than assuming.

The same rule for a title: a run title that says what the run did must be true for every event that reaches it. The
first draft of that title called every non-writer run "generates nothing", which would have been a lie about the
clock run, because a schedule does generate. A label that is wrong for one case is worse than no label, because it is
believed.
