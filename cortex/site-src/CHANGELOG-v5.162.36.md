# v5.162.36 — predictive risk on the approval queue

## What shipped

The v5.81 risk engine had no surface. `public/risk-forecast.js` was in the tree, tested on its own
(`scripts/test-v581-forecast.mjs`, 30 groups) and imported by nothing, so the only thing it could do was
prove itself in a test. This release gives it a surface where the work is: beside the approval queue, on
the page a person actually loads.

- **The panel.** Beside `Decision intelligence`, a `Risk forecast`: a line saying what the forecast is
  and is not, the queue counts, the pace it measured, and up to five requests ranked by how likely each
  is to expire undecided, each with the drivers that produced its number and the request it is about.
  Then any cross-cutting pattern, and the limits the forecast works under. A `Refresh forecast` button.
- **The adapter.** `public/risk-surface.js`, pure and tested: it maps the approvals this auditor can see
  into the engine's rows, maps the decisions this auditor recorded into the engine's completion events,
  and calls `buildRiskForecast` unchanged. `public/risk-forecast.js` is not modified by this release.
- **Nothing acts.** The panel reads `GET /v1/auditor/approvals` and `GET /v1/auditor/decisions` and posts
  nothing. It cannot approve, reject, defer, vote or expire anything. Acting on a request stays in the
  approval queue, by a person, through the route that was already there.
- **No route, no table, no migration.** The worker is not touched. The two feeds the panel reads are the
  two that already exist.

## The two mappings, stated because they are the whole honesty of the release

1. **A request is a row with a deadline: its expiry.** A request that is already decided or already
   expired is terminal and never enters the queue, because "at risk of expiring" cannot be true of
   something that has already expired. This is the defect the tests plant: the engine will happily rank a
   row past its date as `late` if the adapter lets it through, so the adapter maps the status and a test
   asserts the expired request is absent from the queue.
2. **A recorded decision is the completion event for the pace.** It is the only completion this page can
   observe, and it is this auditor's own. A recorded decision is a statement of intent, not a vote, and it
   does not move the request. The panel says that in its limits, in those words.

The engine's sentences are relabelled on the way out — "task" becomes "request", "completed" and
"completions" become "recorded decisions", "completion pace" becomes "decision pace" — because a card that
tells an auditor "5 active tasks" beside a queue of requests is a small untruth that makes the numbers
untrustworthy. A test asserts that no task word and no completion word survives anywhere on the surface.

## When no probability is offered

The engine refuses a probability when the pace cannot support one: fewer than three recorded decisions in
eight weeks, fewer than four weeks of history, or no observed variation in the pace at all. In that case
every request carries `pLate: null`, the panel says `No probability is offered: <reason>. The queue above is
unchanged.` and the raw queue is still shown. A forecast that invents a number out of an empty history
would be worse than no forecast.

## Tests, and what they prove

`scripts/test-v5162-36-risk.mjs`, 16 groups, all passing:

- a recorded decision maps to a completion event with no deadline of its own; a decision with no usable
  time, a future time, or an id the record route would refuse is dropped;
- an expired request and a decided request never enter the queue, and the open count is the active queue,
  not every row seen;
- every ranked request names a request that is in the queue, by id;
- the pace counts exactly the decisions inside the trailing eight weeks, and one older than the window is
  outside it;
- no pace means no probability for any request, the refusal names its reason, and the gap is stated;
- a queue behind a real pace gets probabilities, the nearest expiry behind five others is at risk, and a
  request far in the future behind a healthy pace is not;
- the module is inert (no `document`, `window`, `fetch(`, storage, `new Date(`) and imports only the risk
  engine and the row mapper;
- neither feed is mutated and the same input gives the same output;
- the surface prints the engine's version, its own version, and the limits including where the pace comes
  from;
- the relabelling is exact on the engine's own sentences, and no task or completion word survives anywhere;
- **the fixture discriminates**: the same assertion that the real adapter passes is run against a planted
  row that keeps an expired request active, and the engine is shown ranking it as `late` — so the test is
  measuring the mapping and not the engine.

`scripts/test-v5162-36-measure.mjs`, 5 groups, all passing, rendered in headless Chrome at 420 and at
1280: five rows and one advisory sentence at both widths; no "(s)" and no ISO date in the rendered text;
and **the measure counted the way a reader meets it** - every character's own rect walked and grouped by
line, asserting the longest rendered body line at 1280 is 60-72 characters. It is 65 at a 390 px column.
The first attempt at this cap was `max-width:68ch`, which is the width of the digit zero and not of the
average character: it rendered a 97-character line and looked correct in the CSS. The unit is now `em`
and the assertion is in characters, so the check and the page are the same number.

`scripts/test-v5162-36-wiring.mjs`, 13 groups, all passing: the panel exists after the decision panel,
starts hidden, is revealed and loaded on sign-in, has its own refresh; the disclosure is in the page; the
forecast's own body calls only the two GET feeds and posts nothing; no task route, board or grid
reappears in the page or the worker; the surface imports only its two modules and the worker imports
neither; a failed engine import degrades to a sentence with the queue unaffected; an empty queue and a
refused probability both have words; the limits are printed; the dependencies are unchanged; the version
moved forward.

The existing suite was run as well: 43 of 45 `scripts/test-v5*.mjs` pass. The two failures are not this
release and were failing before it: `test-v520.mjs` stops on `ERR_IMPORT_ATTRIBUTE_MISSING` (a JSON import
attribute the current Node refuses), and `test-v527.mjs` fails inside `src/cloud-sync.js`, which this
release does not touch.

## Presentation, corrected against the rendered page

The first render passed its own tests and was wrong on screen. Four corrections, each now held by an
assertion rather than by reading the image: every count the engine emits is pluralised ("1 request",
"0.1 weeks", "1 day") instead of "(s)"; the five identical "100%" cards became a headline that says the
one true thing about the queue once, with compact rows carrying what distinguishes them (time left, work
ahead) and the arithmetic behind a collapsed Why; the doubled advisory line is one line; and the reading
column is capped so the longest line at 1280 is 65 characters.

## Not run, and why

The Worker runtime, real D1, a live auditor session and the deployed CORS path. The panel was rendered in
headless Chrome against a stubbed API to prove it draws; that render is not a deployed session either.
Nothing is deployed by this release, and the site deploy belongs to the site lane.

## Numbering

5.162.36, the next number on the live line (the tree and the live site were both 5.162.35). The desktop
and Android lines are unaffected.
