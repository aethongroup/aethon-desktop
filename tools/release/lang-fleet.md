# Language pack fleet check

Every product claims a language list. This records, per product, how the interface language is
stored, where its text comes from, and what a browser load of the live site actually does when a
language is stored. Measured with `tools/qa/lang-probe.js` on 2026-12-06 against the live sites.

The probe unregisters the service worker and drops every cache before the load it judges, so a pass
is a pass for a build and not for a leftover. It stores the language the way that product stores it,
reloads the real window, and asserts:

1. text from that locale's own pack is on the page, translated from the strings the first screen
   actually shows - never a hardcoded sentence, so it cannot pass by luck or fail on a settings panel;
2. `html lang` names the locale;
3. `html dir` is `rtl` for a right-to-left language and `ltr` for a Latin one;
4. no code asset is answered from the cache before the network - a cache-first `respondWith` that is
   unguarded or covers `.js` counts, a cache-first lookup inside an immutable-assets guard does not.

## Results

| Product | Stored as | Text from | German | Persian | Worker | Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| LUCID | `lucid.v1` JSON field `lang` | `l/<locale>.js`, positional against `i18n.js` | lang `en`, no German text | lang `en`, dir `ltr`, no Persian text | network-first for code, cache-first only for immutable assets | **fails** - pack fetched, interface stays English, stored language rewritten to `en` on load |
| PRISM | `prism-lang`, plain | `i18n/<locale>.json`, keyed | pass | pass (`dir="rtl"`) | stale-while-revalidate for every non-navigation GET, `index.html` network-first | passes on language, **worker serves the previous deploy's code on the first load after a deploy** |
| EON | `eon_lang`, plain | `i18n/<locale>.js`, keyed (`window.EONTR`) | pass | pass | network-first, `ignoreSearch` only in the offline fallback | passes |
| CORTEX | `omni.lang`, plain | `i18n/<locale>.json`, keyed | pass | pass | 0 cache-first, 0 `ignoreSearch` | passes |
| FORGE | `forge-tl`, plain | Google Translate in place, no packs of its own | dir `ltr` ok, lang stays `en` | dir `rtl` ok, lang stays `en` | network-first, no `ignoreSearch` | **cannot be judged on text** - direction and storage pass; see risk below |

## FORGE: a live third-party dependency

FORGE has no language packs. Its 98 languages come from Google Translate at runtime, so translation
needs that service to answer. Every other product works offline in every language it claims, and its
text can be proved against bytes it ships. That difference should be closed in a later cut; it is
recorded here so it is a known product risk rather than something a user with no connection finds.

`html lang` staying `en` on FORGE is consistent with translating in place and is not a failure of the
product. It is a wrong-reason failure for the probe, which is why FORGE runs with `--no-pack`: lang
and dir are asserted, text is not. No check should depend on Google being reachable from the runner.

## Usage

    node tools/qa/lang-probe.js --cdp 9333 --page https://site \
      --key <storage key> [--merge-field lang] --value <locale> \
      --pack <pack file the app serves> [--src <the app's English string list>] \
      [--root '#app'] --lang-attr <locale> --dir ltr|rtl [--no-pack]

`--merge-field` sets one field inside a stored JSON object instead of replacing it, which is what a
person's own stored state looks like. `--src` is only needed for a positional pack; a pack keyed on
the English string carries its own source list.
