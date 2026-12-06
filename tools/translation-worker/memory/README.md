# Translation memory builder

Builds the group-wide translation memory from the locale files already in this repo, so a batch
reads its corpus instead of calling the model for strings the group has already translated.

Run: `python3 build.py` (writes `out/`, which is not committed).

Two layers, kept apart on purpose:
- `glossary` - decisions. One agreed rendering per term per locale, used by every product. The
  company rename lands here and nowhere else.
- `strings` - translations. Same English sentence, rendered per locale, across every product.

`glossary-terms.json` holds the approved term scope: the CORTEX glossary keys, product names,
protocol tokens, the state words, and brand names. Brand names are the single exception to the
Latin-leftover gate, because a brand is meant to stay Latin.

## Numbers this produced on the current corpus

- Pairs the group needs: 165,152. Served from memory and passing the cheap guards: 145,433.
  Refused by the guards: 1,935. Absent entirely: 17,784.
- With the builder's own brand list: served 144,672, refused 8,899. The difference is brand terms
  the guards would otherwise refuse, which the glossary now decides.
- Glossary: 730 decided, 60 conflicts (two products disagree on the rendering of the same term),
  2,122 absent.

## Honest limits

- A guard can reject a good translation and cannot tell a loanword from a wrong sense on a
  one-word round trip. A refusal costs a model call, not a bad string; a gap is not a defect.
- A refused memory hit is counted as a refusal, separately from an absent pair. The report keeps
  three numbers per locale: served and passing, refused, absent.
- The memory only knows what is already in the repo. A new key is absent by definition, which is
  why strings are translated when a product needs them, not in bulk ahead of time.
