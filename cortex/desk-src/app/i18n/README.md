# CORTEX site i18n packs

## What each pack carries, language by language

No language in CORTEX is designated to stay English. The eight Latin-script languages this lane has
the least curated material for - Kurdish, Latin, Malagasy, Esperanto, Cebuano, Shona, Hawaiian and
Maori - each carry a translation. Measured on this tree on 2026-12-24 against the 1,172 English keys
in `en.json`, counting a cell as translated when the pack carries it with a non-empty value that
differs from the English:

| pack | keys it carries | translated | byte-identical to English | English key it does not carry |
| --- | --- | --- | --- | --- |
| ku | 1,153 | 1,126 (96.1%) | 27 | 19 |
| la | 1,152 | 1,113 (95.0%) | 39 | 20 |
| mg | 1,155 | 1,046 (89.2%) | 109 | 17 |
| eo | 1,161 | 1,145 (97.7%) | 16 | 11 |
| ceb | 1,158 | 1,017 (86.8%) | 141 | 14 |
| sn | 1,153 | 846 (72.2%) | 307 | 19 |
| haw | 1,153 | 1,127 (96.2%) | 26 | 19 |
| mi | 1,153 | 1,120 (95.6%) | 33 | 19 |

The cells byte-identical to the English are the untranslated ones, and they are the debt: 307 in
Shona and 141 in Cebuano are the two largest here. No pack in this tree is a declared English
fallback, and no file in it says one should be. What the provenance records say about all eight is
the truth about them: source unknown, engine not recorded, reviewed false
(`i18n/provenance/<code>.provenance.json`), and the site's notice tells the reader that the language
is translated automatically and may read awkwardly in places.

The one "stays English" decision in this fleet is about terms, not languages. The twenty interface
nouns (Padding, Card, Section, Heading, Admin and the rest) that no free curated source carries stay
English in every language, and that is recorded with its evidence in
`tools/release/i18n-glossary/README.md`. Where a language has a curated rendering for those nouns the
per-locale glossary file carries it (`ku`, `la`, `mg` and `eo` have one today; the other four do not).

## Where the words come from

Concrete nouns: en.wikipedia interlanguage links, one curated title per language.
Interface vocabulary: the Microsoft Terminology Collection, with the chosen sense and the reason in
`tools/release/i18n-glossary/microsoft-terms.json`. A one-word label is decided once per language in
the per-locale glossary file where one exists; the machine value in a pack is unreviewed and is not a
decision. At label size the engines produce nonsense and agree with each other about it.

## The rules a pack must keep

- A product name stays Latin in every language (`tools/release/i18n-product-names.mjs`).
- Placeholders survive a translation unchanged (`tools/release/i18n-placeholders.mjs`).
- Arabic is hand-written, never machine.
