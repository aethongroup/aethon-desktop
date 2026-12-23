# The interface glossary

## What is here

curated-nouns.json - concrete nouns, one curated title per language, from en.wikipedia's
interlanguage links: 60 Latin-script locales, 1 to 10 words each. Rain lb=Reen ku=Baran
la=Pluvia az=Yağış mg=Orana; Snow lb=Schnéi ku=Berf la=Nix az=Qar. These read correctly
first time, which the engines did not.

## What is not here, and why

The twenty interface nouns the packs actually disagree about - Padding, Card, Section,
Heading, Admin and the rest - are not in any free curated source this lane could reach:

- CLDR was checked properly and does not carry them. Its characterLabels are character-set
  labels, its annotations are emoji annotations, and neither holds an interface verb or any
  of these nouns.
- Microsoft's terminology service is a SOAP endpoint that did not answer from this sandbox.
  Its bulk TBX export is the realistic route, and that is a download with a licence and a
  size - a decision, not a fetch.

So those words stay English in every language, and the file lists them as a decision rather
than leaving them looking like work someone forgot.

## Why not the engines

They were tried first, at the one-word level, and produced nonsense: Luxembourgish Showers
came back as Wëllkomm (welcome), Azerbaijani Fog as Qırmızı (red), lb Nebula as Gebuertsdag
(birthday), az Snow as Səyahət (journey). Agreement between them was not evidence either -
two of the three paths were machine values already in our own packs, so they agree by
lineage. Independence has to mean a source that did not learn from the same place.

## The product files that outrank the judge

What is in this directory is research: terms found in a source, with the status of each, and `chosen: null`
where nobody has decided yet. The rule the landing tool enforces is a different file, one per product, at
`tools/release/<product>-i18n-glossary.json` - `nur-i18n-glossary.json`, `prism-i18n-glossary.json`. Add a
term there, not here, when the point is that a cell must read a particular word: the land tool checks it
before any cell is judged, audits the whole pack against it before writing it, and fails (exit 1) when a
landed cell carries the term without its required rendering.
