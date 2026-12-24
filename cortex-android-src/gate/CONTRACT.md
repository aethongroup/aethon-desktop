# CORTEX device gate: the contract

What a run has to do before anyone may say "CORTEX's permissions work" or "fullscreen works". Every line
below exists because a run failed without it. The gate is `cortex-android-src/gate/perms.sh` and
`fullscreen.sh`, driven by `.github/workflows/cortex-device-gate.yml`. The Al-Mahdi workflow
(`almahdy-android.yml`, `almahdy-android-src/gate/run.sh`) has carried most of this since it was written and
boots and measures on every run; where the two disagree, Al-Mahdi is the proven one.

## The device, before anything is measured

1. **KVM, or the emulator refuses to start.** Without a udev rule making `/dev/kvm` group-readable the
   emulator action finds it root-only, starts the emulator with `-accel off`, and the emulator exits with
   "Software CPU emulation (-accel off) is not supported". Four dispatches died there with no gate output
   at all, and the evidence uploader then had nothing to find, which reads as a gate that "produced no
   evidence" rather than a host that never booted. The rule the Al-Mahdi workflow uses:
   `KERNEL=="kvm", GROUP="kvm", MODE="0666", OPTIONS+="static_node=kvm"`.
2. **Stay awake.** `svc power stayon true`, `settings put system screen_off_timeout 1800000`,
   `settings put global stay_on_while_plugged_in 7`. A screen that sleeps mid-run photographs black.
