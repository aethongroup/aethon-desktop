# CORTEX site i18n packs

## Languages that stay English, and why

Eight Latin-script languages in this fleet - Kurdish, Latin, Malagasy, Esperanto, Cebuano, Shona,
Hawaiian and Maori - have no curated interface vocabulary in either free source the language lane
could reach: the Wikipedia interlanguage links give them concrete nouns but not interface words, and
Microsoft's terminology archive ships no file for them. Two independent machine passes disagreed with
each other in those languages more than anywhere else (up to 63% of sampled cells).

So the interface words stay English in those languages. That is a decision, not an unfinished pack,
and it is recorded with its evidence in `tools/release/i18n-glossary/README.md`.

## Where the words come from

Concrete nouns: en.wikipedia interlanguage links, one curated title per language.
Interface vocabulary: the Microsoft Terminology Collection, with the chosen sense and the reason in
`tools/release/i18n-glossary/microsoft-terms.json`. Machine translation is never the source for a
one-word label: at that size the engines produce nonsense and agree with each other about it.

## The rules a pack must keep

- A product name stays Latin in every language (`tools/release/i18n-product-names.mjs`).
- Placeholders survive a translation unchanged (`tools/release/i18n-placeholders.mjs`).
- Arabic is hand-written, never machine.
