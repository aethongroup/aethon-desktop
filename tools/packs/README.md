# Versioned pack sets

One artifact per product per version carries the translations that version ships. The web deploy,
every desktop build and every Android build consume that artifact and are proved against its
manifest, so there is one pack set per version instead of a repo copy, a web copy and a packaged
copy that can each be different.

    # build a pack set from a locale directory
    node tools/packs/packs.mjs --product forge --version 1.0.15 --dir <locale-dir> --out <outdir>

    # prove a packaged copy against the manifest (after asar/appimage extraction)
    node tools/packs/packs.mjs --manifest manifest.json --dir <packaged-locale-dir>

Output: `packs.tar.gz`, `packs.tar.gz.sha256`, and `manifest.json` carrying the product, the
version, and the md5 and key count of every locale.

Publish as its own release: `packs-<product>-<version>`, with all three files attached.

The verify step is the one that matters. Run against the shipped FORGE 1.0.14 package it reports,
for every locale, `160 keys != manifest 295` - the 135 strings that desktop users were seeing in
English while web users saw them translated. That gap is invisible to a version check and to a
file-exists check; it is only visible by comparing key counts and digests against a named manifest.

## Rules

- The memory seeds only from a named pack artifact, and every entry records product, pack version
  and locale md5, so a served value can be traced to the bytes that shipped it.
- A build that cannot fetch the manifest fails; it does not fall back to whatever is in the repo.
- A locale whose key count differs from the manifest is a failure, not a warning.

## There is no English pack, and that is why a key count is not a translation check

Neither the shipped FORGE pack set (96 packs, 295 keys each) nor CORTEX's i18n directory carries an
English pack under any name - no en, no en-US, no en-GB. English is the key text itself, inline in
the app, and a key that is missing from a locale falls back to that text. So the absence of an
English file is by design, not a gap to be filled.

The consequence matters to anyone measuring translation: in these packs, key presence cannot tell a
translated string from a fallback, because a pack that carries every key may still carry the English
text in some of them. Only comparing values - which is what the identical-to-English check does -
answers that question. A key-count census over a desktop payload is a completeness check on the key
set, and calling it a translation check reports a number that looks like progress and is not.

One more thing this file already half says, made explicit on 9 Dec: a copy of the packs inside a
product tree is a second key space, and a census over it measures a surface nobody ships. That is why
`forge-desk-src/app/i18n` was deleted and why `workflow-hygiene.yml`'s `no-stray-packs` job fails if
it comes back.

It did come back, and the reason is worth keeping: `tools/release/forge-desk-copy.mjs` syncs the FORGE
site's tree into `forge-desk-src/app`, and it excluded only the site's `.js` wire format from that copy,
so the site's `.json` packs were written back into the desk tree on every sync. The deletion of 9 Dec
was undone by the tool that ran next, not by a person - commit 32ebed560 on 23 Dec is the sync that
restored all 195 files. The tool now treats the whole `i18n/` directory as site-only, and the desktop
gets its packs from the packs release at build time, which is where they already came from. If the
directory appears again, look for a writer before deleting it a third time: the rule catches the
symptom, and only the writer explains it.
