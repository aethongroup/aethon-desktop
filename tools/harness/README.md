# The screen harness

One harness for every product's screen, so nobody builds a second one. It drives headless Chrome over CDP,
renders a page at a phone size, and **proves which page it rendered before it reports anything**.

## The rule this exists for

> A screen test that cannot find the element it is testing for is not a passing test.

Measured 2026-12-23, three times in one night, in three different disguises:

- a run that measured `.subj` while the rows on the screen were `.srow` - every count was zero and the zero was
  filed as a finding;
- a run whose render directory held a page without a build stamp, so the stamp compared as `0.0.0`, lost against
  `1.5.133`, and printed an "update ready" notice over 1.5.136 code - a default that always loses turns a
  missing value into a false finding;
- a run that throttled the connection to make the course slow, which made `app.js` slow too: the document was
  empty, zero blocks, nothing to measure, and the empty result was one line away from being reported as "the
  state does not render".

So the harness refuses to report a screen it cannot vouch for, and it can now reach the state it is testing
instead of hoping to catch it.
And one rule for the pair every report carries:

> A number and a frame reported together must come from the same page.

A step that navigates before it photographs measures one thing and shows another. Measured 2026-12-23: the office
thread's heights came back 68, 68, 68, 68, 68, 67 - correct - and the frame beside them showed the empty thread,
because `run.mjs` navigates again for its screenshot. That is why `seed-shot.mjs` exists: seed, measure and
capture in one page, so the pair is one observation rather than two. If you report a measurement and a picture in
the same breath, take both from the same run and say which run.

## What it refuses (every run, printed whether it passes or fails)

| check | on failure |
| --- | --- |
| the render page's build stamp agrees with `version.json` | `harness: VOID` + exit 2 |
| `app.js` and `styles.css` served byte-for-byte equal the files on disk | `harness: VOID` + exit 2 |
| the selector named by `HEXPECT` is on the screen | `harness: VOID - the state under test did not render` + exit 2 |

A VOID is not a red test about the product. It says the instrument did not look at what it claimed to look at.

## Reaching a state instead of waiting for it

`serve.mjs` serves one chosen file with a chosen body and a chosen delay, and leaves every other byte alone.
That is how a slow course, an empty course, a missing course and a broken course become states you can prove
rather than conditions you hope to catch.

## Use

```bash
HROOT=/tmp/verapp HEXPECT='#doorSlow' \
HSTUB_PATH=/content.js HSTUB_DELAY_MS=9000 HAFTER_RELOAD=2400 \
  tools/harness/go.sh welcome /downloads/door-slow-390.png 390 844 tools/harness/state-measure.js
```

| env | meaning |
| --- | --- |
| `HROOT` | the render directory (must hold the **built** page) |
| `HPORT` `HDBG` | set by `go.sh`; a fresh port every run, because a reused origin inherits a service worker that serves the previous build |
| `HAFTER_RELOAD` | ms to wait after the reload before measuring (default 3000) |
| `HNO_NAME` | leave localStorage empty, i.e. a student who has never signed in |
| `HEXPECT` | CSS selector the run is an acceptance test for |
| `HSTUB_PATH` | the one path to intercept, e.g. `/content.js` |
| `HSTUB_BODY_FILE` | serve this file's bytes instead of the real one |
| `HSTUB_DELAY_MS` | delay that one response |

`state-measure.js` is a ready measure: route, whether `window.CONTENT` exists, the block's id, its title and
sentence, row count and the view's first 140 characters. Write your own and pass it as the fifth argument.

## Recipes proved on 2026-12-23 (alhayat-room 1.5.138)

```bash
# empty course: content.js served with subjects=[]
cat content.js > /tmp/content-empty.js; echo 'window.CONTENT.subjects = [];' >> /tmp/content-empty.js
HSTUB_PATH=/content.js HSTUB_BODY_FILE=/tmp/content-empty.js HAFTER_RELOAD=4000 HEXPECT='#courseEmpty' \
  tools/harness/go.sh subjects /downloads/empty-390.png 390 844 tools/harness/state-measure.js
# -> harness: expected #courseEmpty PRESENT

# slow course: the real content.js, nine seconds late
HSTUB_PATH=/content.js HSTUB_DELAY_MS=9000 HAFTER_RELOAD=2400 HEXPECT='#doorSlow' \
  tools/harness/go.sh welcome /downloads/door-slow-390.png 390 844 tools/harness/state-measure.js
# -> harness: expected #doorSlow PRESENT
```

## Two things it still cannot do

- **A state inside a screen the boot takes over.** A cold landing on a course route is replaced by the door at
  700 ms, so a block written inside the room for the same condition can never render. The harness said so
  (`ABSENT`) instead of a screenshot being filed; the block was deleted.
- **A measure that stops at the edge of what it looked at.** The harness prints numbers; it cannot tell you the
  number answers the question. `.srow` vs `.subj`, bytes vs characters: read the selector you passed.

## Photographing a state the app will not reach on its own

`seed-shot.mjs` (driven by `seed.sh`) seeds a state through the app's own globals, measures it, and captures the
frame **in the same page**. `run.mjs` captures in-page too, as of 2026-12-23: it used to navigate again for its
screenshot, so the office thread's numbers were right (68,68,68,68,68,67) and the frame beside them showed the
empty thread. `tools/harness/check.mjs` fails the build if either step starts navigating before it photographs.

```bash
# seed a six-message office thread into the built page and photograph it
HROOT=/tmp/verapp tools/harness/seed.sh office /downloads/office-390.png 390 844 tools/harness/office-weights.js
# the same page with one stylesheet file swapped, for a before/after pair
HSTUB_PATH=/styles.css HSTUB_BODY_FILE=/tmp/styles-before.css \
  HROOT=/tmp/verapp tools/harness/seed.sh office /downloads/office-before-390.png 390 844 tools/harness/office-weights.js
```

A before/after pair built this way is the same page twice with one rule moved, which is the only kind of pair
worth putting in a report.
