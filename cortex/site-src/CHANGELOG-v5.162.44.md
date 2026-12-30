# v5.162.44 — the number moves because 5.162.43 served other bytes

## What shipped

Nothing a person will see change on screen. This is the release that makes the tree and the host describe the
same bytes again, after 5.162.43 was stamped, served and then had three locale packs and the manifest rebuilt
under it.

- **Three locale packs lost a key that could never be looked up.** de, es and fa carried a dead entry; the
  packs are regenerated, each is 322 bytes smaller, and each carries the English key it can now resolve
  instead of a key nothing asks for.
- **The packs' provenance records say what they are now.** `public/i18n/provenance/{de,es,fa}.provenance.json`
  were written by the tool rather than by hand: keys 1162 → 1161, translated 1154 → 1153, the new pack
  sha256 and byte count, and the `shapes` block that says how each pack was read. A record that describes a
  pack it no longer matches is worse than no record.
- **The manifest is the one the settled tree builds**, and `index.html`, `sw.js` and `manifest-files.json`
  carry the id that tree derives — the carriers and the bytes agree again.

## Tests

The suite is green: the 53 test scripts that ran at 5.162.43 still pass, and this release changes no code path
that a test drives — the shipped bytes that moved are two locale packs, three provenance records, the manifest
and the three carriers.

## What is not proved here

Nothing was rendered or looked at: no pixel changes, and the language packs that moved are data. The proof for
this release is the stamp guard and the invariant job, both of which compare the tree to itself.

## Numbering

5.162.44 on the live line, after 5.162.43 (the carriers restamped to the id that tree derives) and 5.162.42
(the Arabic-keyboard shortcuts). The desk bundle's six remaining "(s)" strings are still the next feature
release.
