# 2026-12-14 — a workflow that ships the current line carries no version in its name

## The rule

A workflow **anyone dispatches for the current line** gets no version in its display name.
A workflow that **is the record of a cut that already happened** keeps the version it made.

The two are different things and the version means something different in each.

## Why the first half

`cortex-desk-584.yml` was named `CORTEX desktop 5.84.0 DATUM release (Windows)` while the tree
was at 5.87.3. A display name is the first thing a person reads in Actions when they are looking
for what shipped, so it is a carrier of the version — the same defect as the four carriers in a
web tree, aimed at a human instead of at a gate.

The difference is that a gate can be made to catch a carrier and nothing can catch a name. It
fails no check, so nobody updates it in the commit that moves the version, and it is wrong within
one release. It is now `CORTEX desktop (Windows)`. The version lives in the tree and on the tag;
a name that repeats it is a third copy that only drifts.

The same reasoning applies to every leg of the current line: mac, linux, publish, and the
per-product equivalents. A name that claims to describe "the release" is a claim, and a claim
needs a check to keep it true.

## Why the second half, and which files it exempts

`cortex-desk-511.yml`, `512`, `578`, `579`, `581`, `583-linux` carry versions in their names too,
and they are **deliberately exempt, not overlooked**. Each is a snapshot of one cut that already
happened: `5.83.0-linux` says which cut that file made, and that is the only thing it knows.
Renaming it to a versionless shape erases the fact instead of maintaining it. Nobody dispatches
these for the current line; they are records.

The test is not the file's age or its number. It is: **can a person dispatch this expecting the
current release?** If yes, its name carries no version. If no, its name may record one.

## What this does not cover

The workflow's file name (`cortex-desk-584.yml`) is not the display name and was left alone: it is
referenced by dispatch calls and by docs, and renaming it is a different change with its own cost.
The display name is what a person reads, and that is what this decision governs.
