# A text lint cannot tell a command from a string, and three of ours did not know it

## What landed, and what is left

`tools/ci/shell_regions.py` is the shared answer, and three lints now call it. `classify(text)` returns one `Line`
per line carrying the regions that line holds - `command`, `single`, `double`, `heredoc`, `comment` - and
`command_positions(lines)` yields only words that start in command text. `quoted_regions_after()` answers the other
half: where the quoted program that follows a tool name begins, where it ends, and whether it ends at all. It is a
library, not a lint; a lint asks it.

A line it cannot decide is `unknown` with a reason and yields no commands. That is the one behaviour the three
local answers each lacked: an unclassifiable line read as command position reproduces the bug in a new place.

**Measured on the tree, 2026-12-30:** 1177 shell and workflow files, 247,290 lines, 84 lines reported `unknown`
with a reason (0.03%). None is silently command text. The `unknown`s in `.yml` files are YAML read as shell, which
is not how a lint uses it.

### The fixture is the three cases as their real lines

| case | the line it uses | from |
|---|---|---|
| icon scan | a comment that quotes `<<'EOF'` while explaining one | the shape a step-body reader met |
| plant tool | `sed 's/if own_has "\$file" && awk/if awk/' ...` | `tools/ci/pipe-status-attribution.test.sh:135` |
| bypass lint | an awk program's `exit 0 }'; then` | `tools/release/toolchain-floor.sh:41-44` |

plus one case found by sweeping the tree with the tokenizer: a double-quoted string whose content is a command
substitution carrying its own quotes and apostrophes, `tools/release/payload-file-guard.sh:175`.

The fixture was proved to fail on the defect it names. With `_find_close`'s first bug put back - it compared a byte
to the region's *name* instead of its quote character - the bypass case reports the quote closing at the `n` of
`then`. A fixture that has only ever passed has measured nothing.

### Converted, each with the case that caught it

1. **`tools/ci/lint-workflow-shell.py` `_heredoc_mask`** - the worst shape found: it opened a heredoc on a
   *comment* that quoted an opener, and treated every line below it in the step as data. It masked the plain
   `cmd` / `rc=$?` pair that this file's rule 2 exists to catch, and reported that step clean: a guard failing
   open on its own bug. Its self-test now carries that step - exit 1 with the tokenizer, exit 0 with the old mask.
2. **`tools/ci/lint-quoted-programs.py`** - command position and quote parity were two hand-rolled guesses; the
   extraction took the first single-quoted string after the tool name, which for `awk -F'[(,)]' -v label="$2" '...'`
   is the field separator. Four real programs came back as "does not parse" under a first attempt at the
   conversion and are fine; the option-argument rule fixed it. Now 49 programs, 0 that do not parse, 7 unread (was
   52 / 0 / 10).
3. **`tools/ci/lint-gate-exit-bypass.py` `code_lines`** - toggled "inside a program" on every odd apostrophe in a
   line, so one apostrophe in a sentence hid every line below it. Two declarations in the tree were invisible that
   way: `.github/workflows/downloads-page.yml:2613` and `tools/release/step17-run.sh:86`. On a planted tree the old
   reader exits 0 and the new one exits 1 on the same file.

### Converted after the first three

4. **`tools/release/icon-gate-coverage.py` `refuses`** - the icon scan itself. It searched every raw line in a
   forty-line window for `exit <something>`, so a comment saying what a refusing gate would do read as the gate
   refusing. It classifies only the step body now: the file is YAML, and classifying the whole file carried an
   apostrophe out of a workflow's prose and made a correct row read as "a report that cannot fail".
5. **`tools/ci/lint-workflow-shell.py` `_inner_shell_mask`** and **`tools/ci/lint-jq-program.py` `scan`** - the
   sweep below found both. The first toggled on an odd apostrophe per line and unmasked the rest of a
   `bash -c` body whose text carries one; the second skipped a real call inside `out="$(jq ...)"` because the
   prefix held one double quote.

### The one the tree taught back

The quoted-program extraction needed a third shape before it was right, and each wrong one measured itself:

- stopping at the first closing quote: 689 findings on this tree, because the shell joins `'a'"b"'c'` into one
  word and this tree writes exactly that to put an apostrophe inside a program (`'"'"'`);
- carrying whole lines forward instead: 0 findings and a self-test that could no longer see its own case, because
  a bare apostrophe ends the word early and the tool receives a fragment - the defect the lint exists to find;
- joining the pieces the shell joins and stopping where the shell stops (`shell_word()`): 48 programs, 0 that do
  not parse, 5 unread, and the apostrophe case refused again.

A reader is not ready to gate until both of its directions have been measured on the real tree, not only on a
fixture.

### Still to convert

The sweep table at the end of this file: 32 files that look for shell tokens in raw text, each to be probed
with the rule below.

## The rule until every lint asks

**If a lint's finding can be produced by text inside a quoted string, a heredoc body, or a comment, it is not
ready to gate anything.** It may exist as a tool, printing its denominator and what it could not read.

## The three findings this file was opened for, as they were written on 2026-12-30

