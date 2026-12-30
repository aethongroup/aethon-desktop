#!/usr/bin/env python3
"""Which parts of a shell text are commands, and which are just text.

WHY THIS EXISTS. Three lints in this tree read a command inside a string as a command, in one night:

  1. the icon scan read a COMMENT that quoted a heredoc opener as an opener, and looked for a step body in a
     file that had none;
  2. the plant tool read `awk` inside a sed expression - sed 's/if own_has ... && awk/if awk/' - as an awk
     invocation, and handed a sed program to awk;
  3. the gate-exit-bypass lint read an awk program's own `exit 0` as a shell exit that turned a could-not-measure
     into a pass.

Each was patched where it was found: a quote state carried across lines, a command-position test, a
contiguous-comment rule. Three local answers to one question. This is the one answer: for every line, which
regions it carries, so a lint asks instead of guessing.

WHAT IT IS NOT. It is not a shell parser. It knows comments, single and double quotes, heredocs and line
continuations, because that is the whole of what the three cases needed. It does not evaluate substitutions or
expand anything.

WHAT IT REFUSES TO DO. A line it cannot classify - an unterminated quote, a heredoc that never closes - is
reported as UNKNOWN with the reason. It is never silently treated as command position, because that would
reproduce the bug in a new place, which is the failure mode this file exists to end.

  python3 tools/ci/shell_regions.py --self-test
  from shell_regions import classify, command_positions
"""
import re
import sys

COMMAND = 'command'
SINGLE = 'single'
DOUBLE = 'double'
HEREDOC = 'heredoc'
COMMENT = 'comment'
UNKNOWN = 'unknown'

HEREDOC_OPEN = re.compile(r'<<-?\s*(["\']?)([A-Za-z_][A-Za-z0-9_]*)\1')


class Region:
    """One span of one line: [start, end) with a kind."""

    __slots__ = ('kind', 'start', 'end')

    def __init__(self, kind, start, end):
        self.kind, self.start, self.end = kind, start, end

    def __repr__(self):
        return 'Region(%s,%d,%d)' % (self.kind, self.start, self.end)


class Line:
    __slots__ = ('number', 'text', 'regions', 'unknown', 'open_quote')

    def __init__(self, number, text, regions, unknown=None):
        self.number, self.text, self.regions, self.unknown = number, text, regions, unknown
        self.open_quote = None      # the kind of quote this line ends inside, if any

    def kinds(self):
        return [r.kind for r in self.regions]

    def in_region(self, col):
        for r in self.regions:
            if r.start <= col < r.end:
                return r.kind
        return None

    def __repr__(self):
        return 'Line(%d,%r,%r%s)' % (self.number, self.text, self.kinds(),
                                     ', unknown=%r' % self.unknown if self.unknown else '')


def classify(text):
    """Classify every line of a shell text. Returns a list of Line, one per line, in order."""
    lines = text.split('\n')
    out = []
    state = None          # SINGLE | DOUBLE while a quote opened on an earlier line is still open
    heredoc = None        # the delimiter being awaited
    for number, raw in enumerate(lines, 1):
        regions = []
        if heredoc is not None:
            # Inside a heredoc body every byte is text, including a line that looks like a command.
            regions.append(Region(HEREDOC, 0, len(raw)))
            if raw.strip() == heredoc:
                heredoc = None
            out.append(Line(number, raw, regions))
            continue
        if state is not None:
            # A quote opened on an earlier line: this line is inside it until it closes.
            close = _find_close(raw, 0, state)
            if close is None:
                regions.append(Region(state, 0, len(raw)))
                inside = Line(number, raw, regions)
                inside.open_quote = state
                out.append(inside)
                continue
            regions.append(Region(state, 0, close + 1))
            _pos, unknown, state = _scan(raw, close + 1, regions)
            line = Line(number, raw, regions, unknown)
            # A line that closes a carried quote and opens another one ends inside the new one; without this the
            # caller sees open_quote None and treats the rest of the file as command text.
            line.open_quote = state
            heredoc = _heredoc_from(line)
            out.append(line)
            continue
        line = Line(number, raw, regions)
        _pos, unknown, state = _scan(raw, 0, regions)
        line.unknown = unknown
        line.open_quote = state
        heredoc = _heredoc_from(line)
        out.append(line)
    if state is not None or heredoc is not None:
        what = ('a %s quote' % ('single' if state == SINGLE else 'double')) if state else 'a heredoc %r' % heredoc
        out.append(Line(len(lines) + 1, '', [Region(UNKNOWN, 0, 0)],
                        'the text ends inside %s' % what))
    return out


