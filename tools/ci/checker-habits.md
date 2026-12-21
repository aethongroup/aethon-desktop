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
