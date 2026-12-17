# "Ask on the control": what is proved, and how

A WebView blocks `confirm()`, `alert()` and `prompt()`. `confirm` returns false and `prompt` returns null,
so code that reads either concludes the person said no - a blocked dialog and a refusal look the same.
The fix is a second press on the control that asked. This file records, per product, the strongest thing
that has actually been done to prove it, because "the call is gone" and "the control was pressed" are
different claims and only the second one is evidence.

The reference implementation is `tools/ui/two-press.js`, vendored verbatim into the products that carry
it and compared by `tools/ui/check-vendored.mjs` (pre-push rule `vendored-copies`, and
`.github/workflows/vendored-copies.yml`).

| product | claim | evidence |
| --- | --- | --- |
| PRISM | built and driven, not pressed on a device | `prism/desk-src/tools/confirm-two-press.mjs` passes, including the export cases, at 390x844 with WebView-stubbed dialogs |
| CORTEX | built and live | `cortex/site-src/src/asktext.js` in the shipped tree; site and APK both carry `vd19f94d`, so the APK carries the same page the site serves |
| EON | pressed on an emulator | `tools/release/eon-two-press-drive.sh` drives a delete and asserts the resting label is replaced by the armed label on the first press and the entity is gone after the second, measured in the view hierarchy rather than on a screenshot. The released APK carries it from 1.12.25; 1.12.24's payload stamps `1.12.24+86111028` and predates the fix |
| SENTRIX | **proved in code and driven as a unit - NOT pressed in the console** | `ident-console/tests/confirm-two-press.mjs` drives the shipped armPress helper in real Chrome through all four orderings and refuses a shipped file that still calls `confirm()`. A press on the real control has not happened: there is no non-production route to that console - a key comes only from login, first-run setup, invite redemption or SSO, the only API implementation is the shipped worker over D1, and the repository carries no wrangler binding config and no D1 schema, so a local run would need infrastructure that does not exist |

The SENTRIX row is the one to read carefully. A unit that drives the shipped helper is a weaker claim
than a press on the real control, and it is written that way on purpose: nothing in this repository has
pressed that control, and no count of `confirm(` calls is a substitute for it. That row stays open until
the console has a local dev setup.