3. **Android's own hint is prevented, not tapped at.** `settings put secure immersive_mode_confirmations
   confirmed`. Otherwise "Viewing full screen / To exit, swipe down from the top" lands over the first
   launch, covers the page, and owns the accessibility tree.
4. **The keyguard is judged by the screen, not by the flags.** On API 34 the app can be the focused window
   and `isKeyguardShowing=false` while every frame is "Swipe up to unlock". Wake, `wm dismiss-keyguard`,
   MENU, then a real swipe up; dump the UI and treat a tree that still says "Swipe up to unlock" as a
   locked phone, retrying and then failing loudly. Two runs photographed a lock screen with the app
   focused, and every verdict in them was a measurement of a phone, not of CORTEX.
5. **A locked phone fails the run.** A gate that photographs a lock screen and reports FAIL is worse than
   one that reports nothing: it invents app defects.

## The page, before it is measured

6. **The page paints long after its JS runs.** The console probe fires seconds before anything is drawn;
   the same app that dumped an empty tree and a 12 KB black frame 4 s after the probe rendered a full
   dashboard a minute later. Wait for a tree with real nodes, and refuse a frame whose tree is the lock
   screen. Brightness is a gross check only: CORTEX's dashboard is dark and samples 2.3% lit while it is
   fully painted, so a brightness threshold high enough to look safe rejects a page that is right there
   (run 48014507127 failed exactly that way with 85 nodes on screen).
7. **The app is the focused window** before any row is tapped, printed with the run.

## The permission proof

8. **Declared is a fact about the APK, read from the APK.** `aapt2 dump permissions` on the artifact, not a
   `dumpsys package` grep: a dumpsys grep reported CAMERA, ACCESS_FINE_LOCATION and ACCESS_COARSE_LOCATION
   missing on an APK whose manifest carries all thirteen permissions including those three. Keep the
   device's own view beside it in the evidence for the record, but never fail the ship on it.
9. **The permission rows are in the app's own Settings, under Permissions.** The dashboard's "Camera" tile
   opens a camera; tapping it and calling the result a permission row is how a run ends up measuring the
   launcher. Open Settings, then Permissions, and dump and print both screens' texts so the evidence says
   what the app actually offers.
10. **Tap the row's own action, not its label.** The rows are label + state + action; `rowtap.py` picks the
    control on the label's row. A label tap is a guess about which element the page wired.
11. **The verdict is Android's own sheet.** After the tap, `dumpsys window` must show the permission
    controller (`GrantPermissionsActivity` / `com.android.permissioncontroller`). If it does not, the app is
    answering the request itself, which is the defect this gate exists for. Then Allow, then confirm the
    permission is actually granted in the installed package.
12. **Nothing of the app's own may stand in for the sheet**, and no permission may be asked at open: a
    sheet up before anything was tapped is a fail of its own.

## The fullscreen proof

13. **The window manager answers the bar question**: the app's window owns the whole display, and
    StatusBar/NavigationBar report `isVisible=false` or are absent. The bars' state is not a matter of how
    the frame looks.
14. **A swipe from the bottom edge brings them back, and they go again**, measured by the bar's own
    `isVisible`, with a before/after frame difference printed as a note.
15. **At 360 wide, with the keyboard up, the composer is above the keyboard**: the keyboard window's top
    edge comes from the window manager, and the band just above it must be lit by the composer. If the
    keyboard does not come up, that is NOT MEASURED, not a pass.

## Reporting

16. Every check prints PASS, FAIL or NOT MEASURED, and NOT MEASURED fails the run the same way FAIL does.
    NOT RUN is the fourth outcome and the only one that is about the harness rather than the product: the
    machine would not run the check at all (the guest would not bring the app forward, the dumper wrote no
    file, the WebView exposed no nodes). It exits **78**, never 0, and `tools/release/gate-exit.sh` turns 78
    into a failed step whose annotation title says NOT RUN - it was green until run 51074039680 carried
    "conclusion success" while its own log said NOT RUN, which is the worst shape this repo has. The
    distinction is the point: 1 is "the product was measured and is wrong", 3 is "the gate could not look",
    78 is "the machine would not run the measurement, and the answer is another run". Until 2026-12-24 this
    rule said three words while the gate spoke four, and a reader who trusted the contract filed the fourth
    as a defect; the words and the codes are named in one place now. `fullscreen.sh` prints its harness case
    as NOT MEASURED with exit 78 for the same reason the adapter keeps the sentence: the words a check
    answers with are the three, and the run-level outcome carries its own code.
17. The evidence directory is uploaded whatever happens, including on a failed boot.
18. The run names the artifact it installed: file name, sha256, versionCode and versionName, read from the
    device after install.
19. **A crash is the app's crash.** `FATAL EXCEPTION: UiAutomation` is the accessibility dumper's own
    process dying, which repeated dumps cause, and run 48014507127 was failed for it while the app itself
    logged nothing. Check the `Process:` line of the exception against the app's package before calling it
    a crash.
20. **A stall says where it went.** On any refusal that saw an ANR or an input dispatch timeout, the trace
    comes off the device into `ev/anr/` before the row goes red: `/data/anr` pulled (root where the image
    allows it) and the `data_app_anr` / `system_app_anr` dropbox entries printed. A run that can say "spent
    5664ms processing FocusEvent" and cannot say what the main thread was doing is half a measurement. If
    neither source names the app's package, the refusal says so in those words - unexplained, not explained.
21. **The package measured is the package installed.** Read the applicationId from the artifact's own manifest
    (`aapt2 dump badging`) and assert it against the package the gate is about to measure and the packages the
    device carries, before any row is measured. On Al-Hayat's run 51476409040 the gate installed
    `com.alhayat.room`, measured `com.datum.alhayat` - the classroom app the baseline had added, and the
    namespace in the manifest makes them look like one app - and printed a true row about the wrong subject:
    "the installed build is versionCode 20714, not the 10667 this pass was asked for". The room app's install
    over the previous build had therefore never been measured, on any version. A row that is honest about the
    wrong subject is indistinguishable from a pass on the right one.


## What the gate has measured on 5.16.8 so far

- APK: `CORTEX-Android-5.16.8-release.apk`, 4,582,935 bytes, sha256
  `596a036808f1ed69967dea57422343e0c4afd07f5c10205a665da613f13b32c0`, versionCode 57, versionName 5.16.8,
  13 permissions in the manifest including CAMERA, ACCESS_FINE_LOCATION, ACCESS_COARSE_LOCATION and
  RECORD_AUDIO.
- Fullscreen, run 48014507127: the app's window is `[0,0][1080,1920]` on a 1080x1920 display, StatusBar
  `isVisible=false`, NavigationBar `isVisible=false`. The dashboard is drawn full screen with no system bar
  in the frame (`ev-fullscreen/01-fullscreen.png`).
- Not measured yet, by any run: the permission sheet (no run has reached the app's own permission row), a
  swipe bringing the navigation bar back (the one run that measured it saw `isVisible=false` after the
  swipe, with the frame changing 17%), and the composer above the keyboard at 360 (the keyboard never came
  up on the one attempt, and the device had re-locked by then).
