# The release-guard sweep, scoped before it is done

`tools/ci/lint-release-guard.py` reports 115 sites in 112 workflow files: a job that writes a release with a token
that cannot tell absent from unreadable, so a 403 read as "not there" creates a duplicate.

The fix per site is not a token substitution. It is a guard around the creation:

    rc=0; bash tools/release/release-exists.sh "$TAG" "$REPO" || rc=$?
    0 -> the release exists, create nothing
    4 -> absent, create
    3 -> could not read, stop as COULD-NOT-RUN

Four to six lines of bash per site, indented inside a YAML block, with the tag sometimes a literal and sometimes a
matrix expression, and some create lines spanning several lines with continuations. A hundred of those inserted at
the wrong indentation inside a matrix loop produce a release job that creates nothing or creates twice, which is worse
than the red gate.

## What is here

- `release-guard-sites.txt` - the lint's own finding lines, verbatim, all 115.
- `release-guard-files.txt` - the 112 distinct files.
- `release-guard-literal-tags.txt` - 88 files whose tag is a literal, so a wrong transform is visible by reading it.
- `release-guard-expression-tags.txt` - 15 files whose tag is an expression, where a wrong transform is invisible
  because the value is not in the file. Second pass, with the expressions expanded.
- `release-guard-no-create-line.txt` - 9 files the lint flags that have no `gh release create` line at all, so a
  transform keyed on that line would skip them silently and the sweep would report 103 of 112 as done. Each needs
  reading before anything is written near it.

## How it gets done

Batch of ten, each file read from origin/main at the moment of the edit, lint and workflow-parse on every file
touched, one commit per batch. Files with an in-flight change from another lane are skipped and named rather than
resolved. Before the first batch: one file's guarded block extracted and run against a stubbed `gh` three times -
exit 4 creates once, exit 0 creates nothing, exit 3 stops as could-not-run - because a guard reading a matrix
expression as a literal parses cleanly and creates the wrong thing. That harness runs per batch, not once.
