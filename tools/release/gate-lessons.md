# Gate lessons

Rules learned from a gate that passed or failed for the wrong reason. Each one is here because a run
produced a confident number that meant something other than what it looked like.

## A gate that clears the log and then reads it is measuring its own housekeeping

ORION 0.4.8, 2026-12-07. The safe-area check grepped logcat for the app's `insets status=` line, but
the update-check step earlier in the same script ran `adb logcat -c`. The launch line was already
gone, so the run reported NOT MEASURED on a build that had measured 84 px two runs earlier. Worse, it
was intermittent: a later navigation made the app take focus again and the line reappeared, so the
same build measured and did not measure depending on timing.

Fix, in `orion-android-src/gate/run.sh`: the block that needs the line force-stops and cold-starts the
app itself, then reads what that launch logged. Any gate that greps logcat has to own the moment the
line was written.

## Read a single JS round trip until it answers

Same gate, same day. `innerWidth` came back 0 on a cold emulator while the page was still loading, and
the run failed a layout check on a shell that was laying out correctly. The probe now polls for up to
45 seconds. One sample of an asynchronous value is not a measurement.

## The opening screen has to be in the first HTML, and its mark has to be in the document

A splash inserted by JavaScript after the app mounts is always too late, however fast it runs: there
is a frame in which the interface is visible without it, which is exactly what people see as the app
flashing and then an animation on top.

A splash that paints immediately can still show a blank surface while its own logo downloads, when the
mark is `<img src="/icon-512.png">`. Embed the mark as a data URI (256 px, about 5 KB) so it arrives
with the document, and drop entrance animations on the mark: a scale-in from 0.92 reads as hesitation.

The bar, measured on an app that passes: the mark is present on the second painted frame, with at most
one frame of background before it. Prove it with a throttled cold load captured frame by frame; a
screenshot taken after load proves nothing about this.

## A repo that derives versionCode from versionName will refuse a dispatch that disagrees with it

EON, 2026-12-07. A staged tree carried versionCode 11210 with versionName 1.12.7. This repo computes
the code as major*10000 + minor*100 + patch, so 1.12.7 is 11207 and the build refused the pair.

The wrong fix is to bump the tree: `tests/versioncode-floor-regression.mjs` requires the committed
gradle file to sit exactly on `tools/published-versioncode.txt` and to be refused if rebuilt as a
release, so bumping it makes that test fail instead. The right shape, which ORION already uses: the
tree stays on the published number, the dispatch carries the new version and code, and the workflow
stamps them into the build.

## A rule that reads as "nothing left" can exempt the exact case it exists to catch

PRISM Android Arabic gate, 2026-12-09. Three runs, three versions of the same mistake, each one a number
that looked like a measurement and was not.

The first sampled the page as soon as it answered and reported lang=ar with 29 English labels. The sample
still had "Preparing..." in it: the page was mid-load, and a half-built page reads exactly like a
translation defect. A gate that judges a painted language has to wait for a settled page - two identical
reads a second apart - and say NOT MEASURED rather than FAIL when it never settles.

The second counted any line with a Latin letter as untranslated copy, so it failed a correct build on the
timeline's V1 and T1 track labels and the AA+ text size control. A line is English only if it carries a
real word: three or more Latin letters, or a short word that is genuinely copy (OK, NO, ON, OFF), and
never a token touching a digit or a "+".

The third is the one to remember. "A line with Arabic anywhere on it is not English" is right for the
English-painted count and wrong as a total statement, because a line reading Arabic-then-English - an
Arabic label with an English word still inside it - passes that rule silently. That is the half-translated
string the gate exists to find. It now has its own counter, reported as a list before it is allowed to
fail a build: the first version of a new counter is usually wrong somewhere, and a list is easier to judge
than a red run.

`tools/device/arabic_check_test.py` holds the cases that pin all of this down, and it runs in the workflow
before any emulator boots. Writing it forced the checker to stop calling sys.exit at import time: a filter
that cannot be tested on a runner with no device is a filter nobody can trust.

## A gate that reads one moment of a page cannot see the strings that live in the others

PRISM, 2026-12-09. The Arabic, Hebrew and Japanese gates all read a settled page: the app is open, the
first screen has painted, and the counter asks how many of the visible lines are in the script the
locale asks for. All three of them passed. A phone screenshot of the Stream screen the next morning
carried a toast reading "PRISM was updated" in English, on an Arabic page.

That string is real and it is in the shipped page. `index.html` fires it when a new service worker takes
control, which is what an open tab does when a build is deployed underneath it. It was hardcoded, while
every other toast in that file goes through `T()`. No launch-time gate can reach it: at launch there is
no update to announce. The line beside it, "Language pack unavailable, showing English", has the same
shape from the other side - it exists only in the moment a pack fails to load, which is a moment no gate
visits either.

Count what a person can see, not what one screen shows. A gate measures the app at the moment it looks.
Anything that appears only after an update, a network failure, a permission prompt, a first launch or in
a dialog is outside it by construction, and those are exactly the places an untranslated string survives
for months while the gate reports zero English. Walk the states the app can enter, write down the ones no
gate visits, and keep that list next to the gates instead of reading a green as a clean surface.

### Known gap: strings outside every gate

Two user-visible strings are translated only in the inline tables (`en`, `ar`) and nowhere else. The 96
pack files are keyed by the English source string, so a key they do not carry falls back to English:

| key | English | shipped in | packs translated |
| --- | --- | --- | --- |
| `t_updated` | PRISM was updated | en, ar inline | 0 of 96 |
| `t_packFallback` | Language pack unavailable, showing English | en, ar inline | 0 of 96 |

192 pack entries are owed to the contextualised translator pass. Until they land, a user in any of those
96 languages sees these two in English, and `t_packFallback` can only ever be translated from an inline
table, because the moment it is needed is the moment the pack is missing.
