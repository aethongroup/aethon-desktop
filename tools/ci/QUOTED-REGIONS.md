# A text lint cannot tell a command from a string, and three of ours did not know it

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

## The rule until there is a shared answer

**If a lint's finding can be produced by text inside a quoted string, a heredoc body, or a comment, it is not
ready to gate anything.** It may exist as a tool, printing its denominator and what it could not read.

## The answer, when someone builds it

One tokenizer, shared, that says for each line which regions it carries: command position, single-quoted,
double-quoted, heredoc body, comment. It does not need to be a shell parser - it needs to be right about
quotes, heredocs and continuation lines, which is the whole of the problem these three hit. Every lint that
cares about commands then asks it instead of running a regex over raw lines.

The acceptance test is the three cases above, in one fixture file: the icon scan must not open a heredoc on a
quoted opener, the plant tool must not see `awk` inside a sed program, and the bypass lint must not read an
`exit 0` inside an awk program as a shell exit. A tokenizer that passes those three and the tree's own lints is
the one to use; one that passes only its own unit cases is not.
