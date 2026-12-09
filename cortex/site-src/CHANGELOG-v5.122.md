# v5.122 — protocol tokens read left to right in RTL languages

## The defect
In Arabic the Creator quick-builder line showed `//:cortex` instead of `cortex://`.
The stored text was correct; the rendering was wrong. `cortex://` ends in `:` and `/`, which the
Unicode bidi algorithm treats as neutral, so with the run stopping at the last letter those two
characters were read with the surrounding Arabic and drawn on the other side of the word.

## The fix
`src/i18n.js` already isolates every Latin run in a translated string at render time. Its pattern
required the run to end on a letter or digit. Added a scheme:// alternative that is tried first
and takes the whole token, and exported the wrapper as `wrapLtrRuns()` so the checker measures the
same code the app renders. No stored value is hand-wrapped: a hand-wrapped value would be wrapped
twice, and the app-level dump showed exactly that when it was tried.

## Guards
- `scripts/rtl-bidi-check.mjs` (new): renders each string at 360px in headless Chrome, measures
  per-character x with a Range, and fails when a protocol token's characters are not in increasing
  visual order. 4 planted cases: raw string fails with `//:cortex`, wrapped string passes, Latin
  control passes, and it names which wrapper it used.
- `invisible2.py`: now rejects U+2066 and U+2069 in every locale file, including the eight RTL
  locales, because the app wraps at render time. 4 planted cases, including an isolate in a Latin
  locale.
- All 96 locales, 1065 values, 966 protocol tokens: 0 failing.

## Coverage of this build
Screenshotted at 360px in the app: ar, he. Measured by the checker only, not screenshotted:
fa, ur, ug, sd, ps, yi. The rest of the locale set is covered by the automated guards.
Do not read the screenshot set as full coverage.