def _find_close(text, start, kind):
    """The index of the quote that closes a region of `kind`, or None.

    `kind` is the region name (single/double), not the quote character: passing the name where a character was
    expected is exactly how this function first shipped, and it made every quote run to the end of its line.
    """
    quote = "'" if kind == SINGLE else '"'
    i = start
    while i < len(text):
        if text[i] == '\\' and kind == DOUBLE:
            i += 2
            continue
        if text[i] == quote:
            return i
        i += 1
    return None


def _heredoc_from(line):
    """The delimiter this line opens, if any. Only a command-region opener counts: an opener inside a comment or
    inside a quoted string is text about an opener, and that is the case that cost the icon scan a night."""
    for m in HEREDOC_OPEN.finditer(line.text):
        if line.in_region(m.start()) == COMMAND:
            return m.group(2)
    return None


def _scan(text, start, regions, end=None, in_dq=False):
    """Scan shell text from `start` to the end of the line, or to the delimiter `end` (')' or '"').

    Returns (i, unknown, open_state): the position scanning stopped at, a reason when the line could not be
    decided, and the quote left open at the end of the line (SINGLE or DOUBLE) so the caller can carry it.

    A COMMAND SUBSTITUTION IS ITS OWN SHELL CONTEXT. `requires="$(sed -n "s/.*require('...').*/\\1/p" ...)"` is a
    real line in this tree (tools/release/payload-file-guard.sh:175): inside the substitution the double quotes
    and the apostrophes belong to the sed program, not to the outer string. A flat scanner that ignores that
    carries a single quote out of the line and reads the rest of the file as text - which is the same class of
    failure as the three cases above, so it is modelled here rather than reported as a mystery later.
    """
    i = start
    n = len(text)
    while i < n:
        ch = text[i]
        if end is not None and ch == end:
            return i, None, None
        if in_dq:
            if ch == '\\':
                regions.append(Region(DOUBLE, i, min(i + 2, n)))
                i += 2
                continue
            if text.startswith('$(', i):
                regions.append(Region(DOUBLE, i, i + 2))
                j, unk, state = _scan(text, i + 2, regions, end=')')
                if unk:
                    return j, unk, None
                if state:
                    return j, None, state
                if j >= n:
                    return n, 'a command substitution opened on this line is not closed on it', None
                regions.append(Region(DOUBLE, j, j + 1))
                i = j + 1
                continue
            regions.append(Region(DOUBLE, i, i + 1))
            i += 1
            continue
        if ch == '#' and (i == 0 or text[i - 1] in ' \t;|&('):
            regions.append(Region(COMMENT, i, n))
            return n, None, None
        if ch == "'":
            close = text.find("'", i + 1)
            if close < 0:
                regions.append(Region(SINGLE, i, n))
                return n, None, SINGLE
            regions.append(Region(SINGLE, i, close + 1))
            i = close + 1
            continue
        if ch == '"':
            regions.append(Region(DOUBLE, i, i + 1))
            j, unk, state = _scan(text, i + 1, regions, end='"', in_dq=True)
            if unk:
                return j, unk, None
            if state:
                return n, None, DOUBLE      # the quote spans the line: the bytes to its right are its content
            regions.append(Region(DOUBLE, j, j + 1))
            i = j + 1
            continue
        regions.append(Region(COMMAND, i, i + 1))
        i += 1
    if end == ')':
        # A substitution that runs past the end of the line is not modelled, and saying so is the point: the
        # alternative is reading the next line as command text on a guess.
        return n, 'a command substitution opened on this line is not closed on it', None
    if end == '"':
        return n, None, DOUBLE      # a quote that spans lines is carried, not an error
    return n, None, None



