# When a gate sends you into a language pack

Written 2026-12-14, after two lanes in one night edited language files to satisfy a gate and one of them guessed.
This is the route, so the next lane does not have to.

## What the gate is telling you

`check-tree` refuses a tree where the inline English in a page has drifted from `lang/en.json`:

    inline English has drifted from lang/en.json in 1 key(s) (some_key) - the pack is the reference,
    so land the page copy or the pack, whichever is right

The pack is the reference for **the key's English text**. That does not make it the reference for the sentence's
shape: the placeholder set is a contract with the code that fills it, and it is not yours to change.

## The route

1. **Decide which side is right, in one sentence, in the commit message.** Page copy or pack. Never both "to be
   safe": two spellings of one sentence is the defect the gate exists for.
2. **Edit English and every pack that carries the key, in the same commit.** A key added to `en.json` alone is
   96 packs showing English; a key changed in `en.json` alone is 96 packs showing the old sentence.
3. **The placeholder set does not move.** Same tokens, same count, same names. If the sentence genuinely needs a
   new token, that is not a lane edit - stop and ask main, because the code that fills the slot has to change in
   the same release and every pack has to be re-read.
4. **Run the gates before you push**, and paste their lines into the commit message:
   - `node tools/release/i18n-placeholders.mjs --self-test` (the rule itself)
   - `node tools/release/i18n-placeholders.mjs --surface <product>` (your product's packs; it prints how many
     files it read beside how many it found, and exits 3 when it read nothing)
   - the product's own pack gate, e.g. `node tools/release/lucid-pack-align.mjs` for LUCID
5. **Write packs through the tool that owns their format.** A positional pack (LUCID) must stay in `LUCID_SRC`
   order: append a key by hand and every slot after it moves, which reads as "slot N is empty in every pack"
   rather than as a misplaced value. `lucid-pack-align.mjs --write` is the writer; if it refuses with "the repair
   is to decide which side is right", it means both sides carry a value and a person has to choose - do not
   override it.

## What happened when this was not followed

- A fill appended keys to the end of 66 positional packs. Every one of them stopped lining up with `LUCID_SRC`,
  and slot 229 read `""` in all 96 - not a missing translation, a moved one. Cost: one fleet red and a realign.
- A fill turned `{when}` into `{متى}` in 222 FERRY cells and the page printed the stray token. That is why the
  placeholder rule exists and why it runs on every product now.
- A lane added a fourth placeholder `{v4}` to a sentence whose code fills three. The gate caught it
  ("templated slots are broken in 94 pack(s)") because the packs did not have it, which is the check working.

## What is not a lane edit

- Adding a locale to a picker to make a gap disappear.
- Machine-translating Arabic: it is hand-written by the owner's rule, and a machine pass over an Arabic pack is
  refused outright rather than reviewed.
- Dropping a locale, or baselining a value, to get green. A red that names a string is the gate doing its job.
