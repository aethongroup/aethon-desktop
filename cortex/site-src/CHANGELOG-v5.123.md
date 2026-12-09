# v5.123 — numbers read left to right in RTL languages

Same mechanism as v5.122, applied to numbers. Two live defects in CORTEX, both confirmed by
reproducing them with the pre-v5.123 wrapper:

- a range with an en dash, "1–2", rendered as "2–1" (the en dash is not in the Latin-run class,
  so the two digits were isolated separately and ordered right-to-left)
- a percentage, "50%", rendered as "%50" (the percent sign was left outside the isolate)

Hyphen ranges, versions (v1.0.55) and sizes (2.5 GB) were already safe in CORTEX, because the
existing Latin-run pattern takes them whole; they were checked, not assumed.

Fix: `src/i18n.js` gained a numeric alternative tried before the plain Latin run: an optional v,
digits, any number of separator-plus-digits groups (dot, comma, colon, hyphen, en dash, slash),
and an optional short unit after a space, with percent and per-mille always attached.

Checker: `scripts/rtl-bidi-check.mjs` now detects numeric tokens as well as protocol tokens, and
detects them on a skeleton of the rendered text with isolate marks stripped, so a token the
wrapper split into pieces is still judged as one token. 12 planted cases (range, en-dash range,
size and time range, percentage, protocol token, each unwrapped and wrapped, plus two Latin
controls) all behave as expected.

Sweep, all 96 locales, what the user sees: 1072 values with tokens, 1063 protocol, 9 numeric,
0 flips.
