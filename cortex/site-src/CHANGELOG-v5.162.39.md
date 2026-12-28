# v5.162.39 — one panel at a time on a phone

## What shipped

The portal at 390 was five panels stacked in a document 4,400 px tall. The performance panel began 4,418 px
down, which is a panel nobody scrolls to. This release puts the five panels behind a tab bar at phone width:
Queue, Decisions, Risk, Plan, Performance, one on screen at a time, the last one remembered. At desktop
width nothing moves: the same stack, no tab bar.

- **The bar.** `nav#panelTabs`, five buttons with `role="tab"` and `aria-selected`, shown only under 900 px.
  It sits above the panels, so the selected panel starts below it and not below the whole document.
- **The panes.** The five panels carry `class="pane"`. Under `body.tabbed`, `.pane:not(.active)` is
  `display:none`. The class is toggled by one function, `applyTabs()`, which also owns the bar's visibility
  and the selected state, so a resize cannot leave a bar with no panes or panes with no bar.
- **The memory.** The chosen panel is kept in `localStorage` under `cortex.auditor.pane`, read at load and
  validated against the five known ids. Selecting a tab scrolls to the top, so a panel opened from a scrolled
  position starts at the top of the screen.
- **The sign-in fields step aside.** They used to stay on the page after sign-in and push the first panel to
  817 px: the tab bar landed just under the fold and the assertion passed by 27 px. They are now hidden once
  there is a session and restored on sign-out. The first panel now starts at 386 px at 390.

## Why the tab, and not a shorter page

The panels answer different questions and an auditor reads one at a time on a phone. Collapsing them into
accordions keeps the whole document and the scroll; a tab bar is the one arrangement where the panel a person
opened is the panel they see. The desktop keeps the stack because at 1280 the queue and the decisions share a
two-column row and the three later panels read as a sequence under it.

## Tests, and what they prove

`scripts/test-v5162-39-tabs.mjs`, 12 groups, all passing, in headless Chrome against a stubbed API:

- the tab bar is visible at 390 and hidden at 1280;
- the bar is one row of five at 390, `nowrap`, with no scrollbar showing and no tab cut off;
- nothing sits under the selected tab: the notifications are visible on Queue and on no other tab, and they
  are inside the queue panel in the DOM;
- exactly one panel is visible at 390;
- each of the five tabs selects its panel, hides the other four, and marks itself selected;
- **the selected panel's top is inside the first 844 px of the document, whatever the tab** (386, 385, 386,
  391, 386 measured);
- the choice survives a reload (`cortex.auditor.pane` = the last tab);
- all five panels are visible at 1280 with no tab bar;
- the desktop layout is intact: queue and decisions in the two-column row, risk, plan and performance below it
  in that order.

The test waits for the state the page settles into, not the first moment it looks ready: at 1280 the bar is
revealed with the panels and then hidden again by `applyTabs`, and a check between those two reads a bar that
is about to go.

## Not run, and why

Nothing deployed. The five tabs and the desktop were rendered in headless Chrome against a stubbed API.

## Numbering

5.162.39 on the live line, after 5.162.38 (the performance surface). Both are committed and waiting on the
push lane.

## Four corrections from the frames

The first phone frames were right about the arrangement and wrong about four things a person would see.

- **The bar wrapped.** Five tabs broke into four and one, and the stranded `Performance` read as an accident
  at the top of every screen. It is one row now: `flex-wrap: nowrap`, no visible scrollbar, and the labels
  shortened to Queue, Decide, Risk, Plan, Trends so all five fit at 390 without being cut (308 px of content
  in 308 px of bar). The bar still slides rather than wraps if a sixth panel ever arrives.
- **A tab must name what is behind it.** The performance tab was labelled "Pace" while the heading under it
  said "Performance": one number, and two names for one thing, adjacent on the same screen. Both read **Trends**
  now, which is what twelve against eight with weekly counts and a noise floor is. The engine keeps its own
  name; a person reading the portal does not need it. The test asserts the tab label and the heading agree for
  all five panels.
- **The header was developer documentation.** "Independent auditor sign-in and MFA enrollment. Use the API
  origin supplied by your CORTEX administrator." was a README paragraph repeated above every tab. It now
  reads "For independent auditors. What you record here is yours alone, and nothing here decides a report."
- **The queue card printed a raw UUID.** `Request 00000000-0000-4000-8000-000000000001` sat in the first line
  of every card, where the org, the report and the expiry already identify the request. It is gone; the
  identifier is still what the decision route is called with.
- **Governance notifications moved inside Queue.** They used to be a section after the last panel, which meant
  every tab had something under it. They are now part of the queue panel, so a tab is a complete view.

- **A short panel floated mid-screen.** `body` centred the panel vertically, so on a tab whose content is
  shorter than the phone the card sat with a band of nothing above it. It starts at the top now, on both
  widths.

## The date form, closed on the rest of the page

The first render of the phone frames showed `Expires 12/29/2026, 2:00:00 PM` on a queue card, and the sign-in
status line and the notification rows said the same. The page's one date form is day then month ("29 Dec"),
and the queue card, the status line and the notification rows were the last places that ignored it. They now
use it. The tabs test asserts it for every tab: no visible panel text matches a US or an ISO date at 390.

## Four old assertions, widened

The tab bar gives the panels a second class, so `id="riskPanel" class="hide"` became
`class="hide pane"`. Four older tests matched that attribute exactly and failed on the extra class rather
than on anything the panel does: the risk wiring, the plan, the performance and the v5.162.5 decision wiring.
Each now asserts that `hide` is one of the panel's classes, which is what those tests meant. The full suite is
47 of 49 passing; the two failures are the pre-existing `test-v520.mjs` and `test-v527.mjs`.
