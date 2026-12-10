# Opening screen gate

**The rules that are true of every gate live in [`gate-common/gate-rules.md`](../../gate-common/gate-rules.md).** This file keeps only what is specific to the Al-Mahdi opening-screen gate.

One screen before the app, photographed from the app's own cold start.

## What the mark size is, and what it is not

The mark is **83 dp of ink**, fixed, in a **115 dp box**. The same 83 dp of ink
goes in the 288 dp Android 12+ splash canvas. The 0.296 / 0.213 / 0.7217
figures describe a 390 dp reference phone and constrain nothing.

Why 83: the platform lays its splash icon out on a 288 dp canvas, so the ink it
draws is 288 x the icon's ink fraction, about 83 dp, on every phone. The app's
own opening screen must draw the mark at that same 83 dp or the hand-over pops.
REDLINE shipped exactly that fault - 0.200 of the short side in the launch
window against 0.281 in the app's own opening screen, a 40 percent jump between
two frames - while its web and Windows builds measured 0.213, which is 83 dp on
a 390 dp window. The desktop side had the right number and only Android
disagreed.

A fraction of a screen cannot match a fixed-dp icon on any width but the one it
was derived from. All nine carry 83 dp. A mark that measures 0.26 on a wide
emulator is not a defect and must not be "fixed".

## Why the starting window is a static layer-list

The system builds the starting window in its own process with its own class
loader. An app's `<drawable class=...>` cannot be inflated there: on Android 11
it throws InflateException / ClassNotFoundException in system_server, draws no
mark, and the app still launches - a silent failure with a green build. The
class drawable is only the activity's own background, set in onCreate, where it
inflates in-process.

## How the frames are captured

A screen recording started before the launch, with every frame cut out of it.
A screencap loop started next to `am start` samples after the thing it is meant
to photograph: the first captured frame landed 12.6 s after the app's first
frame and the launch window was outside the strip (LUCID, run 47732938448).

## How a frame is classified

By its dominant colour against the app's own launch fill, passed in as
`FRAME_FILL` (or the `fill` input on the shared gate), never a colour baked into
the script: a gate that only knows one app's fill classifies every frame of
another app as "page" and then fails for "no launch mark".

## Three verdicts, and the third one is not a pass

A gate answers PASS, FAIL or **NOT MEASURED**. NOT MEASURED is for a gate that
could not obtain the evidence it needs to answer: a missing dependency, an
empty frame directory, a strip that never reaches the app, a recording too thin
to contain the launch, a layer that presents no frame. It fails the ship the
same way FAIL does, and the reason goes in the artifact.

The reason is PRISM's visual check: it timed a SurfaceFlinger layer that never
presented a frame, so every timestamp came back none, the comparison had
nothing to compare, and the verdict walked through as a pass. The same gate had
a pixel check that never ran because Pillow was missing on the runner, and that
was reported as a pass too. Two passes on nothing.

So a check never passes by default. `frames.py` exits 3 with a NOT MEASURED
line when it has no frames, or when no frame is the app at all; it exits 1 with
FAIL only when the strip does contain the app and the launch surface is wrong
or missing. `capture.sh` exits 3 when both the on-device loop and the recording
come back too thin to be a strip. Anything a check cannot see, it says it
cannot see.

## Every pixel measurement runs inside the app's content area

The status bar, the navigation bar, the gesture area and any system overlay
belong to the phone, not the app. A rectangle that includes them measures
things the app does not own, and tonight that produced two wrong numbers:
REDLINE's first pass read a notification toast icon as part of the mark
(206x530 instead of 108x87), and CORTEX on API 30 read the home button in the
navigation bar as the mark (centre 539,1857 on a 1080x1920 screen, run
47734698458) - a frame with no mark on it at all, reported as an off-centre
launch surface.

