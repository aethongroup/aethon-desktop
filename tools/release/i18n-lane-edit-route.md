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

6. **Restamp the tree in the same commit, because a pack edit is a byte edit.** A tree's build id is derived
   from its own bytes, so any pack you touch moves the id - and a commit that moves the id without moving the
   carriers leaves the tree advertising a build its files do not derive. Run
   `node tools/release/restamp-stale-trees.mjs` before you commit (it is also the pre-commit hook, installed by
   `tools/ci/install-pre-push-hook.sh`), then paste the proof into the commit message:
   `node tools/release/web-tree-stamp.mjs --tree <tree>`. The rule is the same for every lane and every tree:
   **whoever changes a tree restamps it in the same commit, not the next one.**

## What happened when this was not followed

- A fill appended keys to the end of 66 positional packs. Every one of them stopped lining up with `LUCID_SRC`,
  and slot 229 read `""` in all 96 - not a missing translation, a moved one. Cost: one fleet red and a realign.
- A fill turned `{when}` into `{متى}` in 222 FERRY cells and the page printed the stray token. That is why the
  placeholder rule exists and why it runs on every product now.
- `b9c3dc066` ("lucid cy-GB: the two half-Welsh cells from the fill") changed two cells in a LUCID pack and
  nothing else. lucid-web's carriers stayed at v7188a5f while its bytes derived v74f19d1, the build-id
  invariant went red on main (run 49220844246, step 9), and the repair needed a version bump as well as a
  restamp - because the site had already deployed the new bytes under the unchanged 1.10.34 label. One cell
  edit, one red on the invariant, and a release to put the phone back in step with the page.
- A lane added a fourth placeholder `{v4}` to a sentence whose code fills three. The gate caught it
  ("templated slots are broken in 94 pack(s)") because the packs did not have it, which is the check working.

## The last step of any edit, after the fill has already finished

A pack file is part of the bytes a content-addressed build id derives from. Two ways this went wrong on
2026-12-14, both of them ours:

- A fill landed in `lucid-web/i18n` and touched no carrier, so the tree derived `va0c9f06` while `sw.js`,
  `index.html` and `version.json` still said `v27f2779`. The build-id invariant went red in the fleet and
  another lane restamped it (`86e170e7`).
- The five fillers next to the guarded one (`i18n_gemini_fill`, `lucid-fill-keys`, `lucid-fill-two-keys`,
  `prism-fill-keys`, `prism-i18n-fill`) wrote packs and called no guard at all. They do now.

An in-tool guard is an early warning, not the last word: an edit made after the fill - putting an English
token back into a value the route translated inside the braces, for instance - is a byte change the filler
never saw. So the last step before the commit is, by hand:

    node tools/release/i18n_write_guard.mjs --check     # names every stale tree, changes nothing
    node tools/release/i18n_write_guard.mjs --only <tree>   # restamps the one you wrote to

`--check` exits 1 when a tree describes bytes it no longer has, 3 when no content-addressed tree was in the
checkout at all, and prints how many trees it read beside how many it found. A git hook cannot be that last
step here: these sandboxes run git with `core.hooksPath=/dev/null`, so an installed hook never fires.

## What is not a lane edit

- Adding a locale to a picker to make a gap disappear.
- Machine-translating Arabic: it is hand-written by the owner's rule, and a machine pass over an Arabic pack is
  refused outright rather than reviewed.
- Dropping a locale, or baselining a value, to get green. A red that names a string is the gate doing its job.
