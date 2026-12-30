#!/usr/bin/env python3
"""A # inside a line-continued command is not a comment on the next line - it is a comment on the whole rest
of the command. Find that shape before a release step dies silently on it.

Bash removes a backslash-newline BEFORE it reads a line as a comment, so

    gh release view "$TAG" >/dev/null 2>&1 \\
      # --target pins the tag ...
      || gh release create "$TAG" ...

is one line, and the # comments out the || as well. What runs is a bare `gh release view`. On 2026-12-11 that
killed the publish step of Al-Hayat, Nur and ORION in every leg, exit 1, with no message at all - and it had
been in the file for months, because the only way to reach it is a tag that does not exist yet.

The shape this looks for: a physical line ending in a backslash whose next physical line begins with a #.

What is NOT that shape: anything inside a heredoc body. A heredoc is data - bash reads it to its delimiter and
never treats a # in it as a comment, whether the delimiter was quoted or not - so a test that writes the bad
shape out as a fixture is doing exactly the right thing. On 11 December this lint read the fixture inside
almahdy-android-src/gate/tests/strip-env-test.sh and flagged its bytes, and the lane's cheapest way out was to
rewrite the fixture as printf lines. The tooling must not teach people to weaken a test to please it, so
heredoc bodies are skipped, and the self-test proves both that they are skipped and that a real violation
before or after one is still caught.

  lint-continuation-comments.py FILE...      exit 0 clean, 1 the shape is present, 3 nothing was read
  lint-continuation-comments.py --self-test  exit 0 every branch proved
"""
import re
import sys

# A heredoc opener: <<WORD, <<'WORD', <<"WORD", <<\WORD, and <<-WORD which strips leading tabs. `<<<` is a
# here-string with no body, so the negative lookahead keeps it out.
# A heredoc opener inside a quoted string is data, not a heredoc. Measured 2026-12-15: this lint reported
# "delimiter EOF2 never closed" for tools/ci/emu-script-shape-test.sh:64, whose line is
#     heredoc=$'cat <<EOF2\ninside the here-doc\nEOF2\necho after\n'
# - a test INPUT: an ANSI-C string whose content is a heredoc, delimiter included. The checker read the opener and
# looked for a closing line that by construction is not there. Quoted spans are removed before the opener is
# searched for, so the lint sees what bash sees.
QUOTED = re.compile(r"\$'(?:[^'\\]|\\.)*'")


def strip_quoted(line):
    return QUOTED.sub(' ', line)


HEREDOC = re.compile(r'(?<!<)<<(-?)(?!<)[ \t]*(?:\'([^\']+)\'|"([^"]+)"|\\?([A-Za-z_][A-Za-z0-9_]*))')


def code_part(line):
    """The line up to a `#` that starts a comment: at the start, or after whitespace, outside quotes.

    A heredoc opener inside a comment is prose, not a redirect. Measured 2026-12-30 on the full run: this lint
    read tools/release/assert-tag-is-free.sh:248 - a comment that quotes the line it replaced, `python3 -
    "$TAG" <<'PYID'` - as an opener, found no PYID anywhere in the file, and reported that the guard's second
    half was inside an unclosed heredoc. `bash -n` parses the file. A reader that reports a fixed bug as a live
    one is the reader lying, and the cost is a release guard sent for repair while it works.
    """
    quote = None
    for i, ch in enumerate(line):
        if quote:
            if ch == quote:
                quote = None
            continue
        if ch in ("'", '"'):
            quote = ch
            continue
        if ch == '#' and (i == 0 or line[i - 1] in ' \t'):
            return line[:i]
    return line


def heredocs_on(line):
    """The heredoc bodies this line opens, in order, as (delimiter, strip_leading_tabs).

    A `<<` inside a quoted string is prose, not a redirect: `echo "a << b"` opens nothing. The giveaway is the
    quote right after the word, and without this check that line would start a "body" that runs to end of file
    and hide every violation after it - a false negative is worse than the false positive this fix is for.
    """
    out = []
    for m in HEREDOC.finditer(strip_quoted(line)):
        delim = m.group(2) or m.group(3) or m.group(4)
        if not delim:
            continue
        if line[m.end():m.end() + 1] in ("\"", "'"):
            continue
        out.append((delim, m.group(1) == "-"))
    return out


