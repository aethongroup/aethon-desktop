# Fixtures for `tools/release/frames-table.mjs`

Every file here is shaped like the real thing and is not a capture. The shas are repeated hex digits and the tags
say `fixture-web-...`, so a row that came from here cannot be mistaken for one a runner wrote.

- `covered.jsonl` - PRISM at 390 and 1440, every field measured. The covered product.
- `one-width.jsonl` - PRISM at 390 only. A product with a row, and a width with none.
- `unmeasured.jsonl` - PRISM at 390 and 1440, with `build_id` and `height` written as `unmeasured` on the 1440
  row: exactly what the recorder writes when a run could not fill a field.
- `empty.jsonl` - zero bytes: a manifest with no captures in it.
- `broken-line.jsonl` - two good rows and a third line that is not JSON.
- `extra-product.jsonl` - PRISM at both widths, plus a SENTRIX row the fleet list below does not name.
- `fleet-three.json` - a fleet list shaped like `frames-targets.json`, naming PRISM, LUCID and EON.

`node tools/release/frames-table.mjs --selftest` runs the reader against these files and asserts both directions of
every gate: the condition that must go red, and the condition that must stay green. A fixture added here without a
case beside it is furniture, so the case and the file belong in the same change.
