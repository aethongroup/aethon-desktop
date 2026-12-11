# Real sidecars, run through the publish gate's reader

Every file here was downloaded from a published release of `aethongroup/aethon-desktop`;
`SOURCES.tsv` names the tag each one came from. They are here as inputs, not as fixtures: a corpus
written from what the reader expects can only confirm what the reader already assumes.

Why: on 2026-12-11 the CORTEX macOS publish step refused three correct builds in a row, and each
refusal was a reader that had been written against one shape and had never met another -

- a sidecar sitting in a subdirectory of the files it names,
- a sidecar sitting in the parent of them,
- a sidecar carrying a `bundle <hash>  CORTEX.app (arm64)` line beside its checksums.

Every one was found by spending a full build run. This corpus is the cheap version: run
`tools/release/publish-gate-corpus.sh` and the gate reads every real sidecar in the fleet, or names the
one it cannot.

Adding a shape: download the sidecar from its release, drop it in, add its line to `SOURCES.tsv` with
the tag. Do not hand-write one, and do not edit one to make the gate pass.
