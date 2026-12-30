# v5.162.45 — a count and its noun agree, and the desk bundle stops being an exception

## What shipped

The six strings that printed a count as `1 event(s)` were the symptom. This release ships the rule that stops the
next one being written, and it takes the desk bundle off the exception list the plural test had carried for it.

- **`tn(n, one, many)` in `src/i18n.js`.** It picks the form for the count and translates the form it picked, so a
  sentence with a number in it has one place to get the noun right. A pack that has not got the chosen form falls
  back to English, which is what `t()` already does for any missing key.
- **Six desk strings go through it.** `1 update found.` / `updates found.` in the packages panel; `Verified N
  event(s)`, `Exported N audit event(s).`, `Signed report N event(s)`, `Access history N event(s).` and
  `Synchronization accepted N change(s)` in cloud sync. One more, a console message in `shade.js` about quick-tile
  glyphs, is fixed in place.
- **The plural test has no exception list.** `app.js` was named there because the minified bundle could not be
  swept: a template-literal regex over minified code matches variable names, which is how "57 `(s)`" was counted
  once when the real number was six. The bundle is now held to the nouns instead - `event`, `change`, `update`,
  `glyph` and the rest of the family - and that rule reads zero.
- **`src/i18n.js` can be imported by Node at all.** Its `key-aliases.json` import now carries `with { type: 'json' }`,
  which is what lets any test that reads `t()` or `tn()` load the module. The bundler inlines the object either way.

## Tests

The suite is green: **54 test scripts, 0 failures.**

- `scripts/test-v5162-45-plural.mjs` is new. It drives the real module with a small German pack and asserts the
  form chosen for the count, that zero takes the plural, that a count arriving as a string still reads as one, and
  that a pack missing the chosen form answers in English instead of printing nothing. **It fails when `tn()` is
  made to always return the singular** - the break was applied, the assertion fired, the break was reverted.
- `scripts/test-v5162-40-plural.mjs` was proved the same way: putting `update(s)` back into one call site and
  rebuilding makes it fail with `the desk bundle still prints a count and its noun as "(s)": update(s)`.
- Two tests that were red on `origin/main` before this release are green:
  - `test-v5162-36-measure.mjs` pinned its fixture to `2026-12-28`. The page reads the real clock, so an approval
    whose `expiresAt` was `NOW + 1 day` expired on the 29th and the panel correctly drew four rows where the test
    demanded five. The anchor is now `Date.now()`; the relative offsets, which are what the fixture is about, are
    unchanged.
  - `test-v527.mjs` mocked `fetch` without `text()`. The sync path reads `response.text()` before it parses, so the
    mock now answers it on both the sync and the sign-in route. The product was not changed.

## What is not proved here

The noun sweep over the bundle matches a word followed by `(s)`, so it cannot see a count assembled at runtime
from pieces, a label built from two dictionary keys, or a noun outside the list it names. That limit is written
beside the sweep in the test itself.

Nothing was rendered or looked at. The strings that moved are text and a console message, and no pixel changed.
The proof for this release is the fixtures above plus the stamp guard.

## Numbering

5.162.45 on the live line, after 5.162.44 (the carriers restamped to the id that tree derives). This is the desk
bundle's plural release; the desk's own changelog for it is `cortex/desk-src/CHANGELOG-v5.162.35.md`.
