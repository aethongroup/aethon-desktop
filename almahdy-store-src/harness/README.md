# Test harness (mock backend, headless Chrome)

- srv117.mjs: static mock server on :8811 serving this folder.
- cold.mjs <fixture.png> <shot-name>: reads one paper fixture through the real app and prints STATE/UI/DBG, saves a screenshot.
- synth.mjs: feeds synthetic paper lines through the real parser (digit forms, mixed digits, glued digits).
- probe.mjs: dumps stored data and every display surface that shows an item name.

Run: `cd harness && (node srv117.mjs &) ; sleep 3 ; node cold.mjs ../fixtures/paper3.png shot ; pkill -f srv117.mjs`
Nothing here writes to the production database; the mock serves local files only.
