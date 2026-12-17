# The guard chain a CORTEX build runs, and the baseline each one owns

Written 2026-12-14, after a single new English string stopped this product's build twice through two different
baselines, five deploys died at the same line, and the live site fell behind its own tree. The second baseline
was one nobody in the language lane knew existed.

**The rule: adding or changing a key moves every baseline in this chain that the change touches, in the same
commit, and the proof is running the chain once before the push.** Not the guard you know about. The list is
here so the next key does not need that conversation.

`build.mjs` runs these in this order and stops at the first refusal:

| # | Step | What it refuses | Baseline it owns |
|---|------|-----------------|------------------|
| 1 | `tools/gen-routes.mjs` | writes `_routes.json` from the files served; a route that names a file the tree does not have | none (generated) |
| 2 | `tools/emit-asked-keys.mjs` | writes `public/i18n-src.json` from what the source asks for | none (generated) |
| 3 | `tools/guard-short-labels.mjs` | a short grid label missing from any language | none - it reads every dictionary |
| 4 | `tools/guard-dictionaries.mjs` | a placeholder glyph, or stray Cyrillic in a dictionary | none |
| 5 | `tools/guard-scripts.mjs` | a value in the wrong script for its locale | `tools/script-baseline.json` |
| 6 | `tools/guard-untranslated.mjs` | a value identical to its English key in a non-Latin locale | `tools/untranslated-baseline.json` |
| 7 | `tools/guard-funcwords.mjs` | English function words left inside a translated value | `tools/funcword-baseline.json` |
| 8 | `tools/guard-asked-keys.mjs` | a pack short of the set the app asks for | `tools/askedkeys-baseline.json` |
| 9 | `tools/guard-lang-index.mjs` | a promised language with no pack, or a pending language that now has one | none - it reads the packs on disk |
| 10 | `tools/guard-app-ids.mjs` | a screen naming an app the registry does not have | none |
| 11 | `tests/open-mark-embedded.mjs` | an opening mark out of sync with the mark file | none |
| 12 | esbuild | writes `public/app.js` | none |
| 13 | `tools/guard-bundle-freshness.mjs` | a `public/app.js` that is not the build of `src` | none - it builds the source and compares the bytes |
| 14 | `tools/stamp-manifest.mjs` | writes the build stamp and the carriers | the stamp itself |

Three of these own a baseline a new key can move: **script-baseline.json**, **untranslated-baseline.json** and
**funcword-baseline.json**, plus **askedkeys-baseline.json** when the asked set changes. A new English key with
no translation in a non-Latin locale hits 6 and 7 at least; a key the app asks for can hit 8 as well.

Moving a baseline is the guard's own `--accept-new --write`, in the same commit as the key, never a hand edit
and never `--update` on a by-hand scanner. A baseline may only record what a person has accepted; the number it
holds is not a target to keep green.

Not in this chain, and not to be confused with it: `scripts/untranslated-scan.py` is a by-hand scan asking a
wider question (missing keys, identical values in every script, English prose). It does not gate a build. Its
baseline is `cortex/site-src/.untranslated-baseline.json` - a different file from `tools/untranslated-baseline.json`,
which is exactly the confusion this page exists to prevent.

## The bundle and its source

`tools/guard-bundle-freshness.mjs` is also the first thing `npm test` runs, because the step that packaged the
CORTEX v5.79 archive ran the suite and still shipped a `public/app.js` built before the `src/kernel.js` its own
`src/main.js` imports. The build id could not catch it: the id is a hash of the published bytes, so a stale bundle
agrees with itself and stamps a tree that describes code nobody wrote. Only rebuilding the source and comparing
bytes separates the two, and esbuild is deterministic for this input, so that comparison is exact. A source edit
that does not change the output (an unused export, a comment) is not a fault and does not fail the guard.
