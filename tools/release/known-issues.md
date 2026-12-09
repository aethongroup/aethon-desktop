# Known issues

Product defects that are not release blockers. Each one names what was observed, how, and what is
still unknown, so a later cut can pick it up without re-deriving it.

## LUCID on Android: main thread blocks at launch under load

Observed on the google_apis emulator during the 1.9.10 build (run 47615341041 and earlier): the app's
own main thread (the app process, not the WebView renderer) skipped 164 frames - about 2.7 seconds -
right after the WebView process came up, and the input dispatcher timed out waiting 5001ms for a focus
event. The system put "LUCID isn't responding" on screen with Close app and Wait.

Not new in 1.9.10. The control run (47614101019) rebuilt 1.9.8 from its own v67 payload on the same
image and showed the same dialog with 384 skipped frames, so the shipped build blocks worse than the
new one. The dialog appears on some runs and not others for both versions, which is consistent with a
runner under load making an existing startup cost cross the watchdog threshold.

Named (run 47618505504, trace `anr-2-1.txt`): the main thread is parked in
`android.graphics.HardwareRenderer.nSyncAndDrawFrame` - native
`android::android_view_ThreadedRenderer_syncAndDrawFrame` in libhwui, waiting on a condition variable
for the render thread to finish a frame. The Java frames above it are the ordinary draw path
(`ThreadedRenderer.draw` -> `ViewRootImpl.performTraversals` -> `Choreographer`). The thread is
`state=S` with low CPU, so it is waiting, not spinning. The same launch logged `Skipped 514 frames`
(about 8.5s at 60Hz), so the wait is seconds long on an emulator with software GL.

Layer: the Android native shell's rendering pipeline. Not main-process JS and not the renderer's pack
load, which is why the desktop builds do not show it (median time to first body text over CDP:
1.9.8 1697ms, 1.9.10 1747ms, three warm runs each).

Still unknown: whether this is only software-GL emulation or whether the first screen draws something
heavy enough to stall a real phone. Answering it needs a hardware-accelerated device.

Gate: the workflow fails only when two consecutive launches both show the dialog, so a busy runner
cannot block a release and a build that reliably blocks its main thread still cannot ship.

## A deploy from a stale local copy silently reverts production

The datum-dl worker was edited locally from a copy older than what was deployed. Deploying it put an
old `omniverse-v` prefix back as CORTEX's desktop tag family, and `/latest/cortex/windows` went from
serving CORTEX-Setup-5.81.0.exe to resolving an APK-only 4.6.1 tag and answering not_available.

Check: before deploying a worker or a config, read the live version and diff it against the local file.
A hash of the local file proves nothing on its own - the file has to be compared with what is running.

## A route derived from the release feed can name an artifact that is not there

Returning `lucid-android-v1.9.10` to draft left `/version/lucid/android` and `/latest/lucid/android`
still advertising that tag, because the feed cache (600s) outlived the release state. The tag still
exists, but its assets are not publicly downloadable from a draft, so every client that followed the
route got a 404 on the file itself.

Check: after any draft flip, fetch every route for that product and HEAD the URL each one hands out.
Unpublishing is not complete until the feed cache is invalidated in the same operation (bump the cache
key). The reverse case - a published release whose upload has not landed yet - is the same bug, and
publish-last is its upload-shaped twin.

## `?refresh=1` does nothing (fixed 2026-12-06)

The datum-dl worker had no refresh handler, so `?refresh=1` was a no-op and `verify-published.mjs`'s
"warm" step warmed nothing - it read the cache and reported the site. Reading `?refresh=1` as "the
cache was repopulated" was wrong for a whole night of checks.

The worker now honours `?refresh=1` on `/version/...` and `/latest/...`: it skips the 600s feed cache,
repopulates it from GitHub, and answers `cache-control: no-store` so the refresh answer is not itself
stored. Deployed 2026-12-06 as worker version `0e871e18-bbea-44ef-9e58-14a437c5357b`.

A publish or a draft flip no longer needs a deploy to be verifiable: fetch the route with
`?refresh=1`, then fetch the plain route and HEAD what it hands out. The cache key bump is still there
for an emergency. The worker's source now lives in the repo at `tools/release/datum-dl-worker/`,
because a local copy outside it is how production was reverted once already.

## The site's `/dl/<os>` redirect drops the query string, so `?refresh=1` never reaches datum-dl (found 2026-12-07)

`lucid-web/_worker.js`'s `handleDl` answers with a fixed location and no query string, so a
`?refresh=1` appended to a download link is discarded at the redirect. The worker's own refresh
handler is then only reachable by calling datum-dl directly, and every link we hand out carries
the 600 s feed-cache window with no way to bypass it from the link.

Confirm a publish by warming the worker directly and then reading the plain route:

    curl -s 'https://datum-dl.aethongroup.workers.dev/latest/lucid/android?refresh=1' -o /dev/null -w '%{redirect_url}\n'
    curl -s 'https://lucid-aethon.pages.dev/dl/android' -o /dev/null -w '%{redirect_url}\n'

Fixed in the site worker on 2026-12-07 (`33d773b`: `handleDl` forwards `url.search`, with
`tests/lucid-dl-route.mjs` refusing the shape). It rides the next web build; measured live the same
minute, the deployed redirect still dropped the query, so until that build lands warm datum-dl
directly. A stale link is not evidence that a release did not land.

