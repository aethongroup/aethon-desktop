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
