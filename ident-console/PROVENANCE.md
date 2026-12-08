# Where these bytes came from

`src/` and `provenance.json` describe the Worker script that Cloudflare runs for
https://sentrix.aethongroup.workers.dev.

- Worker `sentrix`, account `958e5017e0e74e6858938ea978382ae9`
- 1,261,166 bytes, sha256 `c5f5d1635d34ef15247d1c65b5f8fd7753293b0bdebd1919dfb588808e1e26e9`
- Captured 2026-12-08T11:47:30Z from the `sentrix-console-script` artifact that the deploy workflow
  (aethongroup/aethon-desktop, run 48053063391) keeps of the script it deployed. That artifact's
  `patched.mjs` is byte-identical to what the Worker answers with, and `src/` is that file split at
  top-level boundaries and nothing else.

## What is missing

The bundle ends with a `//# sourceMappingURL=` comment and the map itself was never stored, so the tool
that produced the bundle cannot be recovered from it. `src/` therefore holds the shipped bytes rather than
a reconstruction of the original authoring tree: 13 files, split where a top-level declaration begins,
joining back to the exact deployed script. `src/manifest.json` records each file's size, hash and opening
characters.

## Earlier copies, and why they are not used

`aethon-desktop/sentrix-engine/deployed/PROVENANCE.md` records a 979,227-byte baseline from
2026-12-07T11:16:27Z, and notes that the newest source project anyone had at the time rebuilt to 754,726
bytes - 224,501 bytes smaller than the script that was live then. That source was never the source of
this artifact. The live script grew to 1,254,568 bytes on 2026-12-08T11:39Z and 1,261,166 bytes at
11:47Z as patches were applied to it in place.

## The rule this repository replaces

Between 2026-12-07 and 2026-12-08 every change to this page was a string patch applied to the live
script, with anchors that had to match exactly once. Three of those patches failed in three ways on
2026-12-08: a duplicate function declaration (rejected by Cloudflare), a bundler helper call left in
page-side code (a ReferenceError that took the console down while every byte check passed), and an
"already applied" test that compared non-ASCII replacement text. Console changes are source edits and a
deploy now, and the deploy is not done until `tools/render-check.sh` passes.
