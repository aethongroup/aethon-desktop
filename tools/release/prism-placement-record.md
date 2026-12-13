# PRISM placement record

The proof for a placement change is `tools/release/prism-placement-measure.mjs` run against the served page,
not a hash of the stylesheet. A hash says the file arrived; it says nothing about where anything sits. The
13,863-byte soft-glass.css that a previous pass recorded as a placement fix is the case in point: the file was
in the tree, in HEAD and served, and its entire placement content was four lines (three topbar buttons at
40px, three transport buttons at 39px at >=481px). The rows underneath still did not line up.

Run:

    node tools/release/prism-placement-measure.mjs --url https://prism-axd.pages.dev/ \
      --widths 390,1440 --locale en --theme light --json /tmp/out.json

Exit 0 means measured, exit 3 means it could not measure (an empty measurement never prints PASS).

## Rules the instrument checks

1. No button overhangs its container's content edge. A button inside a scroll container is not an overhang;
   those are reported as `scrolledCount` and excluded, which is what keeps the emoji picker's 20-52 buttons
   from producing false findings.
2. Every button in a row shares one height (`heightSpread` <= 0.5).
3. One gap value per row. A gap above 40px is a spacer pushing a subgroup to the far edge, reported as
   `spacerGaps` and kept out of the one-scale check.
4. One inset per group: the first and last button of a group sit at the same distance from the container's
   padding box on both edges.
5. Nothing centred unless its block is centred; toolbar and header controls flush to the same edge on every
   screen.
6. Holds at 390 and 1440, light and dark, English and Arabic, with the Arabic group mirrored as a whole.

## 2026-12-13 - one height per row

Before (served page, English, light):

| viewport | row | heights | spread |
| --- | --- | --- | --- |
| 390 | #transportBtns | 44,30,30,30 | 14 |
| 1440 | #topbar | 40,40,36,40,36 | 4 |
| 1440 | #transportBtns | 44,36,36,36,39,39,39 | 8 |

After: `header#topbar>button` one height (40px), `#transportBtns>button` one height (36px at >=481, 30px
below). Measured after the deploy, on https://prism-axd.pages.dev/soft-glass.css (sha256 676198eb...):

| config | buttons | overhang | rows with height spread > 0.5 | rows with more than one gap |
| --- | --- | --- | --- | --- |
| 390 en light | 77 | 0 | 0 | 0 |
| 1440 en light | 86 | 0 | 0 | 0 |
| 390 ar light | 77 | 0 | 0 | 0 |
| 1440 ar light | 86 | 0 | 0 | 0 |
| 1440 en dark | 89 | 0 | 0 | 0 |

Arabic mirrors each group as a whole: #transportBtns reads Tpl, Loop, Mark, Del, Dup, Split, Play (the exact
reverse of the English order) and #topbar reads Export, More, Projects, Redo, Undo.

## Deliberate exception: Play stays first in the transport row

Play is the first control in `#transportBtns`, not the last. This is not an omission and it must not be
"fixed" by a later pass. A media transport row is the one place where the convention puts play/pause first,
and the rule that a primary action should be findable without hunting is served by the convention here, not
violated by it: every transport control a person has used puts play where this one is. The standing rule that
nothing floats or sits in a column of its own unless the app's own design puts it there covers this case
directly. Moving it to satisfy the letter of "primary action last" would break the reason that rule exists.
