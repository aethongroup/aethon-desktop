# CORTEX desktop 5.162.35 — the copy follows the site, and the build writes its own stamp

## What this version carries

The desktop shell keeps its own copy of the site at `cortex/desk-src/app`, and this version is the point at
which that copy stops being hand-kept. The copy is synced from `cortex/site-src/public` by the site's build,
and the product's own build writes every carrier in it — `PAYLOAD-STAMP.json`, `index.html`, `sw.js`,
`version.json` — instead of a person stamping them.

- **The shortcuts read the key's position, not the letter the layout produces.** On an Arabic keyboard Ctrl+K
  arrives as Ctrl+ن, and every shortcut in the launcher compared the letter, so none of them fired. The
  normaliser that reads `e.code` is in the copy this version carries, so Ctrl+K, Alt+W and Alt+Q work on any
  layout in the desktop build as they now do on the site.
- **The copy's language packs are the site's**, including the three packs whose dead key was removed, and the
  provenance records beside them describe the packs as they are.
- **One id, in both records.** `PAYLOAD-STAMP.json`'s `desk_build` and the id the copy's own bytes derive are
  the same value, written by the sync rather than by hand.

## On the numbering, plainly

The desk's entries stop at 5.87.5 and the product's number has moved to 5.162.35 since, without an entry for
each step. This entry is written after the fact, from the history of the desk tree, because a version that
ships with no changelog is a version nobody can say the contents of — and the release path now refuses one.
Every desk version from here gets its entry at the time it ships.

## What is not in it

No new desktop-only feature ships in this version: the changes above are the copy following the site and the
build owning its stamp. The installer's own identity, signing and platform set are unchanged.
