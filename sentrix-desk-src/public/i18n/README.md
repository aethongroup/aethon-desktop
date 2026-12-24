# SENTRIX i18n packs

## What is in this directory

Three packs: de, fa and ug. `en.json` is the source, 275 strings under `strings`, and `manual/` holds
the hand-written pages. Measured on this tree on 2026-12-24 against those 275 English strings,
counting a cell as translated when the pack carries it with a non-empty value that differs from the
English:

| pack | keys it carries | translated | byte-identical to English | English key it does not carry |
| --- | --- | --- | --- | --- |
| de | 277 | 267 (97.1%) | 8 | 0 |
| fa | 275 | 272 (98.9%) | 3 | 0 |
| ug | 275 | 253 (92.0%) | 22 | 0 |

No language here is designated to stay English, and none of the eight Latin-script languages this lane
has the least curated material for (Kurdish, Latin, Malagasy, Esperanto, Cebuano, Shona, Hawaiian,
Maori) has a pack in this directory yet. The one "stays English" decision in this fleet is about
terms, not languages: the twenty interface nouns that no free curated source carries stay English in
every language, recorded with its evidence in `tools/release/i18n-glossary/README.md`.

## Where the words come from

Concrete nouns: en.wikipedia interlanguage links, one curated title per language.
Interface vocabulary: the Microsoft Terminology Collection, with the chosen sense and the reason in
`tools/release/i18n-glossary/microsoft-terms.json`. A one-word label is decided once per language in
the per-locale glossary file where one exists; the machine value in a pack is unreviewed and is not a
decision.

## The rules a pack must keep

- A product name stays Latin in every language (`tools/release/i18n-product-names.mjs`).
- Placeholders survive a translation unchanged (`tools/release/i18n-placeholders.mjs`).
- Arabic is hand-written, never machine.
