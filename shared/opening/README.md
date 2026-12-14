# The DATUM opening

One component, taken by every program. It plays one settle and then holds while the
app loads, with the progress line running the whole time.

## Use

```html
<link rel="stylesheet" href="shared/opening/datum-opening.css">
<script src="shared/opening/datum-opening.js"></script>
<div class="datum-open" lang="en" style="--datum-open-size:64px;--datum-open-ground:#0a0d14;--datum-open-ink:#eef2fb"></div>
<script>var open = new DatumOpening(document.querySelector('.datum-open'));</script>
```

Call `open.release()` when the app is ready. Nothing in the component waits on the
network: the lockup is in the first paint, so a slow machine sees the mark rather than
a blank screen, and the progress line keeps moving until `release()`.

## The three decisions

**The mark stands in for the A.** In Latin the word is `D [mark] T U M`; the mark is
`.92em` of the word size, so it holds the same optical weight as the letters beside it
without becoming a block. It is sized in `em`, so the whole lockup scales with one value.

**Arabic leads with the mark instead of replacing a letter.** Arabic is cursive: putting
a mark inside `داتم` would break the join and read as a typographic error rather than a
trick. So the Arabic lockup turns vertical - mark above the name, label under it - which
reads as the same idea (the mark is the first thing, the name follows) in the direction
Arabic already reads.

**Colour is inherited, never set per app.** The component draws everything in
`currentColor` and takes its ground from `--datum-open-ground` and ink from
`--datum-open-ink`. Measured on near-black, navy, cream, green-black and brand blue, the
pair reads on all five. It breaks on a mid-tone ground (around `#8a8f99`): white ink on
grey is the one combination that fails, and no component can fix it - the app's ground
has to be dark enough or light enough for the ink it declares.

## Sizes

Measured at 14, 16, 18, 20, 22 and 24 px on the dark ground, one to one and then
enlarged to inspect: at 14 and 16 px the mark's gaps close and the word reads as
`D` + a smudge + `TUM`, at 18 px the gaps are back and the word reads, and it is clear
from 20 px up. **The floor is 18 px.** Below it the component switches itself to
`datum-open--mark-only`: the mark alone at 1.6em with the label, rather than a wordmark
that has stopped being a word.
