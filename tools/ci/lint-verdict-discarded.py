#!/usr/bin/env python3
"""A caller that runs the log reader and then throws the verdict away.

tools/ci/log-verdict.mjs answers four questions about a gate's output: it passed, it failed, it could not
measure, or the log says nothing. It answers on STDOUT and repeats the answer in its exit code. A caller may
use either, and the two shapes that are correct look different from the outside:

  captured, then judged    LV=$(node tools/ci/log-verdict.mjs --log f --exit 3 --json 2>/dev/null || true)
                           case "$LV" in ... esac
                           The `|| true` is a fallback for the CAPTURE, not a discarded verdict: the answer
                           is $LV, and the case judges it. This shape is correct.

  exit handed on           node tools/ci/log-verdict.mjs --log f --exit "$rc" --oneline || vrc=$?
                           The exit IS the answer, and it is captured and acted on. This shape is correct.

The shape with no verdict in it is the one this lint refuses: the reader's stdout is thrown away (to
/dev/null, or nowhere - not captured, not redirected to a file that something later reads) AND its exit is
flattened with `|| true`. Then nothing read the log at all and the step goes green or red on whatever it
would have done anyway.

MEASURED 2026-12-28, and this is why the lint is written to the shape rather than to the string: 47
log-verdict invocations existed in .github/workflows, 20 of them captured with $(...), and 16 files matched
a literal `log-verdict.*|| true` - every one of those 16 is the CORRECT capture-then-judge shape. A lint
written to the string would have redded sixteen good callers and taught the next person to delete a good
pattern. Under this rule the count was 0, so this is a guard against the next one and not a cleanup of the
last sixteen.

USAGE
  python3 tools/ci/lint-verdict-discarded.py [--dir .github/workflows] [--json]
  python3 tools/ci/lint-verdict-discarded.py --self-test

EXIT: 0 clean, 1 finding(s), 3 COULD-NOT-RUN (the directory to scan could not be read - an inability to look
is never a pass).

KNOWN LIMIT, stated rather than hidden: this reads one line at a time. A call whose `|| true` sits on the
next line, or whose capture spans lines, is not matched. It is a lint over a fleet whose calls are
one-liners by convention; if that changes, this note is the first thing to fix.
"""
import json
import os
import re
import sys

READER = 'log-verdict.mjs'

# The reader is being invoked on this line, in a way that runs it (not a comment, not a mention).
INVOKE = re.compile(r'(^|[^\w./-])(?:node|bun)\s+["\']?[^\s"\']*' + re.escape(READER))
CAPTURED = re.compile(r'\$\(|`')
FLATTENED = re.compile(r'\|\|\s*true\b')
STDOUT_GONE = re.compile(r'(?<![0-9])>\s*/dev/null|1>\s*/dev/null|&>\s*/dev/null')
STDOUT_TO_FILE = re.compile(r'(?<![0-9&])>\s*[^/&\s]')


def strip_comment(line):
    """Drop a trailing shell comment, keeping # inside quotes roughly intact."""
    out, quote = [], None
    for ch in line:
        if quote:
            out.append(ch)
            if ch == quote:
                quote = None
            continue
        if ch in '"\'':
            quote = ch
            out.append(ch)
            continue
        if ch == '#':
            break
        out.append(ch)
    return ''.join(out)


def findings_in(text, where):
    """The rule, over one file's text. Returns a list of (line_no, sentence)."""
    found = []
    for i, raw in enumerate(text.splitlines(), 1):
        line = strip_comment(raw)
        if not INVOKE.search(line):
            continue
        if not FLATTENED.search(line):
            continue  # the exit is carried somewhere - not this rule's business
        if CAPTURED.search(line):
            continue  # the answer is the stdout, and it is held in a variable
        if STDOUT_TO_FILE.search(line):
            continue  # the answer goes to a file for a later reader
        if not STDOUT_GONE.search(line):
            # Neither captured nor redirected: stdout goes to the job log, where nothing judges it.
            pass
        found.append((i, 'the log reader runs here, its stdout is discarded and its exit is flattened with '
                         '`|| true`, so nothing judged the log at all'))
    return found


FIXTURES = {
    'flattened-and-discarded': ('''\
      - name: a step that reads nothing and says nothing
        run: |
          node tools/ci/log-verdict.mjs --log /tmp/gate.txt --exit "$rc" > /dev/null 2>&1 || true
          echo "green"
''', 1),
    'flattened-and-uncaptured': ('''\
      - name: the same fault without the redirect
        run: |
          node tools/ci/log-verdict.mjs --log /tmp/gate.txt --exit 3 || true
          echo "green"
''', 1),
    'capture-then-judge': ('''\
      - name: the correct shape, which must not be flagged
        run: |
          LV=$(node tools/ci/log-verdict.mjs --log /tmp/gate.txt --exit 3 --json 2>/dev/null || true)
          case "$LV" in
            "") echo "COULD NOT MEASURE: the reader could not answer" ;;
            *) echo "$LV" ;;
          esac
''', 0),
    'exit-carried': ('''\
      - name: the other correct shape
        run: |
          rc=0; node tools/ci/log-verdict.mjs --log /tmp/gate.txt --exit 3 --oneline || vrc=$?
          echo "$vrc"
''', 0),
    'mentioned-in-a-comment': ('''\
      - name: prose is not a call
        run: |
          # node tools/ci/log-verdict.mjs --log x || true is what this replaced
          echo "nothing to see"
''', 0),
}


def self_test():
    bad = 0
    for name, (text, want) in FIXTURES.items():
        got = len(findings_in(text, name))
        ok = got == want
        print(f"{'ok  ' if ok else 'FAIL'} {name}: {got} finding(s), expected {want}")
        if not ok:
            bad += 1
    if bad:
        print(f'self-test: FAILED on {bad} case(s)')
        return 1
    print('self-test: all cases behaved - the shape with no verdict reds, and both correct shapes pass')
    return 0


def main(argv):
    if '--self-test' in argv:
        return self_test()
    directory = '.github/workflows'
    if '--dir' in argv:
        directory = argv[argv.index('--dir') + 1]
    as_json = '--json' in argv
    if not os.path.isdir(directory):
        print(f'COULD-NOT-RUN: {directory} is not a directory this can read, so no file was scanned and '
              f'nothing is claimed about any caller')
        return 3
    total, rows = 0, []
    for root, _dirs, files in os.walk(directory):
        for f in sorted(files):
            if not (f.endswith('.yml') or f.endswith('.yaml')):
                continue
            path = os.path.join(root, f)
            try:
                text = open(path, encoding='utf-8', errors='replace').read()
            except OSError as e:
                print(f'COULD-NOT-RUN: {path} could not be read ({e})')
                return 3
            for line_no, why in findings_in(text, path):
                rows.append({'file': path, 'line': line_no, 'why': why})
    total = len(rows)
    if as_json:
        print(json.dumps({'findings': rows, 'count': total}, indent=2))
    else:
        for r in rows:
            print(f"FAIL {r['file']}:{r['line']} - {r['why']}")
        print(f"{total} caller(s) run the log reader and throw the verdict away")
    return 1 if total else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
