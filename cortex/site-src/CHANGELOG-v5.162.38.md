# v5.162.38 — performance over the auditor's own record, and the refusal that comes first

## What shipped

v5.83, Advanced Performance Intelligence, on the surface that exists: beside the decisions, the risk
forecast and the plan, a `Performance` panel that compares the decisions this auditor recorded in the last
four weeks with the four before, and does nothing else.

- **The engine.** `public/performance-engine.js`, pure and tested: eight weekly buckets (newest week
  first, none partial), two four-week periods, a verdict, and a stated counting noise.
- **The refusal.** Below `PERFORMANCE_THRESHOLDS.minPerPeriod` decisions in either period, or with
  decisions in fewer than two weeks of a period, there is no verdict, no change, no noise and no series:
  one sentence carrying the counts that produced it. A burst in one week is not a period, even when its
  total clears the floor.
- **The noise floor.** Above the floor, a difference smaller than the square root of the two counts added
  together is called flat, not a trend. The sentence prints the floor it was measured against, so "up" is
  a claim a reader can check.
- **The surface.** `public/performance-surface.js` maps the two feeds the other panels read and returns
  `bars: []` whenever the comparison is insufficient. The panel draws the series only behind
  `if (v.sufficient)`, and clears the block first, so a refusal cannot leave the previous series on screen.
- **Nothing acts.** The panel posts nothing, reads no route that acts, and adds no route of its own. No
  migration, no new dependency.

## Why the refusal is the feature

A trend line through two points is the easiest lie a dashboard tells, and this surface has the least data
of any on the page: the only completion it can see is a decision its auditor recorded. So the honest
answer for a quiet period is "not enough recorded decisions to compare", printed alone. The limits line
says the same thing in the same words: what the numbers cannot know, and that only this auditor is
visible.

## The screen, after three corrections

The first render was measured and wrong in the way only a render shows. The headline was the whole
sentence, five lines at 420 px, which pushed the chart down the panel; the number is now the headline
("Flat: 4 against 4") with the sentence underneath in body size. The bars are drawn inside the page's own
24 px padding, and the count column carries a minimum width and tabular figures so a two-digit count cannot
clip. And the chart sits 174 px into the panel at 390 and 420, measured from the DOM.

The panel's position on the page is a separate fact, and it is stated rather than hidden: at 420 it begins
4418 px down the document, because it is the fifth panel after the queue, the decisions, the risk forecast
and the plan. Whether that is the right order on a phone is a product decision, not a measurement, and it
has not been taken here.

## Tests, and what they prove

`scripts/test-v5162-38-performance.mjs`, 15 groups, all passing: a bucket is a full week and a row outside
the window is not in it; the two periods are four weeks each; below the floor there is no verdict, change
or noise, and the reason carries the counts; a burst in one week is refused even above the floor; the
refusal names no direction; a drop beyond the noise is down; a difference inside the noise is flat; a rise
beyond it is up and prints the floor; the noise grows with the counts; sufficient data draws eight bars
with counts; **insufficient data draws nothing at all**; the limits name what the numbers cannot know; both
modules are inert and import only what they claim; the page draws the series only behind the sufficiency
check and posts nothing.

The measure test (`test-v5162-36-measure.mjs`, now 7 groups) was extended rather than duplicated: it
stubs a feed with too few decisions, renders the page at 420 and 1280, and asserts that the performance
panel shows the refusal sentence and zero bars at both widths. That is the same instrument that counts the
reading column and the date forms, so a fourth date format or a chart drawn from nothing both fail there.

The rest of the suite was run: 46 of 48 `scripts/test-v5*.mjs` pass. The two failures are the pre-existing
ones - `test-v520.mjs` (a JSON import attribute this Node refuses) and `test-v527.mjs` (inside
`src/cloud-sync.js`).

## Not run, and why

Nothing deployed. The panel was rendered in headless Chrome against a stubbed API at both widths, in both
states: refused, and sufficient with bars.

## Numbering

5.162.38 on the live line, after 5.162.37 (the planning surface), which is committed and waiting on the
push lane.