So `frames.py` trims the content area before it measures: 28 dp off the top and
60 dp off the bottom by default (`FRAME_BAR_TOP_DP`, `FRAME_BAR_BOTTOM_DP`),
which covers the status bar and both the three-button and gesture navigation
bars. Any new pixel check does the same. A number measured over a rectangle
that includes the phone's own chrome is not a measurement.

## First contentful paint is not "the app is up"

The overlay's own fill counts as content. LUCID measured FCP at 136 ms on a
page whose app had not loaded at all - the paint it timed was the splash
itself. Any check that treats FCP as the moment the app is up is measuring the
splash and calling it the app.

What this gate uses instead: the pixels in the strip for what is on screen and
in what order, and the app's own logged page-commit / firstframe marker for
when its page came up. Neither can be satisfied by the overlay painting itself.

## The mark's size is per product, and the gate proves the two surfaces agree

83 dp was never the standard; it was the number that came out of Mahdy. The rule is
that the platform splash and the app's own opening screen draw the mark at the same
size on the same phone, so the hand-over has no jump. So the size is a per-product
number, held next to the product rather than inside a script someone later copies:

| product | ink | where it comes from |
| --- | --- | --- |
| Mahdy | 83 dp | `SPLASH_DP` default |
| EON | 107 dp | `SPLASH_DP=107` - 0.296 of a 360 dp short side, the fraction its opening screen draws |

`splashsize.py` checks the drawable at every density against `SPLASH_DP`. It does not
prove the two surfaces agree on a device; that needs the device capture, and a gate
that measures only the drawable is measuring one of the two surfaces. Until the
same-run comparison exists, the per-product number is a claim about the resources,
not about the hand-over.

## Two instruments: the clock for timing, the frames for appearance

A frame strip on this emulator writes a frame every 1.2-1.5 s. A 2.5 s ceiling spans
two frames and the hand-over falls between them, so counting frames to check the
ceiling measures the emulator, not the app (LUCID 1.9.25 API 34, run 47740220338: the
mark was in f02-f15 and the chrome in f20, and the frame indices cannot say when the
overlay actually hid).

So an app reports its own clock, and the gate reads it:

    appup nav=<ms>           the page's performance.now() when the app reported itself up
    overlay start nav=<ms>   the page's performance.now() when its opening screen appears
    overlay hide nav=<ms>    the page's performance.now() when it hides
    pagepaint ... fp=<ms> navwall=<wall>   the page's own first paint (see below)
    oncreate start wall=<wall>, webviewfirstframe ms=<n> wall=<wall>   the native half

