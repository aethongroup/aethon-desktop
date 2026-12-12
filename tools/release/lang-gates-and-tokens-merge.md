# Merge checklist: lang/gates-and-tokens-kotb

The person merging this branch is probably not the person who wrote it. Everything that has to happen at
merge time is here, and nothing that only matters to the author.

## 1. Remove the temporary imports

Two branches off main import the guarded prover from *this* branch, because main's copy has neither the
name check nor the Arabic refusal. The day this branch merges, those imports must go, or there will be two
provvers and the unguarded one will win the next time someone imports by path.

  - `lang/lucid-name-cells`: `tools/release/i18n_name_word_repair.mjs` and
    `tools/release/i18n_lucid_name_cells.mjs` import `verdictTwo` from `./i18n_roundtrip_prover.mjs` and
    define `machineWriteRefusal` locally as a one-line Arabic check.
  - `lang/prism-permission-key`: `tools/release/i18n_prism_permission_key.mjs` carries a full copy of
    `i18n_roundtrip_prover.mjs` in its diff.

After merging, both should import the merged file and delete their local copies. Check with:

    grep -rn "machineWriteRefusal = (code)" tools/release/

## 2. The name guard has three states, and the middle one is deliberate

  - a name inside a longer word (`PRISMu`, `DATUMi`, `PRISMA`) - drift, never written
  - a name with a separator-attached ending (`PRISM-i`, `PRISM:in`, `PRISM-ra`) - held, pending the owner's
    rule. Do not "fix" this by widening the check to let it through: the owner has not decided, and a
    convention in three languages is a drift in the other thirty-seven.
  - a name standing on its own - passes

## 3. What this branch does not contain

  - the 352 glued-name cells on main: they are being repaired under a 600-neurons-an-hour cap on
    `lang/lucid-name-cells`, visibility first. This branch stops new ones; it does not drain the pool.
  - am-ET: unoffered and untouched until the user answers.
  - the Arabic hand pass beyond ar-EG's eight cells.
