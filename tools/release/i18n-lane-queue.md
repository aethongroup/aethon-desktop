# The language lane's queue

Written 2026-12-13 because a todo with no owner and no queue is how two days pass without anyone noticing. Order is
the order; nothing here is a promise about when.

## 1. In progress - the drift top-up

1,967 cells of keyset drift across 65 packs. The prover carries about 45% of the cells it can judge and about 40% of
the drift is short labels no instrument here can judge. Held on the route's budget: 2,000 neurons a window, and one
six-pack batch spends it (`/translate-instruct` answers 429 with `spent_neurons` 1998.5 of 2000). Resumes when the
window resets, and only for packs whose language has a dictionary and the animal-word scan behind it.

## 2. Waiting on other lanes

- FORGE `public/i18n/bs.json`, eight ekavian values. Patch relayed to the FORGE lane; it lands with its next ship
  because that repo's version writer owns the number.
- The aethon-desktop `forge-site/i18n/bs.json` fix is **moot**: `forge-site/` was deleted at 07af9450 as a checked copy
  that nothing serves. The commit stays in history and touches nothing.
- PRISM `desk-src/app/index.html`, written 2026-12-17 with the seek guard: one English sentence needs a key. The
  export's failure detail - `"<clip> at 1.2s: frame did not decode"` - ships as plain text appended to the
  localized `expErr` line, so a failed export explains itself in English inside an Arabic interface. It was left
  as plain text on purpose: the fix is a correctness fix and should not wait on a fill. It wants one English key
  and the packs behind it, and adding the key moves the asked key set, so `tools/release/served-i18n-known.json`
  must be re-recorded with `--record-keyset` in the same commit as the fill, not before it - the gate refuses to
  compare against a key set that has moved.

## 3. Queued next - the 16 counted sentences

Verified from the tree, not from the map's own count:

- `site.html` carries the counted-noun map `CNT` with **18 entries**.
- **16** of them are rendered through the plural path (`tn`/`tf` -> `cnts`).
- **2** are inert and stay out: `languages` is rendered with `t('languages').replace('{n}', numF(...))` in the picker,
  so its family is never consulted and its sentence correctly keeps its noun; `lng_total` has no call site at all -
  the picker renders `lng_total2` and `lng_cover` - so both the string and its map entry are dead.
- The work is therefore 96 packs x 16 sentences: move the counted noun out of the sentence and into the cell, so
  plural forms can be added at all. Until it lands, any cell - aliased or filled - doubles the noun ("Kern Kerne") or
  drops the number. A missing string reads as English; a doubled noun reads as broken.

First step, and it is a measurement rather than a rewrite: run the rendered gate at n=1, 2 and 5 for every pack and
every one of the 16 keys, and count per pack how many sentences still carry the noun in the count slot. That is the
size of the rewrite, and it is also the before-state the after-state will be compared against.

The rewrite itself is per-language work - Russian puts the counted noun before the number, Welsh mutates a noun after
a numeral, Arabic already reads correctly - and it belongs with the same native pass the cells need. It cannot be
machine-filled: a machine cannot decide where the noun belongs in a sentence it did not write.

Contract: `tools/release/i18n-plural-format.md`, approved 2026-12-11. Its own text says implementing the cells is a
product-lane task; this queue is where that task now sits.

## 4. Blocked on the user

- The native pass: 38,007 Latin-script values are unverified translation, not missing translation. The pilot showed a
  rule can separate hr/bs/sr but one string per language is not coverage, so the number stays 38,007 until something
  reads those values in their own language.
- Two decision strings, short in 100 and 72 packs.

## What is not in this queue

Filling anything in a language where nothing can check the result. The prover proved a value with cats in it
("Removido; gatos mantidos"), so the prover is a formality; a person reading the value, a dictionary and the
animal-word scan are the checks. See `tools/release/i18n-route-limits.md`.
