# Shared language gate

Two scanners, run over every product's **shipped** locales rather than each product's own copy,
because the vocabulary is shared and one run should tell us the state of the group.

## untranslated-scan.py (from CORTEX)

Finds the three ways a user ends up reading English:

- `missing` - the key is not in the locale file at all, so `t()` falls back to the English key. No
  shape check and no English-value check can see this, which is how the class survived.
- `identical` - the value is the English key (case and surrounding punctuation ignored), longer
  than 12 characters, not a proper name, no scheme token.
- `english` - three or more ordinary source words in a row.

It walks the union of keys across the product's own locale files, not a fixed source list: the
fallback it hunts is exactly a key that exists everywhere except one file.

The baseline only shrinks. A finding that is not pinned fails; a finding that is gone is dropped
on `--update`, so a fix never blocks a build.

The corpus floor is per product and comes from the environment (`FLOOR_FILES`, `FLOOR_KEYS`). A
scan that walked nothing must be visible as a scan that walked nothing, never as a clean result.

## Running it

    FLOOR_FILES=<files> FLOOR_KEYS=<keys> python3 untranslated-scan.py

Expects `i18n-src.json` and `public/i18n/*.json` in the working directory.

## Shipped-corpus numbers, measured from live packs

| product | corpus walked | findings | missing | identical | english |
|---|---|---|---|---|---|
| CORTEX | 97 files x 1,079 keys = 104,663 | 729 | 585 | 142 | 2 |
| PRISM | 96 files x 477 keys = 45,792 | 211 | 175 | 35 | 1 |
| FORGE | 96 files x 295 keys = 28,320 | 97 | 96 | 1 | 0 |

## Still to add

EON's English-baseline check (`tests/i18n-english-regression.mjs` plus a pinned baseline that only
shrinks) is the other half and is not in this directory yet.
