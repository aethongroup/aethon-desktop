# Transparent app icons

User rule: every AETHON app icon is a bare mark on transparency. No filled plate, no rounded
background slab. Android keeps its adaptive layers: icon-maskable-512.png (mark at 60% for the
safe zone) and icon-monochrome-512.png (single-colour silhouette for themed icons).

Each product directory holds the generated set plus source-mark.png, the transparent mark it was
built from. tools/make-icons.py <mark.png> <out-dir> --fill 0.74 regenerates a set; every mark is
trimmed and centred, so all apps carry the same visual weight regardless of the artwork padding.

Source of each mark:
- eon: arcs glyph keyed out of the live icon-512.png (the live build ships no SVG)
- cortex: icon.svg with the background plate rect removed
- lucid: icon.svg with the background plate rect removed
