# ALMAHDY mark

`source-mark-small.png` was cut on 2026-12-22 from the foreground inside the
shipped APK `Almahdy-Android-1.0.48-release.apk`, file `res/as.png`, sha256 of the
APK `698a4a6f8399...`. That is the mark on his phone, and on the device is what
counts: the master follows the build, not the other way round.

Proved, not assumed: cut to its ink (208 x 151), placed on a 256 canvas at 92%,
and compared back to the file it was cut from at matched grid - ink overlap 0.987,
colour difference 2.8. `tools/icon-mark-check.py` is the checker.

Why this note exists. On 2026-12-22 three different white marks were in play and
two of them looked approved:

| where | ink | what it is |
| --- | --- | --- |
| shipped 1.0.48 `res/as.png` | 208 x 151 | the approved mark, what a person sees on the device |
| `almahdy-android-src/.../mipmap-xxxhdpi/ic_launcher_foreground.png` | 224 x 194 | unshipped work from another lane, not this mark |
| `source-mark-small.png` before this date | 234 x 170 | the old grey #808080 master |

The taller 224 x 194 in the tree is the wrong one. The store at
`almahdy-store.pages.dev/icon-512.png` still serves a brown mark (#604000), and the
build used to regenerate the launcher foregrounds from it - which is how a build
came to undo an approved icon. Nothing in this directory may be regenerated from a
store file; a mark comes from `brand/icons` and is proved against the shipped
bytes.
