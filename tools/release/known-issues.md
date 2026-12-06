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

Unknown: which call blocks. The ANR trace lands in /data/anr, which is root-only; the capture added to
the workflow now runs after `adb root`, so the next run that trips the dialog will carry the
main-thread stack in `ev/anr-online.txt`.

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

## `?refresh=1` does nothing

There is no refresh handler in the datum-dl worker. A cache refresh needs the cache key bumped and a
deploy. Reading `?refresh=1` as "the cache was repopulated" was wrong for a whole night of checks.
