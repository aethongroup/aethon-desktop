#!/usr/bin/env python3
"""A command whose failure is checked but whose reason is thrown away.

    lint-lost-reason.py [--self-test]
    lint-lost-reason.py [--write]

`adb shell dumpsys activity activities 2>/dev/null` fails, the status is honest, and the log says the
row could not read the screen - and nothing says the adb server was not running. That is not a swallow:
the failure is not hidden, the reason is. It turns a five-minute diagnosis into an hour because the
output looks tidy, which is why it survives review.

The class is large, so this does not judge each line: it freezes the count per file and refuses to let
it grow. A file that already has 54 of them may keep 54 and may go down; a new one is a decision
somebody has to make on purpose, with the reason kept or a written exemption.

Exempt when the reason is kept somewhere: `2>"$LOG"`, `2>&1` with the output captured, `2>err.txt`.
Exempt when the status is discarded as well (`|| true`), because that is a different shape and
lint-swallowed-failures owns it.

--self-test plants the shapes this check exists for and the shapes it must not flag, and proves the
comparison refuses growth and accepts a file that shrank. A frozen count nobody has watched fail is a
number, not a gate: it was written by running --write on the tree it judges.

Growth is printed as `path:line: the command`, which is both what a person needs and what
gate-vs-base.py can attribute; a finding it cannot attribute stays red.

A frozen count is debt this tree already carried. A line that landed after the freeze is a different
thing: it is carried under "carried" in the baseline with the lane that owns the file named in the
reason, and the reason is printed on every run. That is the middle between editing another lane's script
to make a row green and quietly absorbing a defect that landed an hour ago.

THIS IS THE ONE INSTRUMENT FOR THIS CLASS, and that was measured on 2026-12-22 before anybody wrote a
second one. A hand sweep of the same question - "which gate can exit non-zero without printing anything" -
read 1083 scripts, flagged 150 files, then 102, then 79 as comment lines, JSDoc, triple-quoted fixtures,
self-test blocks and printing-through-a-function were removed one class at a time. Every remaining hit it
was read by hand was a false positive except one (tools/device/launch-visual.sh, whose two silent exits are
already counted in this baseline). So the class is measured, and what was wrong that night was the age of
the baseline, not a hole in the instrument: 97 files had grown since the last --write. If you find yourself
about to write a checker for "a red that names nothing", run this one instead and look at its growth.
"""

import json
import os
import re
import subprocess
import sys

from annotate import error as annotate_error

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
BASELINE = os.path.join(ROOT, 'tools', 'ci', 'lost-reason-baseline.json')

DEVNULL = re.compile(r'2>\s*/dev/null')
DISCARDED = re.compile(r'\|\|\s*(true|:)\s*(;|$|\))')
# A reader is a command whose output is an answer. gh is matched with a subcommand on purpose: a bare
# word match flags $(tail -1 "$dir/gh.log" 2>/dev/null), where gh is a filename and the read is a
# log's last line. Three of the first nine hits from the bare form were exactly that.
READER = re.compile(r'\b(adb|python3|node|curl|wget)\b'
                    r'|\bgh\s+(?:api|release|run|workflow|pr|repo|auth|secret|label|issue)\b')
# stderr kept somewhere a person can read it: a file, a variable, or a merged stream that is captured
KEPT = re.compile(r'2>>?\s*(?!\s*/dev/null)\S|2>&1')


def shell_files():
    out = subprocess.run(['git', 'ls-files', '*.sh', '*.bash'], cwd=ROOT, capture_output=True, text=True)
    return [f for f in dict.fromkeys(out.stdout.split()) if f.endswith(('.sh', '.bash'))]


def judged(line):
    """True when this line reports a reader's failure and throws the reason away."""
    s = line.strip()
    if not s or s.startswith('#') or not DEVNULL.search(line):
        return False
    if DISCARDED.search(line) or KEPT.search(line) or not READER.search(line):
        return False
    return True


