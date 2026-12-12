# ORION landscape gate

**The rules that are true of every gate live in [`gate-common/gate-rules.md`](../../../gate-common/gate-rules.md).** This file keeps only what is specific to the ORION landscape gate.

This gate installs the ORION APK on an emulator, opens it, and proves the desktop layout at the
phone's own landscape size: the page's own `what=desktop` line, the tile grid's fit, the dock, the
labels' contrast against the wallpaper, and the bundle's own files. It runs as the step
"Install, open and prove the landscape desktop layout on an emulator" in `orion-android.yml`,
which calls `bash orion-android-src/gate/run.sh`.

Three things in it are worth knowing before changing a row: the chevron control runs at 1280x740
on purpose (the grid has to scroll before hiding the chevron proves anything); the app is restarted
after that control and the front row waits for `mCurrentFocus`, not for a string in the window dump;
and `check_fit` writes only the probe's JSON object, because `dock-compare.py` `json.load()`s the
whole file.

Two rules decide whether a row may judge what it is about to look at, and they live in one tool,
`row-verdict.py`, so one self-test drives both and the two cannot drift apart. `python3 row-verdict.py
--self-test` runs every case, and both rules came from a run that reported a verdict on something nobody
had measured:

* **the line.** A portrait row may only judge a line whose height is greater than its width. On run
  48911928535 the row asked for 390x844 and was handed 798x390 - landscape, and 798 is 844 minus the 46 px
  notch inset - so the display had not finished turning, and the row reported FAIL, which reads exactly
  like a shell defect. A landscape, missing, unreadable or square line is now NOT MEASURED with the
  rotation that was read.
* **the subject.** A row may only judge a live process. On run 48926743958 the app was killed mid-run
  (exit-info `reason=12 DEPENDENCY DIED`, a provider in `com.google.android.gms.persistent`, no crash, no
  ANR) and the gate went on to fail twelve landscape rows about a layout nobody had drawn. A dead subject
  the system killed is NOT MEASURED with the exit-info reason and the run stops (exit 3); one that died of
  its own fault - a crash, a native crash, an ANR, an initialization failure - is a FAIL, because filing a
  crash as "not measured" would hide the defect this gate exists to catch. The question is asked before
  each landscape size and on the way out through the EXIT trap, so a row written later cannot forget it.

* **the build's own orientation.** A row that asks for a portrait screen is asking the activity to lay out
  upright, and the activity can refuse: `android:screenOrientation` is read out of the built manifest with
  aapt2 by `manifest-orientation.py`, in one tool rather than a second copy of that parse. On 12 December
  (runs 48935227699, 48937229160) the portrait row asked for 360x800, the device took the override, the
  emulator logged "Failed to find ColorBuffer" as the display rotated, and the row died nine seconds later
  without a line of its own - which read as a broken renderer. The activity declares `sensorLandscape`, so
  the page laid out at 800x360 and there was never a portrait line to judge: a landscape reading on a build
  that locks the activity sideways is a FAIL naming the declaration, and only a landscape reading on a build
  that allows portrait stays NOT MEASURED (the display may still be turning), and a manifest that declares
  nothing follows the device, which is a measured absence and not a failed read: `--self-test` plants a
  landscape lock, an allowing value, an absent attribute, a dump that is not a manifest and a value nobody
  can name. `python3 manifest-orientation.py
  --self-test` runs them.

Under `set -e`, a verdict is captured with `out=$(cmd) || rc=$?`: `out=$(cmd)` alone ends the script when
the command exits 3, before `$?` is read, so the check dies in exactly the case it exists for
(`gate-common/gate-rules.md` rule 2).

Three more constructs in this script are correct in an ordinary shell and fatal here, and each one has cost a
run. They are rules, not stories:

* **A verdict is captured, never run bare.** `PV_OUT=$(row-verdict.py ...)` ended run 48937229160 nine seconds
  after the portrait override with exit 3 and no line of its own. `PV_RC=0; PV_OUT=$(cmd) || PV_RC=$?` is the
  shape.
* **Nothing pipes into `head`.** `awk ... | head -1` ended run 48949462393 with exit 141 the moment the bars row
  first called it: `head` closes the pipe, the writer takes SIGPIPE, and `pipefail` turns that into the script's
  exit. Have the producer stop early (`print ...; exit`) instead, or take the first line after the pipeline, not
  inside it.
* **A command that can fail is asked, not assumed.** A `grep` that finds nothing exits 1, and under `set -e` that
  is the run: every optional read here ends in `|| true` and prints what it got, so the row can say "not measured"
  rather than dying.

The ERR trap at the top of the script is the backstop for all three: a row that dies without printing FAIL or
COULD-NOT-RUN now names its command, its line and its exit status. A red with no sentence is a red that gets
re-rolled, and three runs were spent learning that.
