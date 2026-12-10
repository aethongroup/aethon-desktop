# Sweeping for the old product name

Two searches were run on this repository in one day and both reported clean on a
tree that was not. What each one cost is worth more than the method.

## The name is written three ways before you even start

- Latin: `Sentrix` in prose, `SENTRIX` in variable and environment names
  (`SENTRIX_ALLOW_PRIVATE` is the name the engine reads; leave it).
- Arabic, as characters: the same name has at least four transliterations in this
  repository - سنتريكس, سينتركس, سينتريكس, سنتركس. A sweep written against one of
  them found one and reported the tree clean.
- Arabic, as escapes: much of the shipped Worker writes Arabic as `\uXXXX`, so a
  search for the Arabic characters finds nothing in files that contain the name.

## What that cost

1. A sweep for the Arabic characters alone missed the whole of `ident-console/src/`
   because every Arabic string there is escaped. Two user-visible strings on the
   download page and two error messages survived the rename because of it.
2. A sweep that added the escaped form but kept one transliteration then missed
   `sentrix-desk-src/CHANGELOG.md`, which is the file the app shows under "What's
   new" and the file release notes come from.

## What the sweep must do

- Match every transliteration, in both scripts, and the `\uXXXX` form of each,
  case-insensitively on the hex digits.
- Run over every tree, not the one that serves the page today.
- Report counts per file, and report zero explicitly, so "clean" is a measurement
  rather than the absence of output.

A rename sweep has to cover every transliteration of the name, in both scripts and
in escaped form, or it reports clean on a tree that is not.

## How a translated label set is checked (PRISM, December 2026)

Written down because every other product will need the same treatment. A filled
cell is not a correct cell, and the acceptance test is "would a speaker notice".

1. **Read the rendered page, not the pack.** Four languages, chosen for coverage
   of word order and script: French, German, Japanese, Spanish. Read the labels
   as the person sees them, in the panel where they live.
2. **When a label reads wrong, go back to the English source first.** Ask whether
   the English could mean two things. "Sale offer", "Countdown timer", "Closing
   card", "Product promo" were all broken English, not broken translations, and
   rewriting the source fixed every language at once. Only then retranslate.
3. **A scan finds what reading cannot reach.** Two checks are cheap and provable
   without knowing the language:
   - lower-case first letters where the rest of the list is capitalised;
   - two different labels carrying one identical value. At least one of them is
     the wrong words, whatever the language says.
   Neither substitutes for reading, and reading cannot cover 96 languages.
4. **Where no confident rendering exists, keep English on purpose** and record it
   in the provenance sidecar as `source: "fallback"` with the reason. That is a
   decision, not a gap, and the served gate counts it as declared rather than
   missing. A wrong translation is worse than English.
5. **State what was read.** "Read in fr/de/ja/es, four values corrected, the other
   92 languages not read" is the honest line. Claiming coverage from a filled
   cell count is how a wrong label ships quietly.

## Decided (main, 10 Dec 2026)

- **English fallbacks, declared, wherever a confident rendering is not on hand.**
  A wrong word in a low-resource language is invisible to us and embarrassing to a
  speaker ("restoration" for Welcome); an English word there is visibly unfinished,
  honest and never wrong. So the fallback goes in and the sidecar records it.
- **Labels, not sentences.** A sentence in English inside another language's screen
  is a broken product, so an unverified machine-filled sentence surface is left
  English by declaration rather than filled with words nobody checked. Same
  mechanism, larger unit.
- **Priority:** the still-English visible strings in the Arabic view come first,
  because Arabic is the one language the owner reads. Then the device gate, then
  the payload, then the 254.
- **Reporting line:** "98 locales, N declared English fallbacks, fr/de/ja/es read by
  a speaker, the rest machine-filled and scanned" - never a claim of coverage.
- **Run the shared-value scan on every other product's packs.** It is provable
  without knowing the language and no amount of reading would catch it.