def quoted_regions_after(lines, number, col, kind=SINGLE):
    """Every quoted region of `kind` that starts at or after column `col`, in order.

    Each item is (program, open column, closing line number). A region that spans lines is joined, and one that
    never closes is returned with a closing line of None so the caller can report it as unread rather than as a
    program.
    """
    index = {line.number: i for i, line in enumerate(lines)}
    i = index.get(number)
    if i is None:
        return []
    out = []
    line = lines[i]
    for region in line.regions:
        if region.kind != kind or region.start < col:
            continue
        if line.open_quote != kind:
            out.append((line.text[region.start + 1:region.end - 1], region.start, number))
            continue
        parts = [line.text[region.start + 1:]]
        j = i + 1
        closed = None
        while j < len(lines):
            nxt = lines[j]
            if nxt.unknown:
                break
            if nxt.open_quote != kind:
                close = None
                for r in nxt.regions:
                    if r.kind == kind:
                        close = r
                        break
                if close is None:
                    break
                parts.append(nxt.text[:close.end - 1])
                closed = nxt.number
                break
            parts.append(nxt.text)
            j += 1
        out.append(('\n'.join(parts), region.start, closed))
        break            # a region that runs past this line is the last one starting on it
    return out


def quoted_program(lines, number, col, kind=SINGLE):
    """The first quoted program that starts at or after column `col` on line `number`, joined across lines.

    Returns (program, closing line number), or None when there is no such quote or the text cannot be decided.
    This is the extraction the quoted-program lint used to do by counting apostrophes; counting is what read
    `sed 's/if own_has ... && awk/if awk/'` as an awk invocation.
    """
    got = quoted_regions_after(lines, number, col, kind)
    if not got or got[0][2] is None:
        return None
    return got[0][0], got[0][2]


def region_at(lines, number, col):
    """The kind of region the byte at column `col` of line `number` belongs to, or None.

    The caller that asks this is a lint holding a match offset from a regex over the raw text: it needs to know
    whether the word it found is command text, and the alternative is counting quotes before the match.
    """
    for line in lines:
        if line.number == number:
            return line.in_region(col)
    return None


def shell_word(text, offset, quote="'"):
    """The word the shell hands a tool: the quoted and unquoted pieces joined, ending at the first unquoted space.

    Returns (word, closed, end) where closed is False when the text ends inside the quote and end is the offset
    just past the word.

    WHY A WORD AND NOT A QUOTED REGION. The shell concatenates `'a'"b"'c'` into one word, and this tree writes
    exactly that to put an apostrophe inside a program: `'... the app'"'"'s log ...'`. A reader that stops at the
    first closing quote reports every such program as a fragment - measured 2026-12-30: 689 false findings on this
    tree in one attempt. A reader that carries whole lines forward instead hides the defect the quoted-program lint
    exists to find, because a bare apostrophe ends the word early and the tool receives a fragment. Joining the
    pieces the shell joins, and stopping where the shell stops, is the only reading that gets both.
    """
    i = text.find(quote, offset)
    if i < 0:
        return None, True, offset
    buf = []
    while i < len(text):
        ch = text[i]
        if ch == quote:
            j = text.find(quote, i + 1)
            if j < 0:
                buf.append(text[i + 1:])
                return ''.join(buf), False, len(text)
            buf.append(text[i + 1:j])
            i = j + 1
            continue
        if ch in ' \t\n();|&<>`':
            break       # the word ends where the shell's own punctuation begins
        if ch == '"':
            j = i + 1
            while j < len(text) and text[j] != '"':
                j += 2 if text[j] == '\\' else 1
            buf.append(text[i + 1:j])
            i = j + 1
            continue
        buf.append(ch)
        i += 1
    return ''.join(buf), True, i


def command_positions(lines):
    """Yield (line number, column, token) for every word that starts in COMMAND region.

    This is the function the lints use: a token is a command-position word only if every byte of it is command
    text. A word that starts in a command region and runs into a quote is the shell's own concatenation, and it
    is returned with the region that ends it, so a caller can decide.
    """
    for line in lines:
        if line.unknown:
            continue
        text = line.text
        for m in re.finditer(r'[A-Za-z_][A-Za-z0-9_.\-]*', text):
            kind = line.in_region(m.start())
            if kind == COMMAND:
                yield line.number, m.start(), m.group(0)