def counts():
    """{repository path: [(line number, the line)]} for every file that carries one."""
    per = {}
    for rel in shell_files():
        path = os.path.join(ROOT, rel)
        try:
            with open(path, encoding='utf-8', errors='replace') as fh:
                lines = fh.read().splitlines()
        except OSError:
            continue
        hits = [(i, line) for i, line in enumerate(lines, 1) if judged(line)]
        if hits:
            per[rel] = hits
    return per


def load_carried():
    """{repository path: why this one line is carried, and whose it is}."""
    try:
        with open(BASELINE, encoding='utf-8') as fh:
            return {str(k): str(v) for k, v in (json.load(fh).get('carried') or {}).items()}
    except (OSError, ValueError):
        return {}


def compare(now, frozen):
    """The files that gained one, and the files that dropped below their frozen count."""
    grew, stale = [], []
    for rel, n in sorted(now.items()):
        was = frozen.get(rel, 0)
        if n > was:
            grew.append((rel, was, n))
    for rel, was in sorted(frozen.items()):
        if now.get(rel, 0) < was:
            stale.append((rel, was, now.get(rel, 0)))
    return grew, stale


# The shapes this check exists for, and the ones it must leave alone. Both halves matter: a check that
# flags a kept reason is a check somebody switches off, and a check that flags nothing is a green light.
LINE_CASES = [
    ('a reader whose failure is reported and whose reason is thrown away',
     'out=$(adb shell dumpsys activity activities 2>/dev/null)', True),
    ('a reader in a bare command',
     'curl -sf "$URL" 2>/dev/null', True),
    ('a reader whose stderr goes to a file a person can open',
     'adb shell getprop ro.build.version 2>/tmp/adb.err', False),
    ('a reader whose stderr is merged into a captured stream',
     'out=$(node tools/x.mjs 2>&1)', False),
    ('a reader whose status is discarded as well',
     'adb shell settings put global x 1 2>/dev/null || true', False),
    ('a command that is not a reader',
     'echo hi 2>/dev/null', False),
    ('the same line inside a comment',
     '# adb shell dumpsys activity activities 2>/dev/null', False),
    ('a line with no stderr redirection at all',
     'adb shell dumpsys activity activities', False),
    ('gh reading an answer, which is a reader',
     'sha=$(gh api "repos/$REPO/commits/main" --jq .sha 2>/dev/null)', True),
    ('a log file named gh.log, which is not a reader',
     'echo "attempt: $(tail -1 "$dir/gh.log" 2>/dev/null)"', False),
]

COMPARE_CASES = [
    ('a file that gained one is refused', {'a.sh': 3}, {'a.sh': 2}, ['a.sh'], []),
    ('a file that held still passes', {'a.sh': 2}, {'a.sh': 2}, [], []),
    ('a file that shrank passes and is named', {'a.sh': 1}, {'a.sh': 2}, [], ['a.sh']),
    ('a new file with any count is refused', {'new.sh': 1}, {}, ['new.sh'], []),
]


