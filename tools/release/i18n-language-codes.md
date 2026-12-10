# What `ku` means in our products

Settled 2026-12-10. `ku` is **Sorani Kurdish, written in Arabic script**.

## Why this needed settling

CORTEX's script guard read `ku` as a Latin-script language (it sat in `LATIN_LANGS`, which is right for
Kurmanji) while the Kurdish pack carried 76 values in Sorani. The guard failed on every one of them, and
the lane recorded them in `cortex/site-src/tools/script-baseline.json` to keep the build passing - a debt
list holding a disagreement between the code and the data.

## The evidence, measured rather than assumed

Every product's Kurdish pack that carries translations at all carries them in Arabic script:

| product | Arabic-script cells in `ku` |
| --- | --- |
| PRISM | 78 of 637 |
| CORTEX | 76 of 1153 |
| FORGE site | 165 of 347 |
| EON web | 83 Arabic runs |

No product carries a single Kurmanji (Latin-script) value. So the pack is not wrong; the code was.

## What changed

- `cortex/site-src/tools/guard-scripts.mjs` and `guard-untranslated.mjs`: `ku` out of `LATIN_LANGS`.
- `cortex/site-src/tools/script-baseline.json`: the 76 `ku` entries removed, because they are now what
  the guard expects. The file is empty again, which is what it should be.
- `tools/translation-worker/worker.js`: `ku: ARABIC` added to `SCRIPTS`, and the blanket
  `target !== "ku"` exemption removed - it existed only because `ku` was believed to be Latin, and it let
  a Russian word typed inside a Kurdish sentence reach a CORTEX build.
- `tools/translation-worker/client/translate-packs.mjs`: the same exemption removed.
- `tools/release/prism-i18n-value-rules.mjs`: `ku` out of `LATIN_SCRIPT`.

The worker is deployed. `tools/translation-worker/test-script-guard.mjs` now holds both halves of the
case: a Sorani value is accepted for `ku`, and a Cyrillic word inside one is refused as `mixed_script`.

## The honest limitation this leaves visible

**Kurmanji is not offered.** `ku` is Sorani everywhere. A Kurmanji speaker who picks Kurdish gets Sorani,
which is a different language, not a dialect variant they will read comfortably.

PRISM's picker labels the entry `kurdî (kurmancî)` in `prism/desk-src/app/i18n/index.json` - Kurmanji's
name on a Sorani pack. That label is user-visible and changing it is the user's call, not this lane's;
it is reported rather than changed.

Adding `ckb` beside `ku` would be the structural fix and would put Sorani's own code on the packs. That
changes what the picker offers, so it is also the user's call.

## What this exposed

Holding `ku` to the no-kept-English rule, as every other non-Latin language is held, shows what was
hidden while it was treated as Latin:

- CORTEX `ku`: 67 cells still showing English.
- PRISM `ku`: 559 of 637 cells showing English.
- EON `ku`: 4 cells.

`ku` is one of the twelve languages the instruct route invents plausible words for, so these are not
fill-by-route work. They belong with the native-check count.