def scan(path):
    """(read_ok, continuations_checked, hits, notes). A heredoc body is skipped, never judged."""
    hits = []
    notes = []
    checked = 0
    try:
        lines = open(path, encoding="utf-8", errors="replace").read().split("\n")
    except OSError as exc:
        return None, 0, [f"{path}: could not read: {exc}"], []
    pending = []          # heredoc bodies still open, innermost last
    opened_at = None
    for i, line in enumerate(lines):
        if pending:
            delim, strip_tabs = pending[-1]
            # Leading whitespace is allowed on the closing line because most of these files are YAML `run: |`
            # blocks, where the indentation is YAML's and bash sees the block de-indented. A body line that is
            # the delimiter word plus indentation closes the heredoc in bash too, so this is the same rule.
            candidate = line.lstrip("\t") if strip_tabs else line
            if candidate.strip() == delim:
                pending.pop()
                if not pending:
                    opened_at = None
            continue
        stripped = line.rstrip()
        if not stripped.endswith("\\"):
            pass
        elif stripped.lstrip().startswith("#"):
            pass  # a comment block's own line ending in a backslash runs nothing
        else:
            checked += 1
            nxt = lines[i + 1] if i + 1 < len(lines) else ""
            if nxt.strip().startswith("#"):
                hits.append(f"{path}:{i + 1}: a line ending in a backslash is followed by a comment, so the "
                            f"comment swallows the rest of the command: {stripped.strip()[:80]}")
            elif not nxt.strip():
                # A BLANK LINE AFTER A BACKSLASH IS THE SAME FAILURE WITH NOTHING TO READ. Bash joins the
                # backslash to the empty line and the command ends there: every argument after it is lost,
                # exactly as when a comment eats it - and this is the shape people write by accident when
                # they delete a line out of the middle of a continuation. Measured 2026-12-27 alongside the
                # comment case (run 52077935367, tools/android/six-behaviours.sh:674).
                hits.append(f"{path}:{i + 1}: a line ending in a backslash is followed by a blank line, so the "
                            f"command ends there and everything after it is lost: {stripped.strip()[:80]}")
        opened = heredocs_on(code_part(line))
        if opened:
            pending.extend(opened)
            opened_at = i + 1
    if pending:
        # Bash reads to end of file looking for the delimiter and then refuses to run the script at all, so
        # nothing after this point could have run: skipping it is right, and saying so is what keeps it from
        # looking like a file that was checked to the end.
        notes.append(f"{path}:{opened_at}: the heredoc opened with delimiter {pending[-1][0]!r} is never "
                     f"closed, so the rest of the file was read as its body")
    return True, checked, hits, notes


def self_test():
    import os
    import tempfile
    d = tempfile.mkdtemp()

    def write(name, text):
        p = os.path.join(d, name)
        open(p, "w").write(text)
        return p

    # The shape the lint exists for, in a plain shell script.
    bad = write("bad.sh", 'run: |\n  gh release view x \\\n    # a comment\n    || gh release create x\n')
    good = write("good.sh", 'run: |\n  # a comment above the command\n  gh release view x \\\n    || gh release create x\n')
    # A BLANK LINE AFTER A BACKSLASH: the same failure with nothing to read.
    blank = write("blank.sh", 'run: |\n  gh release view x \\\n\n    || gh release create x\n')
    good_blank = write("good_blank.sh", 'run: |\n  gh release view x \\\n    || gh release create x\n\n  echo done\n')
    # The reported false positive: a quoted heredoc whose body IS the bad shape, which is data.
    quoted = write("quoted.sh",
                   "cat > fixture.sh <<'EOF'\n"
                   "gh release view x \\\n"
                   "  # the shape under test\n"
                   "  || gh release create x\n"
                   "EOF\n")
    # Same, unquoted: bash still reads the body as data, so it is not a comment either.
    unquoted = write("unquoted.sh",
                     "cat <<EOF\n"
                     "gh release view x \\\n"
                     "  # the shape under test\n"
                     "  || gh release create x\n"
                     "EOF\n")
    # The shape that produced a false report on 2026-12-15: a heredoc INSIDE an ANSI-C quoted string - the test
    # input in tools/ci/emu-script-shape-test.sh. Opener and delimiter are both data, so nothing is flagged.
    inside_string = write("inside_string.sh",
                          "heredoc=$'cat <<EOF2\\ninside the here-doc\\nEOF2\\necho after\\n'\n"
                          "echo done\n")
    # The other side of the rule: a heredoc genuinely open at end of file must still be named, or the fix would
    # have switched the check off for everyone.
    really_open = write("really_open.sh",
                        "cat <<'NEVERCLOSED'\n"
                        "gh release view x \\\n"
                        "  # data, but the delimiter never arrives\n")
    # A real violation AFTER a heredoc closes: proves the skip does not swallow the rest of the file.
    after = write("after.sh",
                  "cat <<'EOF'\n"
                  "gh release view x \\\n"
                  "  # data\n"
                  "EOF\n"
                  "gh release view y \\\n"
                  "  # a real comment\n"
                  "  || gh release create y\n")
    # A real violation BEFORE one: proves the skip does not start early.
    before = write("before.sh",
                   "gh release view y \\\n"
                   "  # a real comment\n"
                   "  || gh release create y\n"
                   "cat <<'EOF'\n"
                   "gh release view x \\\n"
                   "  # data\n"
                   "EOF\n")
    # <<- strips leading tabs from the delimiter line.
    tabs = write("tabs.sh", "cat <<-EOF\n\tgh release view x \\\n\t  # data\n\tEOF\n")
    # A here-string has no body, so a violation right after it is still a violation.
    herestring = write("herestring.sh", "cat <<<\"x\" \\\n  # a real comment\n  || true\n")
    # A heredoc inside a YAML `run: |` block: opener and closer both indented, which is how every workflow in
    # this repository writes one. A violation after it must still be caught.
    yaml_block = write("block.yml", "jobs:\n  a:\n    steps:\n      - run: |\n"
                                    "          python3 - <<'PY'\n"
                                    "          print(1)\n"
                                    "          PY\n"
                                    "          gh release view y \\\n"
                                    "            # a real comment\n"
                                    "            || gh release create y\n")
    # A `<<` in prose opens nothing. Read as an opener it would start a body that never closes and hide the
    # violation below it, which is the failure mode that matters more than a false positive.
    prose = write("prose.sh", "echo \"no heredoc here << there\"\n"
                              "gh release view y \\\n"
                              "  # a real comment\n"
                              "  || gh release create y\n")
    # A COMMENT that quotes a heredoc opener opens nothing. This is the shape that reported a working release
    # guard as having its second half inside an unclosed heredoc: the comment below is the real line, quoted.
    comment_open = write("comment-open.sh",
                         "# THE PROGRAM CANNOT COME IN ON STDIN. This was `python3 - \"$TAG\" <<'PYID'`,\n"
                         "# and a heredoc replaces the pipe.\n"
                         "gh release view y \\\n"
                         "  # a real comment\n"
                         "  || gh release create y\n")
    unterminated = write("unterminated.sh", "cat <<'EOF'\ngh release view x \\\n  # data\n")

    fails = 0
    def expect(label, path, want_hits, want_note=False):
        nonlocal fails
        ok, _checked, hits, notes = scan(path)
        if ok is None:
            print(f"self-test FAILED: {label} could not be read: {hits}")
            fails += 1
            return
        if want_hits and not hits:
            print(f"self-test FAILED: {label} was NOT caught - the rule no longer covers it")
            fails += 1
        elif not want_hits and hits:
            print(f"self-test FAILED: {label} was flagged, so the lint refuses something that runs fine: {hits}")
            fails += 1
        if want_note and not notes:
            print(f"self-test FAILED: {label} was skipped without saying the heredoc never closed")
            fails += 1

    expect("the shape in a plain script", bad, True)
    expect("a comment above the command", good, False)
    expect("the shape inside a quoted heredoc", quoted, False)
    expect("the shape inside an unquoted heredoc", unquoted, False)
    expect("a violation after a heredoc closes", after, True)
    expect("a violation before a heredoc opens", before, True)
    expect("the shape inside a <<- heredoc", tabs, False)
    expect("a violation after a here-string", herestring, True)
    expect("a violation after a << in prose", prose, True)
    expect("a violation after an indented heredoc in a run block", yaml_block, True)
    expect("a blank line after a backslash", blank, True)
    expect("a blank line elsewhere in the file", good_blank, False)
    expect("a heredoc opener quoted inside a comment", comment_open, True)
    expect("an unterminated heredoc", unterminated, False, want_note=True)
    if fails:
        return 1
    print("self-test passed: the shape is caught in a plain script, after a heredoc closes, after a "
          "here-string, after a << written as prose, after an indented heredoc in a run block, and when the "
          "line after the backslash is blank; it is not caught inside quoted, unquoted or <<- "
          "heredoc bodies, a blank line anywhere else is not flagged, and an unterminated heredoc says so "
          "instead of passing as a clean read")
    return 0


