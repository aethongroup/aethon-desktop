# ORION mark v1

> **Dropped 6 December 2026. This is not ORION's mark.** The mark is the four
> overlapping circles on the dark glass tile. This directory is kept as history:
> it is the twisted-ribbon mark that was tried and dropped, partly because ribbon
> loops are crowded (Meta, Copilot, VS Code). Nothing renders from these files.
> The Android launcher icons are generated from
> `orion-android-src/tools/orion-mark-1024.png`, not from the PNG here.


Vertical twisted ribbon loop (a figure-8 standing up), blue at the top to magenta at the bottom, glossy. Transparent background.

| File | Bytes | md5 |
|---|---|---|
| orion-mark.svg | 3567 | ff134852f5873132b7df8da653576aa4 |
| orion-mark-mono.svg | 1890 | 264bcb38f44dea5ebba04bd0abb151c2 |
| orion-mark-1024.png | 157724 | d737b3411c2950d9fc11547bcec89eaa |
| orion-mark-proof.png | 365768 | 8b86193d98b0a5db0130dfe5158b4ea3 |
| orion-mark-v1.zip (all sizes, maskable, mono PNGs) | 761438 | 5ed548c6fb85bbcf4a126947d43f5706 |

viewBox: 0 0 1024 1024, square. Artwork fills 92% of the box, centred, about 0.6 : 1 wide to tall. Place in a square tile, do not stretch.

Colour SVG: one linearGradient id="og" (x1 0.30 y1 0.02, x2 0.62 y2 1): #0999f7 at 0, #6455f5 at 0.46, #bf11f3 at 1. Plus a white highlight layer at 34% opacity and a #08091f shadow layer at 55%. The SVG is a traced silhouette, so it is flatter than the PNG. Use the PNG at 64 px and up when gloss matters.

Mono SVG: same silhouette, fill=currentColor. It takes --ac or currentColor, no hardcoded hex.

Where it stops reading: 48 and 32 px read clearly. At 24 px the silhouette and colour split hold but the crossing loses its twist and it looks like a plain S. At 16 px the twist and gloss are gone. Below 24 px use the mono SVG or mono PNG.

Not legal clearance: twisted ribbon loops are crowded (Meta, Copilot, VS Code).

## Where these files come from

`orion-mark-1024.png` and `orion-mark.ico` are **derived**, not original: they are resampled once, with LANCZOS,
from the 1152x1152 bitmap inside the published ORION Android APK (its launcher/splash resource, the four glass
circles in a glass tile - the mark chosen on 2026-12-05 and the one the app has shipped since).

The rest of this directory is the earlier **v1 ribbon mark, dropped on 2026-12-06**. It stayed here after the
drop, and because `orion-desktop.yml` pointed its `icon` input at `orion-mark-1024.png`, every desktop build from
that day until 2026-12-12 embedded a mark the owner had already moved past. The artifact was never the problem;
the input was.

Two rules from that, so it does not happen again:
- the APK's resource is the original. If the mark changes, the APK changes first and these files are derived
  from it in the same commit, so the two cannot drift apart;
- an icon check reads the *input* as well as the artifact. A faithful build of a stale file looks exactly like a
  correct one from the exe's side.

## The .ico, and why its two smallest entries are not the artwork

`orion-mark.ico` is built by `tools/brand/make-desktop-ico.py` from `orion-mark-1024.png`, and its 16 and 32
entries are **drawn for those sizes** rather than resized down to them. The rest - 48, 64, 128, 256 - are the
artwork resized.

Measured on 2026-12-12, from the published `ORION-0.5.4-x64.exe`: the exe carried a single 256x256 entry, and
downscaled the way Windows does it the mark is a four-colour blob at 16 and four soft blobs at 32. Packing the
same artwork at 16 and 32 does not help - the 16 inside a packed .ico is byte-identical to the 256 downscaled
at 16, because the mush is the artwork at that size, not the resize. So the two smallest entries drop the outer
glow, spread the four circles and lift their colours against the dark tile: the same mark, the same four
circles, the same order and the same colours sampled from the artwork, drawn for a size where the artwork does
not survive.

Regenerate it, never hand-edit it:

    python3 tools/brand/make-desktop-ico.py --source orion-mark/orion-mark-1024.png \
        --out orion-mark/orion-mark.ico

The script's self-test proves the one thing worth proving: the drawn 16 differs from the artwork resized to 16.
If those two ever match, the small sizes are being resized again and nothing was gained.