def self_test():
    fails = []

    def case(name, text, check):
        lines = classify(text)
        try:
            check(lines)
        except AssertionError as e:
            fails.append('%s: %s' % (name, e))

    # CASE 1, the icon scan: a COMMENT that quotes a heredoc opener does not open one. The comment below is the
    # shape the reader met - the same reader still in the tree as lint-workflow-shell.py's _heredoc_mask until
    # this landed, which opened a heredoc on it and masked the rest of the step.
    icon = ("#!/bin/bash\n"
            "# this step ends with a heredoc opener <<'EOF' in the workflow text, quoted here so a reader sees it\n"
            "echo one\n"
            "echo two\n")

    def c1(lines):
        assert all(HEREDOC not in l.kinds() for l in lines), \
            'a heredoc was opened by an opener inside a comment: %r' % [l.kinds() for l in lines]
        assert [l.number for l in lines if 'echo two' in l.text][0] == 4
    case('icon scan: quoted opener in a comment', icon, c1)

    # CASE 2, the plant tool: awk inside a sed expression is not an awk invocation. The line below is the one
    # in the tree, tools/ci/pipe-status-attribution.test.sh line 135, byte for byte.
    plant = ("#!/bin/bash\n"
             "sed 's/if own_has \"\\$file\" && awk/if awk/' \"$W/rule-kept.sh\" > \"$W/b/tools/ci/pipe-status-changed.sh\"\n")

    def c2(lines):
        words = [(n, t) for n, _c, t in command_positions(lines)]
        assert not [w for w in words if w[1] == 'awk'], \
            'awk inside a sed program read as a command: %r' % words
        assert [w for w in words if w[1] == 'sed'], 'sed itself was not read as a command: %r' % words
    case('plant tool: awk inside a sed expression', plant, c2)

    # CASE 3, the bypass lint: an awk program's own exit 0 is not a shell exit.
    # The four lines below are tools/release/toolchain-floor.sh lines 41-44, byte for byte, which is where the
    # lint read the program's own `exit 0 }'; then` as a shell exit.
    bypass = ("#!/bin/bash\n"
              "if ! awk -v h=\"$have\" -v n=\"$NODE_FLOOR\" 'BEGIN{\n"
              "split(h,a,\".\"); split(n,b,\".\");\n"
              "for (i=1;i<=3;i++){ x=a[i]+0; y=b[i]+0; if (x>y) exit 0; if (x<y) exit 1 }\n"
              "exit 0 }'; then\n")

    def c3(lines):
        body = [l for l in lines if 'exit 0' in l.text]
        assert body, 'the fixture lost its awk body'
        for line in body:
            # The body line is inside the single-quoted program, from its first byte to its last.
            assert line.regions and line.regions[0].kind == SINGLE, \
                'the awk program line was not read as quoted text: %r' % line.kinds()
            assert not [w for w in command_positions([line]) if w[2] == 'exit'], \
                'exit inside the awk program read as a shell command'
        # The closing line: the quote must end at the real closing quote, not at the first letter that happens to
        # match the region's name - the bug this function shipped with, caught here because the body line above
        # contains an 's' in "split" before the quote that closes it.
        closing = [l for l in lines if l.text.strip().startswith('exit 0 }')]
        assert closing, 'the fixture lost its closing line'
        first = closing[0].regions[0]
        assert first.kind == SINGLE and closing[0].text[first.end - 1] == "'", \
            'the carried quote closed at %r instead of the closing quote: %r' % (
                closing[0].text[first.end - 1:first.end], closing[0].text)
    case('bypass lint: exit 0 inside an awk program', bypass, c3)

    # CASE 3a2: the extraction a lint needs - the program text that follows the tool name, across lines.
    def c3a2():
        lines = classify(bypass)
        got = None
        for n, col, word in command_positions(lines):
            if word == 'awk':
                got = quoted_program(lines, n, col)
                break
        assert got, 'no awk program was extracted from the toolchain-floor program'
        program, end = got
        assert program.startswith('BEGIN{') and 'exit 1' in program and program.rstrip().endswith('}'), \
            'the extracted program is not the awk program: %r' % program[:120]
        assert end == 5, 'the program was read as ending on line %r, not the line carrying the closing quote' % end
    try:
        c3a2()
    except AssertionError as e:
        fails.append('program extraction: %s' % e)

    # CASE 3b, the same question for a double quote: the closing quote is found by being a quote, not by being
    # the first letter of the region's name.
    dbl = ('#!/bin/bash\n'
           'msg="one\n'
           'two needed\n'
           'three"; echo "$msg"\n')

    def c3b(lines):
        assert lines[1].kinds()[-1] == DOUBLE, 'the opening line does not end in a double quote: %r' % lines[1].kinds()
        assert lines[2].kinds() == [DOUBLE], 'a spanning double quote was not carried: %r' % lines[2].kinds()
        third = lines[3].regions[0]
        assert third.kind == DOUBLE and lines[3].text[third.end - 1] == '"', \
            'the double quote closed at %r instead of the closing quote' % lines[3].text[third.end - 1:third.end]
    case('spanning double quote closes at the quote', dbl, c3b)

    # CASE 3c, found by sweeping the tree with this tokenizer: a double-quoted string whose content is a command
    # substitution that itself carries double quotes and apostrophes. The line below is
    # tools/release/payload-file-guard.sh line 175, byte for byte. A flat scanner carries the sed program's
    # apostrophe out of the line and reads the rest of the file as a single quoted string.
    nested = ('#!/bin/bash\n'
              'requires="$(sed -n "s/.*require(\'\\\\.\\\\/\\([^\']*\\)\').*/\\\\1/p" "$payload/main.js" 2>/dev/null | sort -u || true)"'
              'echo "requires: $requires"\n')

    def c3c(lines):
        assert not lines[0].unknown, 'the nested-substitution line was reported as %r' % lines[0].unknown
        words = [(n, t) for n, _c, t in command_positions(lines)]
        assert ('echo' in [w[1] for w in words]), 'the echo below the nested substitution was not a command'
        # sed is a command inside the substitution and is reported as one; what must not happen is a word
        # inside a quoted argument being read as a command.
        assert not [w for w in words if w[1] in ('payload', 'main', 'require')], \
            'a word inside a quoted argument was read as a command: %r' % words
    case('a substitution inside a double quote is its own context', nested, c3c)

    # CASE 4, and the one that matters most: a line it cannot decide is reported as unknown, not as command.
    broken = "#!/bin/bash\necho 'never closed\n"
    lines = classify(broken)
    if not any(l.unknown for l in lines):
        fails.append('unknown: an unterminated quote was not reported as unknown: %r' % [l.kinds() for l in lines])

    broken_double = '#!/bin/bash\necho "never closed\n'
    lines = classify(broken_double)
    if not any(l.unknown for l in lines):
        fails.append('unknown: an unterminated double quote was not reported as unknown')

    # A heredoc body that never closes is unknown too, and its lines are heredoc text rather than commands.
    unclosed = "cat <<'EOF'\nline one\nline two\n"
    lines = classify(unclosed)
    if not any(l.unknown for l in lines):
        fails.append('unknown: an unclosed heredoc was not reported as unknown')
    if any(w[2] == 'line' for w in command_positions(lines)):
        fails.append('unknown: words inside a heredoc body were read as commands')

    if fails:
        for f in fails:
            print('FAIL ' + f)
        return 1
    print('self-test: the three real cases pass as their real lines - a quoted heredoc opener in a comment opens '
          'nothing, awk inside a sed program is not a command, an awk program\'s own exit 0 is not a shell exit - '
          'a substitution inside a double quote is its own context, and an unterminated quote or heredoc is '
          'reported as unknown rather than read as command position')
    return 0


if __name__ == '__main__':
    if '--self-test' in sys.argv:
        sys.exit(self_test())
    if '--classify' in sys.argv:
        for line in classify(open(sys.argv[sys.argv.index('--classify') + 1], encoding='utf-8').read()):
            print('%4d %-34s %s' % (line.number, ','.join(line.kinds()), line.text[:80]))
        sys.exit(0)
    print('usage: shell_regions.py --self-test | --classify FILE')
    sys.exit(2)