Measured on 2026-12-30, three tools in one night, one cause:

1. The icon scan read a comment that quoted a heredoc opener as an opener, and looked for a step body in a file
   that had none.
2. The plant tool read `awk` inside a sed expression - `sed 's/if own_has ... && awk/if awk/'` - as an awk
   invocation, and handed a sed program to awk.
3. The gate-exit-bypass lint read the awk program's own `exit 0 }'; then` as a shell exit that turned a
   could-not-measure into a pass, and reported it against the program rather than against any decision the
   script made.

Each was fixed where it was found: a quote state carried across lines, a command-position test, a
contiguous-comment rule. Three local answers to one question, and each of them can be wrong in a way the others
already solved.

## What the library does not model, and says so

- A top-level `$( ... )` that runs past the end of its line is read as command text; quotes inside it behave as at
  top level.
- A substitution *inside a double-quoted string* that runs past its line is `unknown`.
- A caller that meets `unknown` must print the reason and measure nothing there. The gate-exit-bypass lint is the
  one exception, and says why in its own comment: it reads an unknown line as shell, because dropping it would
  hide a bypass, and the cost of that choice is a visible finding rather than a silent miss.
## The sweep, as of 2026-12-30

The rule below, applied mechanically. A scan of `tools/` for the four hand-rolled tests - a comment decided by a
line prefix, quote parity, a raw `exit` search, a raw heredoc match - finds 37 files. Five ask the tokenizer
(`shell_regions.py` itself, `lint-workflow-shell.py`, `lint-quoted-programs.py`, `lint-gate-exit-bypass.py`,
`lint-jq-program.py`, `release/icon-gate-coverage.py`). The rest are below, with the smell that flagged them,
and they are the remaining work rather than findings: a `comment-by-prefix` check is right for a YAML file and
wrong for a shell body, and only a probe says which one it is.


**The probe.** For a lint with a text-level entry point, hand it a snippet where the token it looks for appears
only inside a comment and inside a double-quoted `echo`, and see whether it reports. Probed clean this way:
`lint-flattened-exit.py` (its `scan()` returns no findings on that snippet) and `lint-swallowed-failures.py`
(`judged()` returns False on the comment line and on the quoted string).

| file | flagged by |
|---|---|
| `tools/check-versioncode.py` | `comment-by-prefix` |
| `tools/ci/credential-signing-probe.py` | `comment-by-prefix` |
| `tools/ci/gate-stages.py` | `comment-by-prefix` |
| `tools/ci/lint-absent-input.py` | `comment-by-prefix` |
| `tools/ci/lint-android-body-gate.py` | `comment-by-prefix` |
| `tools/ci/lint-asset-names-from-tags.py` | `comment-by-prefix` |
| `tools/ci/lint-checkout.py` | `comment-by-prefix` |
| `tools/ci/lint-concurrency-claim.py` | `comment-by-prefix` |
| `tools/ci/lint-continuation-comments.py` | `comment-by-prefix` |
| `tools/ci/lint-defaulted-inputs.py` | `comment-by-prefix`, `raw-exit-search` |
| `tools/ci/lint-direct-publishes.py` | `comment-by-prefix` |
| `tools/ci/lint-dispatch-permission.py` | `comment-by-prefix` |
| `tools/ci/lint-emulator-drift.py` | `comment-by-prefix` |
| `tools/ci/lint-expansion-quotes.py` | `comment-by-prefix` |
| `tools/ci/lint-fixture-coverage.py` | `comment-by-prefix` |
| `tools/ci/lint-flattened-exit.py` | `comment-by-prefix` |
| `tools/ci/lint-gate-adapter.py` | `comment-by-prefix` |
| `tools/ci/lint-gate-rows.py` | `comment-by-prefix` |
| `tools/ci/lint-mode-flag-refusal.py` | `raw-exit-search` |
| `tools/ci/lint-pipe-status.py` | `raw-exit-search` |
| `tools/ci/lint-pipefail-empty.py` | `comment-by-prefix`, `raw-exit-search` |
| `tools/ci/lint-probe-guards.py` | `raw-exit-search` |
| `tools/ci/lint-publish-gate.py` | `raw-exit-search` |
| `tools/ci/lint-schedule-names.py` | `comment-by-prefix` |
| `tools/ci/lint-shared-gate-scripts.py` | `raw-exit-search` |
| `tools/ci/lint-swallowed-failures.py` | `comment-by-prefix` |
| `tools/ci/lint-tool-absence.py` | `comment-by-prefix` |
| `tools/ci/org-gate-scripts.py` | `raw-exit-search` |
| `tools/ci/workflow-env-reads.py` | `comment-by-prefix` |
| `tools/release/apk-behind-coverage.py` | `comment-by-prefix` |
| `tools/release/no-token-in-url.py` | `comment-by-prefix` |
| `tools/release/signer-identity.py` | `comment-by-prefix` |

A file on this list is not accused of anything. It is the list to work through with the probe, and the ones that
fail the probe are converted the way the five above were: ask the tokenizer, and prove the conversion with the
input that caught the old reader.

