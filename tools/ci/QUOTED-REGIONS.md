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

### Still to convert

- the icon scan's step-body reader (the one whose comment-quoting-an-opener shape is case 1 above), and
- any lint that still counts quotes or matches a word anywhere on a line. The test is the rule below: if a
  finding can be produced by text inside a quoted string, a heredoc body, or a comment, it is not ready to gate.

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
