# What is in the untranslated baseline, and what takes it out

`tools/untranslated-baseline.json` is the ratchet guard-untranslated reads: it may shrink, and it fails on
anything new. These entries are named here so the count is a list rather than a number, and so the next
person knows which ones are a fallback and which are a debt.

## Notifications from CORTEX and your apps appear here.

Six packs fell back to English on 2026-12-10 rather than shipping what the translation route returned for
this one key. Each route result was unrelated text, not a translation:

| pack | what came back | end condition |
| --- | --- | --- |
| ga | a sentence about a planned refurbishment of 22 schools | a real Irish translation, checked by a reader |
| kk | a Russian headline about industrial development | a real Kazakh translation, checked by a reader |
| kn | a prompt to share a game and get updates | a real Kannada translation, checked by a reader |
| ne | a sentence about working as an extra on a film | a real Nepali translation, checked by a reader |
| or | a line about not eating ginger | a real Odia translation, checked by a reader |
| uz | "o'z o'z o'z..." repeated | a real Uzbek translation, checked by a reader |

`tools/funcword-baseline.json` carries the same six for guard-funcwords, for the same reason: the value is
English, so the pack trips the English-function-word rule until the cell is translated.

The end condition is the same for all six: a translation a person can read and confirm. The entry comes
out of the baseline in the commit that writes that translation, and the count only shrinks.
