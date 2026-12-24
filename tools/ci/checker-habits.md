# Two habits a check pays for

Written down after the i18n second read of 2026-12-21, because both failures below are the same
failure, and it has now happened three times in one night in three different lanes.

## 1. Say what the comparison means before writing it

A check that answers a slightly different question than the one its name asks will pass, and it will
pass silently. Three instances from one night:

- `i18n-second-read.mjs` compared "the same word" with `!==`, so `"Oferta"` against the pin `"OFERTA"`
  was a contradiction. Four agreements were thrown away as contradictions on the first real run, and
  the count that came out looked like a finding.
- an identical-cell gate compared a pack value to a key without folding case, so a language that
  capitalises differently read as untranslated.
- a lane compared a colour it remembered to a colour it sampled, when the question was what the bytes
  carry.

The fix each time was one line of folding. The habit is the paragraph above the line: write down what
"the same", "equal" or "matches" means for this comparison - case, whitespace, normalisation,
rounding - before writing the expression. If the sentence is hard to write, the check is asking two
questions at once.

## 2. Anything parsed out of a file needs a case where the data contains the delimiter

The sale-proposal mode split a worklist line on commas. One column held a reason with a comma in it -
"a hall, a living room" - so every column after it shifted, and the file, written on another machine,
carried a CRLF, so the status column read `question\r` and matched nothing. The mode reported "no SALE
row still marked question" and exited 3: a correct file, read as no file, silently.

Two defences, both cheap:

- split quoted fields with a reader that honours quotes, never `String.split(',')`;
- strip a trailing carriage return before comparing a value, and have a fixture whose data contains
  the delimiter.

The general rule: a parser needs a test case where the data is hostile to the format. A file written
by someone else is data.

## Ask the CSSOM which rule wins, before changing a rule

2026-12-21, three times in one night on ORBIT's dock. A rule that is not in the stylesheet at all looks
exactly like a rule that loses, and a rule that loses looks exactly like a rule that was never written:

- a declaration removed from the middle of a rule looked like a layout bug until the computed style showed
  `left:0` with `transform:translateX(-50%)` still applied;
- a planted fixture selector lost to the page's own `html[data-tbfloat="1"] #mdock` and the gate stayed
  green - the plant needed the doubled id, not a different colour;
- a new rule inserted before a later stylesheet was silently overridden, and a media query with the wrong
  height bound never applied at all.

The check that settles all three is the same and takes one call: walk `document.styleSheets`, keep the rules
whose `selectorText` matches the element and whose style sets the property in question, and read them in
order. If the rule you wrote is not in that list, it is not in the document; if it is in the list but not in
the computed style, something after it wins. Neither is a matter of opinion.

## Present and not running looks exactly like not working

2026-12-21, three times in one night, all while wiring one query parameter into seven products:

- a `<style>` block inserted before a later stylesheet was parsed, matched, and overridden - the rule was
  there and had no effect;
- a `<script>` at the end of CORTEX's page was in the DOM, parsed, syntactically valid, and never ran,
  because the page's CSP names every inline script by sha256 and this one had no hash. Every input measured
  the app's default and it read as "the parameter does nothing";
- a last-word script that did run was still overwritten, because the app re-applied its own theme after it.

The check that separates them is the same shape every time: ask the runtime what it actually has. The CSSOM
for a rule (`document.styleSheets`, in order), the built page for a script (does the CSP name its hash), and
the settled state for a value (read it seconds after load, not on the first paint). "Measured on the tree"
has to mean the state the user ends up in, not the state the first frame shows.

## A difference in what the reader could see is not a difference in the thing

2026-12-24 produced five of these in one day, each reported as a fault in the product:

- `build.json` was called broken because it has no `build` or `files` field - it never had them; that is
  orion-web's document, and the reader asked for another document's shape;
- the parity block was called wrong because the key it looked for was named differently in the feed;
- a retired row's `successor` read as null because the feed calls the same fact `door`;
- a release was reported free because the page walk stopped at a written-down cap and called three pages the
  list;
- a windowed generation was reported as dropping 36 fields, because it was compared with a full read it could
  not see.

The rule: before reporting that a document disagrees, says nothing, or has lost a field, ask whether the reader
could see the thing at all. A key you cannot find is a fact about the reader before it is a fact about the
document. A count of part of something is not a count of it. A window that cannot reach a release cannot speak
about that release. And the repair belongs in the reader - never in loosening the check that caught it.