`paint-probe.py` applies the rule above from the app's own clock: hide against the app's own
report that it is up (`appup nav=`, and failing that the page's `now=`), the after-paint
ceiling, the 8 s backstop and the floor. All four are device-independent. The page's first
paint is earlier than the app being up and an fcp is the splash painting itself; neither is
substituted for the app's report. The frames still carry what a number cannot: that the mark was actually
drawn, that it was one screen, and that the app's own chrome is in the frame after it.

A missing marker is NOT MEASURED with the reason - never a pass. That includes the two
overlay lines: with `paint_required=1` a build that carries them and does not report them
fails the gate as NOT MEASURED, because the two halves of the cold start cannot answer
when the cover left the screen.

## The opening screen's rule (2026-12-07, every program)

The mark stays until the app has painted. It is not on a clock: a 3.5 s cold launch keeps
its mark for 3.5 s, because the mark is what tells the person the app is coming and a blank
fill tells them it is broken. The 2500 ms ceiling is measured from the app's own first
paint, not from the overlay's start, and it bounds how long the mark may linger once the app
is up.

Three numbers, and each has one job:

| number | value | what it is for |
| --- | --- | --- |
| `PAINT_CEILING_MS` | 2500 | how long the mark may stay AFTER the app's own first paint |
| `PAINT_BACKSTOP_MS` | 8000 | the last resort from the overlay's start, for a page that never paints |
| `PAINT_FLOOR_MS` | 650 | a launch whose app paints inside this must not flash the mark away |

The checks, in the order the artifact prints them: the mark did not hide before the app's
first paint; it came down within 2500 ms of that paint; an app that missed the 8 s backstop
had its mark taken down anyway, and that is the app's fault; and a fast launch still held
the mark for the floor. When the mark holds past 2.5 s its motion freezes and the mark stays
still - a mark still moving at four seconds looks stuck, a mark that has settled looks
patient.

No overlay may carry a compositor ceiling animation any more. That is what
`animation:ae-splash-ceiling .20s linear 2.3s forwards` was, and it uncovered the screen at
2.3 s on the compositor's own schedule whether or not the app was up: LUCID 1.9.26 on the
gate emulator left a flat fill from 2.3 s until the page arrived at 7 s (run 47743693532,
seven blank frames).

### What the gate refuses to accept as "the app painted"

The rule above is only as good as the signal it is measured against, and a gate that accepts a
friendlier signal than production uses is worse than no gate, because it is trusted. FORGE lost a
night to the same shape: their overlay tested `=== true` for the paint signal, the page sets it to
`1`, and their stub had set it to a real boolean - so the overlay held to the backstop on every
launch and the gate passed on a page production never sends.

Three things this gate will not do:

  * **It will not treat an fcp as the app's paint.** `fp=-1` with an `fcp=500` is NOT MEASURED, with
    the reason: the overlay's own fill satisfies first-contentful-paint, so that number is the
    splash painting itself. See "First contentful paint is not the app is up" above.
  * **It will not use an earlier signal than the app does.** When the app's own line carries the
    instant it reported itself up (`now=`), that instant is used, and the output says how far it
    sits after the page's first paint. The overlay hides on the app's report, not on the page's
    first paint, and the difference is not the gate's to round down.
  * **It will not pass a build whose mark lived to the backstop.** A mark that was up for the 8 s
    backstop came down over a page that had not painted. That is a FAIL even when the app never
    logged a paint marker at all - otherwise a build that logs nothing is NOT MEASURED, and a gate
    that only fails when it has numbers can be passed by producing no numbers.

The gate has no stub layer to get wrong: it installs the shipped APK on the emulator and reads what
the app itself logged, and the frame checks read the real screen. The same fault can still enter
through a source-pattern test, and it did - `tests/lucid-open-trigger.mjs` matched the paragraph
explaining that the compositor ceiling had been removed, and passed on a file that still applied it.
That test now strips comments before every assertion, and its ceiling check looks for the animation's
name rather than one spelling of it, so a comment cannot satisfy it and `root.style.animation =
'ae-splash-ceiling ...'` cannot slip past it.

`overlay hide nav=` is the instant the cover leaves the screen, not the instant some timer in
the page fired. That still matters: a `setTimeout` armed for a moment fired 2.4 s late on a
20x-throttled CPU, so a late line is a measurement of the main thread, and re-running a fade
from a late instant once painted the mark back over the app (opacity 0 at 3.4 s, 1 at 5.3 s).

## Four ways this gate was wrong on one build

LUCID 1.9.26 (run 47743693532) came back green and every one of these was wrong:

  * **The probe's exit status was tee's.** `python paint-probe.py | tee` reports the status of
    `tee`, so the `|| PAINT_RC=${PIPESTATUS[0]}` never fired. The verdict text in that run's
    artifact says `NOT MEASURED` for the overlay clock, and the gate exited 0. A FAIL from the
    probe was swallowed the same way. The probe's own status is read now, and a FAIL from it
    fails the gate.
  * **The density was read after it had been restored.** `capture.sh` sets the screen to
    `CAPTURE_SIZE` at `CAPTURE_DENSITY` and restores both when it exits; `opening.sh` read
    `wm density` afterwards and got 420 while the strip was 540x960 at 240. Every dp in the
    verdict was scaled by 240/420: the launch mark was reported as 65.9 dp on a "206 dp short
    side" for a 360 dp screen. `capture.sh` now records the density it used.
  * **The launch surface was split on the first page frame.** The strip opened on the home
    screen, so f01 was a page and every mark frame counted as "the app's own": `launch_marks`
    came out empty, and the size comparison, the came-back check and the blank-window check all
    silently did nothing. The split is the first run of consecutive mark frames now.
  * **A glow counted as ink.** Trimming at 8% fuzz measured LUCID's aurora halo as part of the
    orb: 206 px for a mark whose core is 183 px. Sizes are measured at 25% now, which is stable
    across 15-25% and agrees with a luminance threshold. The comparison went from a wrong 22 dp
    to a right 8 dp, and 8 dp still fails.

A green gate on a build that reports nothing is the same false pass the whole file is about,
so the run's verdict is now FAIL on the two surfaces and NOT MEASURED on the timing, and the
build does not ship on it.

## A branch that says "I could not measure" is a path, and it gets its own input

The four above are rows that could not fail for the thing they named. This is the same fault one
step out: a row whose *failure* branch was never run.

fa973de2 read the page's opening declaration with

    OPENING_DECLARED_DP=$(grep -o 'html\.inapp #spl \.splbox{[^}]*}' "$PAGE_COPY" | sed ... | head -1)

`grep` exits 1 when it matches nothing, and under `set -e` with `pipefail` that ended the whole run
at the assignment. The branch that exists to say "the page declared no width, so this row cannot be
measured" could never run: a page with no such rule killed the gate instead of being reported. It
was found by reading, not by a test, because the three paths that had been proven were the red on a
real strip, the red on a planted frame and the green on a matching pair - and the fourth, the one
that matters when the page says nothing, had never been given an input at all.

The rule: **a branch that reports "I could not measure this" is a path like any other and gets its
own planted input.** Prove it the way the other three are proved - a page with no rule, the same page
after the fix printing `NO WIDTH FOUND IN THE RULE` and exiting 0, frames.py taking that empty
declaration to exit 3 with the could-not-measure sentence, and run.sh mapping exit 3 to the row. Four
paths, four inputs.

Two habits that keep it honest: a read whose emptiness is meaningful is allowed to come back empty on
purpose (`|| true` on the match, and parse with a command that cannot fail), and every could-not-measure
line names which declaration was missing, so the next reader knows what to fetch rather than what to
guess.

## A wake that waits on something outside is a cadence, never a one-shot

The same rule one step out again. A one-shot wake with a trigger does not fire late when its trigger
is unmet - it does not fire at all. A wait set that way looks scheduled and waits on nothing.

On the night this was found, the wake that was supposed to read a CI run and then deploy was a
one-shot at 05:58 with the trigger "the run has finished". The run was still going at 05:58, so the
wake was dropped, and the deploy would have waited on a wake that had already gone. It is a cadence
on that condition now: the same trigger, every ten minutes, so an unmet cycle is skipped and the next
one still comes.

So: a wake that waits on something outside must be a cadence on that condition. A one-shot is for a
clock time that matters in itself, and for that use it takes no trigger.

## A read-back that runs after the ref moves is not a read-back

A commit is a claim about a branch, and the only thing that makes the claim true is reading the branch
back. That check has to run against the state the commit was built on, before the ref is patched - or
the write must be conditional on the ref still being where the commit expects it.

On the night this was found, two lanes were editing the same file. The head moved under a commit, the
stash pop came back conflicted, and the commit went out carrying three merge-conflict markers in
gate/README.md. The read-back did report the failure - after the ref had already moved, which is the
wrong order for it to be worth anything: by then the damage is on the branch and the report is a
notification, not a gate.

So: read the branch's head and the blob you are about to write *before* the write, refuse the write
if the head is not what the commit was built on, and read the branch back after it. Both, in that
order. And the corollary that cost the most: if a stash pop comes back conflicted, the commit stops,
whatever the time is. Do not commit a file another lane's commit has just landed in without reading
its head first.

## A download link can serve the previous tag for ten minutes

The site's `/dl/<os>` route answers 302 with a fixed location
(`https://aethon-dl.aethongroup.workers.dev/latest/lucid/<os>`) and no query string, so
`/dl/android?refresh=1` never reaches the worker: what arrives is the plain
`/latest/...`, which is the 600 s feed cache. aethon-dl itself honours `?refresh=1` on
`/latest/...` and `/version/...` - the drop is on the site's redirect, not in the
worker.

The consequence is that right after a publish, the link we hand out can still name the
previous build for up to ten minutes, and appending `?refresh=1` to it does nothing.
Confirm a publish by warming the worker directly, then reading the plain route:

    curl -s 'https://aethon-dl.aethongroup.workers.dev/latest/lucid/android?refresh=1' -o /dev/null -w '%{redirect_url}\n'
    curl -s 'https://lucid-aethon.pages.dev/dl/android' -o /dev/null -w '%{redirect_url}\n'

Both must name the new tag. Same shape for `/version/<product>/<os>`.

Measured on 1.9.26: `/dl/mac` answered `lucid-mac-v1.9.25` ten minutes after the release,
while `aethon-dl/latest/lucid/mac?refresh=1` already answered 1.9.26. The pass-through is
fixed in the site worker (`33d773b`, "site: /dl keeps the caller's query") and rides the next
web build; until that deploys, the live link still drops it, so warm the worker directly.

**Host note (2026-12-08).** The worker answered as `datum-dl.aethongroup.workers.dev` when the
numbers above were measured. That name no longer resolves: it answers HTTP 404 with Cloudflare
error 1042, for every product. The live name is `aethon-dl.aethongroup.workers.dev`, and the
routes below were re-checked on it: `/version/almahdy/android` answered 200 with
`"version": "1.0.16"`, tag `almahdy-android-v1.0.16`, and `/latest/almahdy/android?refresh=1`
answered 302 to `Almahdy-Android-1.0.16-release.apk`.


## Which half of a cold start is slow

`oncreate start` -> `webviewfirstframe` is the WebView and process startup; the page's
own first paint is the page. They are different numbers and they need different fixes.
LUCID 1.9.25 on API 34: the WebView drew at +1855 ms, the page painted 3346 ms into
its own navigation (+4519 ms), so the page was the late half - not the WebView, which
is what the nine-second figure had implied.

## Two symptoms of a call site handing the overlay a file

The embedded mark can be perfect and never used. PRISM spent a night fixing an embedded
mark that was correct, while index.html called the overlay with `mark: "prism-mark.png"`;
the overlay preferred the passed file, painted its fill, and drew the mark when the fetch
landed. Every fix to the embedded mark was dead code.

Recognise it by either of these:

  * the mark is missing for a few hundred milliseconds and then appears
  * the fix that was supposed to remove the fetch changes nothing at all

If a fix changes nothing, suspect the call site before the mechanism.
`tests/open-mark-callsite-regression.mjs` refuses the shape: no call site may pass a mark
that is not a data: URI.

## Three ways the embedded mark has been dead, and one more number to report

The same fix has been defeated three separate ways in one night, and each one looked
like working code:

  * a call site passing a mark path, so the overlay fetched the file it was supposed to
    stop fetching (PRISM)
  * a self-start gated on an attribute the loading tag did not carry, so the overlay
    never ran at all - no error, no splash, the app just appeared (CORTEX desk)
  * a Content-Security-Policy that forbids `data:` images, so the embedded URI could
    never render and something else drew the mark - fast enough to look correct
    (REDLINE: `default-src 'self'` with no img-src)

`tests/open-mark-callsite-regression.mjs` covers all three: it reads the real script tags
in the real pages, checks the self-start, and reads each page's policy from its meta tag
and its `_headers`.

On launch numbers: a fresh install on a CI machine measures the cold case, and the cold
case is mostly not the app. REDLINE's 2.59 s to first paint was 2.35 s of Chromium getting
a renderer going on an 82 MB app on a 2-core VM and 124 ms of their own code. Report a
second launch on the same profile as well, and say which one is which.

## The cold-start verdict

The frame strip is the record of what was on screen during the launch, and on the emulator it samples
at about 1.4 s a frame, which cannot resolve a launch. So the strip prints the rate it actually
achieved (`strip-rate.py` reads it from `ts.txt`), and when that rate cannot resolve a launch it says
`strip: UNMEASURED` in those words and passes nothing.

The verdict comes from `mainthread-start.sh`, which clears the app's data, launches it with the back
probe and reads the gap between `backprobe=start` and `backprobe=pushed` from the app's own log. That
is how long the app's main thread was blocked, and it does not depend on the capture rate.
`coldstart-verdict.py` judges it against `COLDSTART_CEILING_MS` (default 4000):

| main thread | strip | exit | meaning |
|---|---|---|---|
| within ceiling | resolvable | 0 | pass |
| within ceiling | unresolvable | 0 | pass on the main thread, strip reported unmeasured |
| over ceiling | any | 1 | fail, the launch regressed |
| not read | any | 3 | NOT MEASURED, nothing judged |

`tests/coldstart-verdict-test.sh` feeds those cases to the verdict and checks the exit codes and the
lines, so the change can be shown to fail for a real reason without a device.

## Rule eight: a push, not a ref update

A commit built through the API with a parent read a while ago, and then pointed at `main` by
updating the ref, rewinds `main` to that parent: everything that landed in between is orphaned.
Two commits of this lane went that way in one night, and one of them came back on its own, which is
what a moving ref looks like rather than a lost commit.

So: commit locally, `git push`, and if the push is rejected as non-fast-forward, read the head,
rebase onto it and push again. Never force. Never point a ref at a commit built on a head read
earlier.

Record `main`'s sha immediately before the push and immediately after it, in the commit message or
in the report. A drop then shows up in the same minute instead of at the next checkpoint.

## Rule nine: a could-not-measure that repeats on every run is a fault in the instrument

Run 48472058968 reported "status bar not read" on the mark's centring row. Every run since fix 1
landed had said the same thing, and it read as honest caution. It was not: the gate grepped the app's
log for `padTop=`, and the app's own insets line had never printed a `padTop` at all - only the
cutout (0 on that device) and the bottom padding. The read could not match on any device, and the
dumpsys fallback's pattern did not match that image either. The row had been measuring nothing since
it was written, while looking like a row that knew better than to guess.

So: a row that has been exit 3 on every run since it was written is either measuring something the
product never produces, or reading a value that does not exist. Both are the instrument's fault. The
instrument gets looked at, not the product, and a repeated could-not-measure is a bug report against
the gate itself.

The same insight one level down: a judgement that was made must not be swallowed by an unrelated
refusal on the same row. The strip can be could-not-measure for one reading and still have measured
another, so a judgement that was made prints its own marker (`GAP JUDGED: PASS ...`) and the run
reports it, instead of the row collapsing into could-not-measure and losing what it knew.

## Rule ten: a comment between env assignments and the command ends the continuation

A block like

    VAR=1 \
    OTHER=2 \
      python3 tool.py

is one command. Put a comment line between the last assignment and `python3` and the backslash
continuation ends there: the assignments become their own commands, and `python3` runs with nothing
set. Nothing in the output says so. The first command in the script looked normal, the second one
silently fell back to an older rule, and the failure read as a product fault about frame colours
rather than as a strip that had been built differently (run 48475119096, where the second launch's
strip lost its launch label and its cap-ended state this way).

Two commands that look identical in the source and are not is the worst shape we have. So: comments
go above the block, never inside it. `tests/strip-env-test.sh` reads the block out of run.sh and runs
it against a stub `python3` that prints what it received, because a stub that echoes its environment
is the only thing that can tell two identical-looking commands apart.

## Rule eleven: a row asserts its own inputs before it judges

Every row names the inputs it needs, checks they are not empty, and refuses with the names of the ones
that are missing. It never falls back to a default and never judges on an empty value.

Three faults in one run are the same fault seen from three sides: the strip read the window insets
before it launched the app, so it read a line nothing had written yet; the opening and cap rows read
an ANR state whose only producer sat far below them, so they refused on every run; and the second
strip's environment never reached its command at all. Each is a row judging an input whose producer
had not run. One rule, stated before the row is written, catches all three, and it is cheaper than
the next three.

## The opening has two markers, and they are judged separately

Until 2026-12-10 the page had one marker, `signalReady()`, reachable only from `hideSpl()`, which
runs after `api('state')` returns and `render()` finishes. So the wrapper held its opening mark for
the whole state round-trip: run 48479753067 measured a 2826 ms blank gap on the emulator, and a
phone with a slower connection waits longer. The opening was waiting for the data, and the data is
not what a person needs to see first - the frame is.

Now the page signals twice.

- `AlmahdyProbe.shell()` - the app's own frame is on screen: the header with the yard's name, and a
  card with the empty places where the rows will be. The wrapper reveals on this one, because this
  is the moment a person sees the app instead of its mark. The page sends it two frames after it
  draws the shell, and keeps waiting while the page has recorded no paint at all (bounded at six
  frames): two rAFs alone landed 48 ms before the browser's first-paint entry in one cold run.
- `AlmahdyProbe.ready()` - the state has arrived and been rendered. This is a marker, not a reveal:
  the cover is already off, and the opening is not held open for it any more.

The gate follows the same split. The opening row judges the shell marker, because that is what a
person sees. A second row judges the data marker on its own, and fails if it lands *before* the
shell marker - a page that signals its shell after the numbers are already drawn has not made the
opening faster, it has only moved the marker. The cap's second direction suppresses the shell
signal (`shell ready ignored by request`), which is the same suppression the old single marker had.

The shell carries no numbers. Empty and loading is honest; a zero or a last-known figure presented
as current is not. The tab bar is left empty on purpose, because which tabs a person gets depends on
his role and permissions and those arrive with the state.

Measured in headless Chrome at 390x844 against the mock worker, cold profile, state held back
1500 ms, four launches: first paint 108 / 208 / 144 / 188 ms, shell marker 195 / 244 / 196 / 223 ms
(+87 / +36 / +52 / +35 ms after paint), data marker 1701 / 1691 / 1724 / 1672 ms.

## Rule twelve: every row names the evidence it read, and a row without it is refused

A row's sentence says what it concluded. It did not say, per row, which of the things it depends on
were actually read and which were refused - so a row that had read nothing looked exactly like a row
that had read everything, and the reader had to reconstruct it from the echoes above.

Every row now prints its inputs first, in one bracket:

    PASS: [launch log: read] the opening ended on the page's own word: it said its shell was up at ...
    COULD-NOT-MEASURE: [strip frames: refused, launch log: read] the strip came back ...

- The bracket comes from `inp`, one `name:state` pair per input, in the order the row used them. The
  state is `read` or `refused` and nothing else; anything else prints as `?state?` rather than passing
  through as if it were a state.
- `row STATE INPUTS text` takes the bracket as its second argument. A row called without one prints
  no row, registers a red naming what it was called with, and says so on stderr. It cannot be
  forgotten quietly.
- Long lists are named by group (`cold launch readings`, `second strip`, `hand-over frames`), because
  the summary prints every row's bracket and the summary has to stay readable.
- `tests/row-inputs-test.sh` proves both directions: a row with a bracket prints and registers it, a
  row without one is refused, an unknown state is marked, and a static count catches any new row that
  arrives without a bracket (92 of 92 today).

And the rule that goes with it: a repair is a change, and a change needs the same proof as the
original. A row rebuilt to fix a fault is judged by the same test as the row that was written the
first time - both directions, on planted evidence - not by the fact that it was written to fix
something.

## Rule thirteen: the cap is a valve, not a deadline

The opening had a 2500 ms cap that lifted the cover when it fired. On the emulator that produced the
worst possible result and it took a log to see it: run 48486379076 measured the page's first paint at
4535 ms and its shell at 4627 ms, so the cap lifted the cover at 2500 ms onto a window that had not
started drawing, and the person watched a blank screen for the remaining two seconds. The cap was
doing the damage, not the page.

So the cap no longer lifts the cover. The rule is now two separate things:

- **The cover lifts on the page's own first signal, and only on that.** `keepSplashUp` returns
  `!contentReady`; there is no elapsed-time clause left in it. A splash that lingers is not a defect.
  A splash that lifts onto nothing is.
- **The cap is a safety valve at 8000 ms.** It is set above the worst arrival measured on the slowest
  thing we test on, so it cannot fire on a page that is merely slow. When it does fire it means the
  page never spoke: the wrapper logs `the page never spoke: no signal from the page 8000 ms after
  start (pageCommitted=... contentReady=...)`, leaves the cover where it is, and the launch is not a
  measurement.
  `capstate.sh` reads that as `CAP_NO_REVEAL` and the gate reports a loud could-not-measure naming how
  long it waited. `CAP_AND_REVEAL` - the cover lifted without the page's word - is a red.

The number that matters moved with the rule. The gate used to report the gap between the page's first
paint and its content signal (2826 ms in run 48479753067), because the content signal caused the
reveal. It now reports the gap between the cover lifting and the state landing, which should be near
zero, and the cost shows up honestly as a longer cover - the shell-paint column. A row that reads a
zero here has to be able to read a non-zero too, so the distribution rows judge the worst reveal-to-
data gap over the cold launches and go red above 500 ms.

`tests/valve-test.sh` proves both directions: a valve-fired log reads `CAP_NO_REVEAL`, a cover that
lifted anyway reads `CAP_AND_REVEAL`, a log with no cap line reads `NO_CAP_LINE`, and the wrapper's
own source is checked for a reveal call inside the cap block, for a time bound left in the hold, and
for the 8000 ms value. Planted against the pre-valve wrapper it fails on all five.


## Rule fourteen: a strip measures from a baseline it read, and a refused strip is not an absent mark

The Android 11 leg of run 48486379076 spent 240 s taking 14 cold starts and ended on
`FAIL: the app's own opening mark never appeared in any of the 14 cold starts`. Nothing about that
sentence was true of the app. Two faults in the instrument produced it:

- **The clock zero was read through a shell that ate its quoting.** The baseline was
  `adb shell cut -d' ' -f1 /proc/uptime`; the host shell removed the quotes, the device received
  `cut -d -f1`, toybox refused it, the value came back empty, and every frame offset was computed
  from zero. Fourteen launches read as 53 s to 281 s late and every strip was refused. It is one
  command with nothing to quote now (`adb shell cat /proc/uptime`, field taken on this side, in
  `uptime-base.sh`), and a baseline that is not a number is a loud could-not-measure that refuses the
  strip instead of becoming a zero. In the same log the app's own clock said `firstframe ms=26-85` and
  `pagepaint ms=1091-1892` on every launch, and the frames the strip did pull carried the mark at
  centre 270,444 - the app was fine and the instrument was blind.
- **A refused strip was counted as a launch where the mark did not paint.** The poll loop only knew
  "the judge returned 3", which covers both "this strip never saw a launch" and "the mark is absent
  from frames that did". `strip-verdict.sh` now takes the two counts separately: all strips refused
  is `COULD NOT RUN`, exit 3, and says no photograph of a launch exists to read; a red needs at least
  one strip that saw the launch and came back without the mark, and names how many of how many.

The general rule: when a measurement has a zero, read the zero and refuse it if it is not a number,
and never let a refused measurement stand in for a negative finding.

`tests/strip-baseline-test.sh` and `tests/strip-verdict-test.sh` prove both directions with a planted
device and planted counts. All five gate self-tests now run in the workflow before the build, so an
instrument that stops telling two states apart fails the run before it measures anything.
