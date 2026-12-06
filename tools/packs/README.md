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
