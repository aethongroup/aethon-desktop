# Contributing

1. `python3 tests/run.py` must pass before and after your change (about 15 seconds, no network).
2. Changing a table? Add a numbered step to `src/migrate.js`. Never edit an old step. See RELEASING.md.
3. New behaviour needs a test in `tests/`. A security rule needs a test that fails when the rule is removed.
4. Add one line to `CHANGELOG.md` under the next version: `- English // العربي`.
5. Shell scripts must pass `shellcheck -S warning`.
