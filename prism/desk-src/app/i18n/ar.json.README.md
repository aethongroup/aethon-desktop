# ar.json is not referenced by the web app

Written 2026-12-13. Read this before changing anything here.

`ar.json` exists and is complete (633 keys, every one machine, every one with a provenance entry in
`tools/release/prism-i18n-provenance.json` marked `source: machine`, `reviewed: false`). **The web app does not
load it, and no screen changes because it exists.**

Why: `setLang` in `prism/desk-src/app/index.html` reads

    if (LANG !== "en" && LANG !== "ar") { XT = await loadPack(LANG); } else XT = null;

so Arabic is special-cased and never fetches a pack. The Arabic the app shows is the hand-written inline block
in `index.html` (the `ar` entry of the page's own dictionary), and it is the authority for Arabic by the owner's
rule that Arabic in the interface is hand-written and never machine. `loadPack` is also where the
"Language pack unavailable, showing English" notice is raised, which is why that notice has never appeared for
Arabic: the fetch it guards is never made.

Measured on the live build on 2026-12-13 (screenshot, Arabic selected): the visible chrome is Arabic -
المشاريع، تسجيل الدخول، تراجع، إعادة، تقسيم، نسخ، حذف، ترجمة، الوسائط - and `/i18n/ar.json` returned 404 on that
build without any notice being shown.

## What would have to change for this file to be used

1. Load the pack for `ar` like every other language, and make the inline hand-written dictionary win over it key
   by key, so a machine value can never replace hand-written Arabic and the machine only fills what the inline
   block does not carry.
2. Move the accessible names onto the same resolved value the screen shows. Today the AX names are English
   ("Projects", "Export", "Split", "Copy", "Delete") over an Arabic screen.
3. Bump PRISM with it, in a window where its release chain is not in flight.

Until those are done, this file is a dead record that says it is dead, kept because the values and their
provenance are the only machine Arabic written for PRISM and a later reader should not have to redo it to find
out what it was.

## What the other packs carry, language by language

No language in PRISM is designated to stay English. The eight Latin-script languages this lane has the
least curated material for - Kurdish, Latin, Malagasy, Esperanto, Cebuano, Shona, Hawaiian and Maori -
each carry a translation, measured on this tree on 2026-12-24 against the 644 English keys in
`en.json`, counting a cell as translated when the pack carries it with a non-empty value that differs
from the English:

| pack | keys it carries | translated | byte-identical to English | English key it does not carry |
| --- | --- | --- | --- | --- |
| ku | 644 | 616 (95.7%) | 28 | 0 |
| la | 644 | 619 (96.1%) | 25 | 0 |
| mg | 644 | 599 (93.0%) | 45 | 0 |
| eo | 644 | 630 (97.8%) | 14 | 0 |
| ceb | 644 | 616 (95.7%) | 28 | 0 |
| sn | 644 | 533 (82.8%) | 111 | 0 |
| haw | 644 | 614 (95.3%) | 30 | 0 |
| mi | no pack | - | - | 644 |

The cells byte-identical to the English are the untranslated ones: 111 in Shona is the largest here.
The one "stays English" decision in this fleet is about terms, not languages. The twenty interface
nouns (Padding, Card, Section, Heading, Admin and the rest) that no free curated source carries stay
English in every language, and that is recorded with its evidence in
`tools/release/i18n-glossary/README.md` and `tools/release/i18n-glossary/curated-nouns.json`.

## Counted by the rename sweep, never served

Added 2026-12-16. The AETHON to DATUM rename sweep reports "411 packs"; this file is one of them, and it is
not one of the packs a person can read. That matters when the sweep's finding is read as a defect count: a
value in a pack the web app never loads cannot reach a screen, so "411 packs" is not "411 served packs", and
a wrong value here is a record to keep straight rather than a user-visible fault to fix. Measured on the same
day: this pack already carries "DATUM TECHNOLOGY GROUP" at line 26, and prism-axd.pages.dev serves that name
six times with no bare "DATUM TECHNOLOGY" anywhere in the document.