def self_test():
    bad = 0
    for name, line, want in LINE_CASES:
        got = judged(line)
        if got != want:
            print('FAIL: %s: judged %r, wanted %r' % (name, got, want))
            bad += 1
    for name, now, frozen, want_grew, want_stale in COMPARE_CASES:
        grew, stale = compare(now, frozen)
        if [r for r, _, _ in grew] != want_grew or [r for r, _, _ in stale] != want_stale:
            print('FAIL: %s: grew %r stale %r, wanted %r and %r'
                  % (name, [r for r, _, _ in grew], [r for r, _, _ in stale], want_grew, want_stale))
            bad += 1
    # The planted case that proves the ANNOTATION arrives, not just the log line: a reader on a phone sees
    # the annotation and nothing else, so a gate whose refusal reaches only the log has not refused out loud.
    global BASELINE, counts
    import contextlib
    import io
    import tempfile
    real_counts, real_baseline = counts, BASELINE
    tmp = tempfile.mkdtemp()
    baseline = os.path.join(tmp, 'lost-reason-baseline.json')
    with open(baseline, 'w', encoding='utf-8') as fh:
        json.dump({'why': 'planted', 'files': {'planted.sh': 0}, 'carried': {}}, fh)
    counts = lambda *a, **k: {'planted.sh': [(1, 'x=$(cmd 2>/dev/null)')]}
    BASELINE = baseline
    buf = io.StringIO()
    try:
        with contextlib.redirect_stdout(buf):
            rc = main([])
    finally:
        counts, BASELINE = real_counts, real_baseline
    out = buf.getvalue()
    want = '::error title=lost-reason::1 file(s) gained a command whose failure is reported without its reason'
    if rc != 1 or want not in out:
        print('FAIL: the planted growth did not reach the annotation: rc=%r, annotation present=%r'
              % (rc, want in out))
        bad += 1
    total = len(LINE_CASES) + len(COMPARE_CASES) + 1
    if bad:
        print('FAIL: %d of %d self-test cases did not behave' % (bad, total))
        return 1
    red = sum(1 for _, _, want in LINE_CASES if want)
    print('PASS: %d self-test cases - %d lines (%d of them this check must flag, %d it must leave '
          'alone), %d comparisons, and a planted growth that reaches the annotation'
          % (total, len(LINE_CASES), red, len(LINE_CASES) - red, len(COMPARE_CASES)))
    return 0


def main(argv):
    if '--self-test' in argv:
        return self_test()
    hits = counts()
    now = {rel: len(v) for rel, v in hits.items()}
    if '--write' in argv:
        # Carried entries outlive a rewrite of the counts, and one whose file no longer carries a line is
        # dropped: a reason that outlives its defect is a licence for the next one to take its place.
        carried = load_carried()
        carried = {rel: why for rel, why in carried.items() if now.get(rel)}
        with open(BASELINE, 'w', encoding='utf-8') as fh:
            json.dump({'why': 'Reader commands whose stderr is discarded while their status is still '
                              'checked: the failure is reported, the reason is not. Frozen per file; '
                              'the number may only shrink. A line that landed after the freeze is named '
                              'under "carried" with the lane that owns the file, and its reason is '
                              'printed on every run.',
                       'files': now, 'carried': carried}, fh, indent=2, sort_keys=True)
            fh.write('\n')
        print('wrote %s: %d file(s), %d line(s)' % (BASELINE, len(now), sum(now.values())))
        return 0
    try:
        with open(BASELINE, encoding='utf-8') as fh:
            frozen = json.load(fh)['files']
    except Exception as e:
        print('FAIL: no usable baseline at %s (%s). Run with --write once, on a tree whose counts you '
              'have read.' % (BASELINE, e))
        return 1
    grew, stale = compare(now, frozen)
    print('lost-reason: %d file(s) carry %d line(s) where a reader\'s failure is reported without its '
          'reason' % (len(now), sum(now.values())))
    for rel, was, n in grew:
        print('  GREW %s: %d -> %d' % (rel, was, n))
        for lineno, line in hits[rel]:
            print('%s:%d: %s' % (rel, lineno, line.strip()))
    for rel, was, n in stale:
        print('  SHRANK %s: %d -> %d (lower the baseline with --write)' % (rel, was, n))
    for rel, why in sorted(load_carried().items()):
        if now.get(rel):
            print('  CARRIED %s: %s' % (rel, why))
        else:
            print('  CARRIED AND FIXED %s: the line is gone, so the entry comes out with the next '
                  '--write. %s' % (rel, why))
    if grew:
        sentence = ('%d file(s) gained a command whose failure is reported without its reason. Keep the '
                    'stderr in a file and print it on failure, or write why it does not matter.' % len(grew))
        print('FAIL: ' + sentence)
        # The log is not what a person reads on a phone. The annotation is, and it carries this sentence.
        annotate_error('lost-reason', sentence)
        return 1
    print('PASS: no file gained one; %d file(s) may still shrink.' % len(stale) if stale else
          'PASS: no file gained one.')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
