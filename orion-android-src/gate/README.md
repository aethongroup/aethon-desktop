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

* **Never read a status through a pipe.** A pipeline's status is the last command's, or with `pipefail` the first
  failure's, and `set -e` acts on it before the next line runs - so `judge.py ... | sed` both loses the judge's own
  sentence and ends the script on the status the row meant to read. Assign it, print it, then judge it:
  `RC=0; OUT=$(cmd 2>&1) || RC=$?; printf '%s\n' "$OUT"; [ "$RC" -eq 0 ] || ...`. This is the same shape as the
  SIGPIPE below and as an `|| exit 1` that turns a 3 into a 1.
* **A planted control never prints a bare FAIL.** Its expected red was a `FAIL:` line like any other on
  48951652978 and 48953437717, and both the shell lane and I read a working control as a product failure. It says
  `control PASS:` when the judge went red as it should, `GATE BROKEN:` when it did not, and the judge's own line
  is prefixed `the control's judge said:`.
* **A verdict is captured, never run bare.** `PV_OUT=$(row-verdict.py ...)` ended run 48937229160 nine seconds
  after the portrait override with exit 3 and no line of its own. `PV_RC=0; PV_OUT=$(cmd) || PV_RC=$?` is the
  shape. Two more instances of the same thing were found on 48953437717, both in a pipeline rather than a bare
  command: `python3 contrast.py ... | sed` and `python3 fit.py | sed`. Through pipefail the pipeline carries the
  judge's exit status, and `set -e` ends the script at that line, before the row can read the status or print its
  own sentence. The contrast one ended that run at the first COULD-NOT-RUN and took the performance bridge, the
  camera row, the bars row and the full-launcher row with it; the fit one would have hidden a grid that did not
  fit behind a bare exit. A judge's output is captured into a variable, printed, and then judged.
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

## The contrast baseline

A baseline that the row writes from the capture in front of it cannot catch a regression, and this one did exactly
that. On run 48950563762 the gate measured 844x390/dark twice, four minutes apart, in the same job: the first
capture printed "recorded 5 label(s) this baseline had never seen" and PASSed, the second compared against those
numbers and went red on System Monitor 14.08 was 16.01 and Settings 14.79 was 15.85. Same APK, same page build
0fc3fae835fc, same text colour and shadows. Three labels had risen by up to 2.6 and two had fallen, because the
wall behind them is a canvas that animates (since orion-web-v363) and the glyphs sat over different pixels.

Two rules follow, and both are in the code now:

* **Recording is a deliberate act.** `contrast.py` records nothing unless `--record-missing` or `--record` is
  passed, and `run.sh` passes them only when `RECORD_MISSING` or `RECORD_CONTRAST` is set. A label with no
  committed baseline ends the row as COULD-NOT-RUN and names the key, for example
  `844x364-dark-en-android|Settings`. `contrast-baseline.json` holds 384 keys, all of them chrome at 360x800 and
  390x844, so every android key is unbaselined until someone records one on purpose and commits it; a recording
  run leaves the file at `ev/contrast-baseline.json` in the run artifact.
* **A moving wall is sampled, not caught once.** The contrast row captures five frames with the labels off and
  five with the shadow off too, judges each frame on its own, and keeps the worst. Two captures of one build
  differ by up to 3 points, so a single frame compared against a baseline is noise with a verdict attached.

## The contrast row measures the glyph core, not the blend

The first version took the fifth percentile of every pixel in a label's box. A shadowed label has a ring of
antialiased pixels around every stroke whose ratio tends to 1:1 for any font on any wallpaper, and that ring is
what reported 1.228 for Settings in the dark theme: a number about the fringe, not about reading the label.

The row now captures each frame twice, painted and with the labels hidden, finds the glyph core as the pixels
nearer the composited text colour than the wallpaper behind them and within a short distance of it, erodes the
core by two pixels so the fringe cannot set anything, and reports the core median with the 90th percentile beside
it. The whole-box fifth percentile is still printed, labelled as the fringe reading. The baseline key carries
`|core|` so a file recorded by the old method cannot silently stand in for this one: it has to be re-recorded.

The surface is the launcher grid's labels (`.homegrid .hg span`). The dock's own labels are display:none at both
sizes in this build, so a row that says "the dock" is describing something that is not on screen.
