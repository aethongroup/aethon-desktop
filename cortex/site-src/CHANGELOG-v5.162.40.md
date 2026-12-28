# v5.162.40 — the operations centre: five panels, one screen, and no new number

## What shipped

v5.84, the operations centre, on the portal that exists. A new first panel, **Overview**, and a first tab of
the same name, that shows one row per panel — Queue, Decide, Risk, Plan, Trends — and opens it.

The rule this release is built around is the one that makes a screen like this dangerous: a screen that
composes four other screens is the easiest place in the product to invent a fifth meaning. So the centre
computes nothing.

- **It quotes.** `public/operations-engine.js` calls the four panels' own surfaces — `decisionSurface`,
  `riskSurface`, `planView`, `performanceView` — and carries their own headline strings and their own counts,
  unchanged, each labelled with the panel it came from. There is no aggregate, no score, no ranking and no
  colour that could read as a verdict. The rows are the panels, in the panels' words.
- **A refusal stays a refusal.** Where a panel refuses — no plan written, too few decisions to compare, no
  recommendation in the queue — the centre prints that panel's refusal sentence, not a zero. A zero is a
  number; "Not enough recorded decisions to compare." is the truth.
- **The queue's line.** The queue panel had no number of its own, so it now prints one: "3 open requests, 3
  with an expiry." The centre's queue row prints the same string from the same exported function, so the two
  cannot drift, and the test compares them.
- **A row opens its panel.** On a phone that is the tab; on a desktop, where there are no tabs, it scrolls the
  panel into view. The Overview is the panel a session opens on, and the last tab chosen is still remembered.
- **Six tabs.** The bar now carries six. It was already `nowrap` with a hidden scrollbar, so it slides rather
  than wraps; the first tab is fully visible at rest and the chosen tab is brought fully into view when it is
  selected. That is the case the v5.162.39 note anticipated.

## Corrections from the frames

- **Three primaries became one profile slot.** MFA status, Set up authenticator and Sign out were three filled
  buttons stacked in the body above the tabs. They are now one pill at the top right: the signed-in address,
  a dot for the MFA state, and **Settings**, which opens a sheet holding the MFA state, both MFA actions and
  Sign out. The dot is green when MFA is on, amber when it is off, grey when the state could not be read. On a
  phone the pill sits under the title rather than off the edge of the panel.
- **The screen stopped explaining itself.** "Advisory only. Every line here is another panel on this page,
  quoted in that panel's own words..." was the constraint talking, not the product. It is one line now: "One
  line per panel. Open one to see it." The limits line is one line too. The proof that the numbers are quoted
  lives in the tests, where it belongs.
- **One plural rule.** `public/plural.js` exports `plural`, `countOf` and `verb`, and the sentences that print
  a count ask it instead of writing their own ternary - or, worse, writing "task(s)" and leaving the reader to
  choose. Routed through it: the risk forecast (three sentences that printed "(s)" or a fixed plural), the plan
  engine (three), the performance statement, the decision engine's quality notes, and the queue line. The audit
  found 57 more "(s)" strings in `public/app.js`, the desk bundle; they are named as an exception in the test
  rather than fixed here, because the desk is its own release.
- **The sixth tab is not cut through a letter.** Six labels now fit at 390: the panel padding drops to 18 px and
  the tabs are 13 px with 4 px of side padding, measured at 320 px of content in a 320 px bar. Below 390 the bar
  slides, and the fade is wide enough (44 px) to dissolve a partial pill instead of showing half a glyph.

## Tests, and what they prove

`scripts/test-v84-operations.mjs`, 16 groups, all passing.

- The risk, plan, trends and queue rows are **character-for-character** the strings those panels produce from
  the same fixture; the decisions row carries the decision panel's own top recommendation and its own score.
- With a quiet fixture the centre quotes the refusals: "No plan has been written yet.", "Not enough recorded
  decisions to compare.", and the decision panel's own no-recommendation sentence — and prints `null` where a
  number would be invented.
- **Every number in the centre is a number one of the four panels already printed.** The test builds the set
  of those numbers and fails on any value that is not in it, which is what a new aggregate would be.
- One row per panel, in the panels' order, each with the id of the panel it opens.
- The engine and the surface reach nothing outside the page: no `fetch`, no `document`, no storage.
- The same feeds give the same centre twice.
- In headless Chrome at 390: the Overview is the first tab and the first panel, it is open on sign-in, it
  starts inside the first 844 px, it draws one row per panel in the panels' own words, the queue panel and the
  overview print the same queue line, and pressing a row opens that panel inside the first 844 px.

`scripts/test-v5162-40-plural.mjs`, 8 groups: one is singular and zero and two are plural; a count and its
noun come out together; a count that is not a number reads as zero rather than "undefined"; the queue line,
the risk headline, the plan detail and the trends statement all agree with their counts at one; and no engine
or surface writes "(s)" in a template literal any more, with `app.js` named as the one exception.

The v5.162.39 tab test was extended, not duplicated: six tabs, still one row, still no visible scrollbar, the
first tab fully visible at rest, the selected tab fully visible for every tab, and the heading of every panel
matching its tab label — including Overview.

The measure test had to be repaired for the same reason the tabs arrived: at 420 it was measuring hidden
panels, so it now removes the tab layer before it measures a panel's own layout. The tab behaviour is the tabs
test's job; this test's job is the panel.

Full suite: 48 of 50. The two failures are the pre-existing `test-v520.mjs` and `test-v527.mjs`.

## Not run, and why

Nothing deployed. The overview, the phone tabs and the desktop were rendered in headless Chrome against a
stubbed API.

## Numbering

5.162.40 on the live line, after 5.162.39 (the phone tabs), which is committed and waiting on the push lane.
