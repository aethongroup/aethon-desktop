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

## Languages that stay English, and why

Eight Latin-script languages in this fleet - Kurdish, Latin, Malagasy, Esperanto, Cebuano, Shona, Hawaiian and Maori - have no curated interface vocabulary in either free source this lane could reach: the Wikipedia interlanguage links give them concrete nouns but not interface words, and Microsoft's terminology archive ships no file for them. Two machine passes disagreed with each other in those languages more than anywhere else (lb 63%, ku 58%, la 53% of sampled cells).

So the interface words stay English in those languages, and that is a decision rather than an unfinished pack. The evidence and the list live in `tools/release/i18n-glossary/README.md` and `tools/release/i18n-glossary/curated-nouns.json`.

## Counted by the rename sweep, never served

Added 2026-12-16. The AETHON to DATUM rename sweep reports "411 packs"; this file is one of them, and it is
not one of the packs a person can read. That matters when the sweep's finding is read as a defect count: a
value in a pack the web app never loads cannot reach a screen, so "411 packs" is not "411 served packs", and
a wrong value here is a record to keep straight rather than a user-visible fault to fix. Measured on the same
day: this pack already carries "DATUM TECHNOLOGY GROUP" at line 26, and prism-axd.pages.dev serves that name
six times with no bare "DATUM TECHNOLOGY" anywhere in the document.
