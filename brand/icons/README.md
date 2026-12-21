# Transparent app icons

User rule: every AETHON app icon is a bare mark on transparency. No filled plate, no background
slab. Android keeps its adaptive layers: icon-maskable-512.png (mark inside the safe zone) and
icon-monochrome-512.png (single-colour silhouette for themed icons).

Each directory holds the generated set plus source-mark.png, the exact artwork it was built from.
tools/make-icons.py <mark.png> <out-dir> --fill N regenerates a set; marks are trimmed and centred
so every app carries the same visual weight whatever its own padding.

The mark always comes from the live build, and from the file the live app actually references.
That is the rule that matters: a plausible-looking icon from an unreferenced source file is a
wrong icon.

| app | live source | referenced by | note |
| --- | --- | --- | --- |
| eon | https://aethon-eon.pages.dev/icon-512.png | manifest.webmanifest, plus favicon and icon-192 links | no SVG ships; the arcs were keyed out of the PNG |
| cortex | https://omniverse-6av.pages.dev/icon.svg | link rel=icon type=image/svg+xml | plate rect removed for the transparency rule |
| lucid | https://lucid-aethon.pages.dev/icon-512.png | manifest.webmanifest icons | the iridescent orb; the site also serves an icon.svg that nothing references and that still holds the old purple orb, so it is not a source |
| prism | https://prism-axd.pages.dev/icon-512.png | manifest.webmanifest icons | already a bare mark |
| forge | https://aethonforge.pages.dev/icons/forge.svg | link rel=icon type=image/svg+xml | the hexagon is the mark itself, not a plate |
| sentrix | https://sentrix.aethongroup.workers.dev/icon-512.png | manifest.webmanifest icons | the iridescent infinity ribbon; the page also inlines a webp favicon of the same mark |
| ferry | the mark decided 2026-12-14, drawn for the app (hexagon with an arrow-shaped void) | android res mipmaps on the `ferry` branch, ferry/page/mark.svg, the site card, desktop build/icon.png | no plate: FERRY has no adaptive icon, so its launcher PNGs are transparent |
| stash | the mark decided 2026-12-14, drawn for the app (a vessel, open top, tapering body) | stash-android-src/app/res/drawable/ic_launcher_fg.xml, the plated mipmaps, the monochrome set | plated, and the adaptive XML is unchanged: only the foreground moved |

LUCID keeps the live icon-32/180/192/512 and maskable files unchanged and only generates the extra
sizes and the monochrome silhouette, because its own set is already the correct artwork.

## EON: what the live mark actually is

The live EON mark is concentric arcs with a dot at the centre, cyan on near-black. It is not the
brackets.

This note exists because the record says otherwise. `entities/products/aethon-eon.md` describes the
mark as "option 8 ... the brackets". Option 8 is the number the mark carried when it was picked on
30 November 2026 off a twelve-icon sheet, and it was kept on 1 December when twenty new options were
shown. The drawing then changed after that pick without taking a new number. So the number is real
and the drawing it used to point at is superseded: anyone who reads "option 8", opens the sheet and
rebuilds from it will cut the brackets, and the brackets are not this product's mark.

The source of truth is the file the live app references, `https://aethon-eon.pages.dev/icon-512.png`,
which is what `brand/icons/eon/source-mark.png` was keyed out of. The drawing itself is untouched;
what was wrong was the record's description of it, and that is corrected where the record lives.
