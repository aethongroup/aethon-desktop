# v5.162.41 — two sentences that said nothing

## What shipped

The two strings the overview inherited, fixed where they are written.

- **The risk headline leads with the count.** "None of the 1 open request looks likely to expire undecided at
  the pace measured" was grammatical and still read like a machine, and at one request it was the "1 files"
  defect in a sentence. It now opens with the count and then says the thing: "4 open requests, 3 of them
  likely to expire undecided at the pace measured." A single request reads "1 open request, none of them
  likely to expire undecided at the pace measured."
- **The trends headline names its noun and its period.** "Up: 12 against 8" named neither. It reads "Up 12
  from 8 decisions in the last 4 weeks", and the number of weeks is read from the comparison
  (`c.current.weeks`), not typed into the sentence, so a different window cannot inherit these words and lie
  about it. Flat periods read "Flat: 4 decisions in the last 4 weeks, the same as the 4 weeks before"; falls
  read "Down 4 from 8 decisions in the last 4 weeks". The refusal sentence is unchanged.
- **The overview quotes both, unchanged.** The centre was not touched: it still carries each panel's own
  string, which is why fixing the sentence in the panel fixed it in the overview too.

## The 360 edge

At 360 the six tabs do not fit, and a fade over the next pill left its first letters at full opacity: "Tre" was
readable under a gradient. A fade cannot fix that, because the pill starts where the gradient starts, which is
full opacity. So the bar is clipped just after the last complete pill instead: the page measures the pill that
straddles the right edge and clips exactly its visible part, plus four pixels, with an 8 px transition. What
shows at the edge is the last complete pill and a soft edge, and no letter of the next one. The distance is
measured on every layout, not written into the stylesheet, and the test asserts that the clip is at least as
wide as the visible part of the straddling pill at 360.

A swipe is still needed at 360 to reach the sixth tab. That is stated rather than hidden: six panels do not fit
a 360 px bar at a legible size.

## Tests, and what they prove

`scripts/test-v5162-41-sentences.mjs`, 8 groups: the risk headline opens with its count at one request and at
four; all three shapes of the sentence are allowed and no shape begins "None of"; an empty queue still says
what it means; a rise, a flat period and a fall each name their count, their noun and their period; the
refusal still refuses; and the period in the trends headline is read from the comparison, with a check that
the surface does not contain the phrase "in the last 4 weeks" anywhere.

Four older assertions moved with the change: the performance test and the measure test now expect the new
headline shape, and the risk and wiring tests name `plural.js` in their import lists.

Full suite: 49 of 51. The two failures are the pre-existing `test-v520.mjs` and `test-v527.mjs`.

## Not run, and why

Nothing deployed. Both sentences and the 360 px frame were rendered in headless Chrome against a stubbed API.

## Numbering

5.162.41 on the live line, after 5.162.40 (the operations centre), which is committed and waiting on the push
lane. The desk bundle's 57 "(s)" strings are the next release.
