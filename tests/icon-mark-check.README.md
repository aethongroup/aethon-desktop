# icon-mark-check

The shipped icon carries the approved mark, judged by content.

`icon-png-check.py` checks that an icon is a real PNG of the right size.
`icon-gate.mjs` checks that a named icon file exists and decodes. Neither compares
the drawing, so a 256px PNG on a mac build fails while the wrong drawing at the
right size passes. On 2026-12-22 the DATUM site was serving
`sentrix-icon-v2.webp`, which is not the mark SENTRIX ships, and no check noticed.
This is that check.

```
python3 tools/icon-mark-check.py --root .                  # check the tree
python3 tools/icon-mark-check.py --root . --self-test      # prove it can fail
python3 tools/icon-mark-check.py --apk prism=out/app-release.apk
python3 tools/icon-mark-check.py --root . --json
```

Exit status is 0 only when every surface matched and every recorded defect still
fails. Unreadable surfaces (a format this checker cannot decode, an svg) are a
failure, not a pass: silence is what let the stale mark through. No third-party
libraries - PNG, ICO and ICNS are decoded with `zlib` and `struct`.

## How it judges

Each icon is decoded, trimmed to its ink (alpha > 8), resampled to a square grid,
and compared to the product's approved master the same way. Name, size and file
format play no part; only the drawing is compared.

Two numbers come out:

- **ink overlap** - intersection over union of the two ink masks, with each mask
  dilated by one grid cell first. The dilation absorbs stroke weight and
  antialiasing, which differ between a 512 master and the same mark regenerated at
  144. A different drawing still fails: the stale sentrix mark reads 0.40, a
  rotated master reads 0.42.
- **colour** - mean absolute difference where both images are actually opaque. A
  recolour that keeps the shape fails on this and passes on shape, which is how
  "same drawing, different palette" is told apart from "the right drawing". The
  EON site copy is exactly that case: overlap 0.82, colour 65.

Thresholds: overlap 0.80 (0.70 for maskable and monochrome variants), colour 25.
Below 96px of ink a shape signature is not reliable, so those surfaces are
compared on colour alone and marked `small` - the same mark is checked at 192 and
512, and a wrong-coloured small icon still fails.

### What `--apk` proves

`--apk product=file` passes when a png inside the artifact carries the approved
mark, and prints which png it was. That proves the mark is in the shipped bytes;
it does not prove the launcher loads that particular file, because an obfuscated
APK names its resources `res/4n.png` and only the adaptive-icon reference says
which layer is the foreground. Layer identity is a separate question, answered by
reading the manifest - `resources.arsc` - `anydpi-v26` xml chain.

## The manifest

`PRODUCTS` maps a product to its approved master and to every file that ships the
mark: launcher foregrounds, web icons, and the installer icons (`icon.png`,
`icon.ico`, `icon.icns`). Globs are allowed.

Adding a product: add an entry with the master the mark was approved from and the
paths that carry it. If a surface is deliberately a derived variant, name it in the
filename (`maskable`, `monochrome`) so the checker compares shape only - do not
widen the tolerance.

After a safe-circle cut, a product's tree foreground no longer equals its brand
master, because the mark was scaled into the 33dp circle. Record the cut as that
product's approved foreground rather than loosening the check; otherwise it will
report the cut as a mismatch, correctly.

## Known defects

`KNOWN_DEFECTS` records surfaces that are wrong today and are not being fixed here.
The check asserts they **still fail**. If one starts matching, the run fails with
`KNOWN-DEFECT CLEARED` until someone removes the exception. An exception nobody
revisits is how the stale sentrix mark survived.

## The self-test, and the named wrong inputs

`--self-test` runs inputs whose answer is known and fails if the checker misjudges
any of them:

| case | expected |
| --- | --- |
| master compared with itself (prism, lucid, sentrix) | PASS |
| prism master rotated 90 degrees | MISMATCH, overlap 0.42 |
| prism master recoloured to grey | MISMATCH, colour 71 |
| sentrix stale site mark, the real one from 2026-12-22 | MISMATCH, overlap 0.40 |
| eon site teal colourway, same shape and wrong palette | MISMATCH, colour 65 |

The two real fixtures live in `tests/fixtures/icon-mark/`: `sentrix-site-icon-v2-stale.png`
is the site's stale mark (a PNG copy of the webp), and `eon-site-pc-teal-colourway.png`
is the site's dark-teal copy of EON's arcs.

## Where it should run

Next to `icon-png-check.py` in the build workflow, on the built artifact
(`--apk <product>=<path>` for an APK) and on the tree. It is cheap: about 35
seconds for 130 surfaces, no network.

## Result on the tree at 2026-12-22 (aethon-desktop HEAD 103691a)

111 surfaces match, 18 do not, 1 is a recorded defect. Grouped:

- **SENTRIX / IDENT have two marks live at once.** The brand master and every
  shipped build carry a flat four-petal ribbon; `ident-web/icon-512.png` (which
  `sentrix.aethongroup.workers.dev` serves today), `ident-web/icon-192.png`,
  `sentrix-desk-src/icon.png`, `sentrix-desk-src/icon.icns` and
  `brand/icons/sentrix/icon-maskable.png` carry a glossy 3D infinity ribbon on a
  black plate. Overlap 0.40 to 0.68. Which drawing is the SENTRIX mark is a
  decision, not a bug in this check: the manifest currently treats the brand
  master as approved because that is what the app ships.
- **NUR's launcher foreground is not its master** (overlap 0.55, colour 172).
- **ALMAHDY's tree still holds the brown mark** while the approved mark is white
  (colour 124); the build regenerates the foregrounds from the store's mark, so the
  tree is stale by design and the check flags it every run until the gate stops
  overwriting.
- **EON's web favicon is not the arcs mark** (overlap 0.47 to 0.61, colour 88).
- **LUCID `icon-180.png` is plated** (orb on a black square, colour 74) against the
  bare-mark rule in `brand/icons/README.md`.
- **AL-HAYAT `source-mark-small.png` is a different, blocky mark** from
  `source-mark.png` (overlap 0.67).
