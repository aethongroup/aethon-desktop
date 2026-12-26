# LUCID i18n packs

## What each pack carries, language by language

Eight Latin-script languages are the hardest for this lane: Kurdish, Latin, Malagasy, Esperanto,
Cebuano, Shona, Hawaiian and Maori. Neither free source reaches them. The Wikipedia interlanguage
links give concrete nouns but not interface words, Microsoft's terminology archive ships no file for
them, and two machine passes disagreed with each other there more than anywhere else (up to 63% of
sampled cells).

That is a gap in the sources, not a decision about the languages. Measured on this tree on
2026-12-26 against the 336 English keys in `i18n-src.json`:

| pack | keys it carries | translated | byte-identical to English | English key it does not carry |
| --- | --- | --- | --- | --- |
| ku-TR | 331 | 325 (96.7%) | 6 | 5 |
| la | 328 | 321 (95.5%) | 7 | 8 |
| mg-MG | 331 | 326 (97.0%) | 5 | 5 |
| eo | 332 | 329 (97.9%) | 3 | 4 |
| ceb-PH | 331 | 305 (90.8%) | 26 | 5 |
| sn-ZW | 251 | 22 (6.5%) | 229 | 85 |
| haw-US | 253 | 23 (6.8%) | 230 | 83 |
| mi | no pack | - | - | 336 |

Two of the eight are declared English fallbacks, and that is the decision, with its reason: the
translation provider has no m2m100 code for Shona or Hawaiian, and the name-based route returns
phonetic transcription for Hawaiian, so every value is the English source on purpose and the locale
renders readable English instead of IPA or nothing. `tools/release/lucid-web-i18n-origin.json` declares it and each
of those two packs says it in its own header. Maori has no pack at all, so it reads English until one
is written.

The other five are machine translations, unreviewed, and each header says so. They are not English
with a label: 91% to 98% of the interface differs from the English source.

The one "stays English" decision in this fleet is about terms, not languages. The twenty interface
nouns (Padding, Card, Section, Heading, Admin and the rest) that no free curated source carries stay
English in every language, and that is recorded with its evidence in
`tools/release/i18n-glossary/README.md`. Where a language has a curated rendering for those nouns,
the per-locale glossary file carries it (`tools/release/i18n-glossary/ku.json` and its neighbours).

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