def main(argv):
    if "--self-test" in argv:
        return self_test()
    files = [a for a in argv if not a.startswith("-")]
    if not files:
        print("COULD-NOT-RUN: no files given, so nothing was read")
        return 3
    total = 0
    hits = []
    notes = []
    read = 0
    for f in files:
        ok, checked, h, n = scan(f)
        if ok is None:
            hits.extend(h)
            continue
        read += 1
        total += checked
        hits.extend(h)
        notes.extend(n)
    if read == 0:
        # Name what could not be read. On 7a3a230 this printed the sentence above and nothing else: the step
        # had handed it six paths, three of them deleted by that very push, and the run read as a defect in
        # the files it was checking. A could-not-run that does not say what it could not find is the same dead
        # end as a pass, so every unreadable path is named, and the reason comes from scan() with it.
        print(f"COULD-NOT-RUN: not one of {len(files)} file(s) could be read")
        for line in hits[:40]:
            print("  " + line)
        if len(hits) > 40:
            print(f"  ... and {len(hits) - 40} more")
        return 3
    if read < len(files):
        # Some were read and some were not: the verdict is about the ones that were, and the ones that were not
        # are named rather than folded into a count.
        print(f"note: {len(files) - read} of {len(files)} file(s) could not be read and were not judged")
    for n in notes:
        print("note: " + n)
    for h in hits:
        print(h)
    print(f"{read} files read, {total} line continuations checked, {len(hits)} of them ending in a comment "
          f"or a blank line")
    if hits:
        # A RED HAS TO SAY WHY ON A LINE A PERSON CAN ACT ON. This exited 1 with its findings printed as bare
        # paths and no line starting FAIL, so the full run's receipt showed a step that failed and named
        # nothing - the class tools/ci/lint-red-says-why.py exists for, one level below the checks it polices.
        print(f"FAIL: {len(hits)} line continuation(s) end in a comment or a blank line, so the command they "
              f"continue ends early and the rest of it is lost - each one is named above")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