## A workflow that points at a gate in another workflow has no gate

`cortex-desk-581.yml`'s Windows smoke test ends with "UI flows are gated in the linux-ui job on the
same shared code". That job exists in `cortex-desk-511.yml` and `cortex-desk-512.yml` and does not run
as part of the 5.81.0 release, so CORTEX 5.81.0 for Windows shipped with no UI-flow gate at all: only
the window title, the clean close and the payload read-back were checked.

Check: a gate that names a job, a workflow or a script must run in the same workflow run, or its
evidence must be attached to the release. `cortex-desk-582-linux.yml` runs the UI flow itself
(`tools/release/cortex-linux-uitest.js`) so that sentence is true for that release.

## CORTEX on Linux logs one `net::ERR_FILE_NOT_FOUND` while the UI works

Seen in run 47619687207 (first CORTEX Linux build, 5.82.0): the app's own output carries
`Error: net::ERR_FILE_NOT_FOUND` from `SimpleURLLoaderWrapper`, once, about 21 seconds in - after the
language switch and the start menu, around the time Calculator is started. Everything the gate checks
still passed: the shell painted, the title bar and its three controls worked, the language catalogue
listed 98 entries, the registry held 26 apps, the start menu opened with 167 nodes, and Calculator
put real text on screen. The error names no URL, so the file is not identified yet.

Check next: run the packaged Linux app with `--enable-logging --v=1` and read the loader line that
precedes the error, or compare the packaged `app/` tree against the references the running page makes
(`performance.getEntriesByType('resource')` filtered to entries with `transferSize === 0`).

## Windows installer payload crash 0xC0000005 (Sentrix 2.2.1, 2026-12-06)
- What happened: the styled Setup host reported "payload exit -1073741819" on both attempts of the first
  setup run, in one Sentrix 2.2.1 Windows run (47642892879), with a Pillow-written icon.ico. A rebuild with an
  ImageMagick icon.ico passed every gate and published (run 47643932548).
- What was ruled out: planes=0 in the ico header. PRISM 1.0.60 shipped with a planes=0 icon, and the controlled
  run 47645644511 (payload built with the Pillow ico, the same ico patched to planes=1, and the ImageMagick ico,
  3 silent installs each) had no failures and no crash events. Limit: that test started the payload directly,
  not through the styled host.
- Cause: unknown. Published build verified; no recurrence so far.
- Decision already made, for whoever runs this next: on the next 0xC0000005 anywhere in a Sentrix release run,
  run the full styled-Setup install three times with the Pillow ico (do not publish from it), and read the
  Windows Application event log (Id 1000, "Faulting module name") for each attempt. The release gate itself
  keeps the host log and screenshots, not the Windows event log, so add the Id 1000 read to the setup step
  before that test (the pwsh block in ico-crash-test.yml shows how). Do not gate builds on icon header fields
  until that test points at one.

## BUG: Setup host stalls instead of showing an error when the install folder is unwritable (found 2026-12-06)
- Seen in the throwaway failure-path run 47646780085: AETHON_SETUP_DIR pointed at a drive that does not exist (Z:\...).
  The host log stops after "ui styled", no error screen appears, and the process runs until the test's 120 second
  limit kills it (hang-screen.png in the artifact).
- Wanted: the host shows a clear error on screen, says which folder failed, and stops or lets the person pick
  another folder. No stall.
- Fix in the next Sentrix version (the Setup host kit, not the app). Test to add to the Setup gate: run the
  installer with a bad folder (a missing drive, and a read-only folder) and require an error message on screen
  (screenshot plus the host log line "fail ...") within 20 seconds and a non-zero exit, in place of the timeout path.
- Not fixed yet.

## aethon-dl: every /latest check is a Worker invocation, and a static rule would not be

Observed 2026-12-09 from the Worker's own Analytics Engine dataset: aethon-dl took 22,620 requests
between 00Z and 15Z, of which /gh was 11,850 and /latest 11,050. Every /latest request is a 302 with
an empty body - no file is served - so half the router's spend that day produced a redirect and
nothing else. The caller was Node's default user agent, 10,250 requests, from AS AWS 16509 in PDX and
SEA plus 6,400 rows written before the ASN column existed. Bursty, not steady: 2,350 in the 07Z hour,
700 the next, 1,600 at 09Z. Attribution is still open - cf-connecting-ip now goes into blob10 of the
dataset, so the next sweep can be named instead of inferred.

The design, held and not built: /latest/<product>/<os> for the 12 products x 2 platforms that actually
have an asset (24 rules) can be a static redirect rule in the Pages project rather than a Worker
invocation. The pin already rewrites the feed on every release, so it writes those 24 exact rules at
the same moment, and nothing else moves: a missing OS segment, an unknown product or an iOS ask still
falls through to the Worker, so the helpful errors survive, and both HEAD and GET are served by the
rule.

Why it is not built tonight: aethon-dl has no assets directory, so a static _redirects rule cannot
exist in that Worker without the project gaining one - a change to the deploy config, not a code
change. And if the caller turns out to be our own code (the Sentrix every-minute cron is the open
question), the first fix is to stop that, which makes the redirect an optimisation rather than a
rescue.

Build it when: the caller is anonymous and keeps calling, or /latest is still a fifth of the router's
requests after the poller question is answered.
