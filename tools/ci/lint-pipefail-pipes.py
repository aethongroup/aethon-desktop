#!/usr/bin/env python3
"""Fail on a pipe into `grep -q` or `head` inside a step that sets `pipefail`.

Why this exists. `set -o pipefail` makes a pipeline's status the first non-zero
status in it, and a reader that stops early - `grep -q` on the first match, `head`
after its last line - closes the pipe while the writer is still writing. The writer
takes SIGPIPE, exits 141, and pipefail hands that to the step. So the assertion
fails on success:

    2026-12-11T22:21:31Z live page carries the stamp
    2026-12-11T22:21:31Z printf: write error: Broken pipe
    2026-12-11T22:21:32Z FAIL: the live page does not carry the stamp just deployed

That was downloads-page.yml, and it turned a correct deploy red. The inverse is
worse: a check whose `||` branch is meant to fire on a miss can also fire on a hit,
so the same defect can hide a real one.

The fix is a herestring (`grep -q PAT <<< "$VAR"`) or a variable that holds the
output, so there is no pipe to break.

Existing sites are frozen in tools/ci/pipefail-pipes-baseline.json, one count per
file, and every run prints the total so it can only go down. A new one fails the
run. Fix a file, lower its number, and the baseline is the record of the debt.
"""
import json, re, sys, glob, os

BASE = os.path.join(os.path.dirname(__file__), 'pipefail-pipes-baseline.json')
PAT = re.compile(r'\|\s*(grep\s+-q|head\b)')

def scan(paths):
    """Yield (file, line_no, text) for every pipe into grep -q or head inside a step
    whose own text sets pipefail."""
    out = []
    for f in paths:
        lines = open(f, encoding='utf-8', errors='replace').read().split('\n')
        # A step is a run: block; pipefail is set inside it and applies to the rest of
        # that block. Track it by indentation: once set, every deeper line is in scope.
        armed = None
        for i, line in enumerate(lines, 1):
            if re.search(r'set\s+-[a-z]*o\s+pipefail', line) or 'set -euo pipefail' in line:
                armed = len(line) - len(line.lstrip())
                continue
            if armed is not None:
                stripped = line.strip()
                if stripped and (len(line) - len(line.lstrip())) < armed and not stripped.startswith('#'):
                    armed = None
                elif PAT.search(line):
                    # A pipeline whose status is explicitly discarded (`... | head -1 || true`) cannot
                    # fail the step on SIGPIPE, so it is not a defect of this class. A fallback that
                    # *says something* (`|| echo "no match"`) is not safe: it reports a miss on a hit.
                    # `|| true` may sit after further stages of the same pipeline (`... | head -1 |
                    # awk ... || true`), which guards the whole chain; what must not happen is a `;`
                    # ending the statement before it.
                    m0 = PAT.search(line)
                    tail = line[m0.start():].split(';')[0] if m0 else ''
                    if re.search(r'\|\|\s*true', tail):
                        continue
                    out.append((f, i, stripped))
                    continue
            if armed is None and PAT.search(line):
                # Outside pipefail the pipeline's status is the last command's, which is
                # the reader's, so the writer's SIGPIPE is already ignored.
                pass
    return out

def _fixture(text):
    """Write a throwaway workflow and return what the scanner finds in it."""
    import tempfile
    d = tempfile.mkdtemp()
    f = os.path.join(d, 'probe.yml')
    open(f, 'w').write(text)
    return scan([f])

def self_test():
    n = 0
    def ok(c, what):
        nonlocal n
        if not c:
            print('FAIL: ' + what)
            sys.exit(1)
        print('  ok ' + what)
        n += 1
    bad_grep = """jobs:
  a:
    steps:
      - name: x
        run: |
          set -euo pipefail
          printf '%s' "$B" | grep -q stamp || { echo FAIL; exit 1; }
"""
    found = _fixture(bad_grep)
    ok(len(found) == 1, 'a pipe into grep -q under pipefail is found')
    ok(len(found) == 1 and 'grep -q stamp' in found[0][2],
       'the finding carries the offending line as its evidence, not only a file and a line number')
    bad_head = """jobs:
  a:
    steps:
      - name: x
        run: |
          set -euo pipefail
          ls big | head -1
"""
    found_head = _fixture(bad_head)
    ok(len(found_head) == 1, 'a pipe into head under pipefail is found')
    ok(len(found_head) == 1 and 'ls big | head -1' in found_head[0][2],
       'the head finding carries its line too, so the same evidence rule holds for both shapes')
    control = """jobs:
  a:
    steps:
      - name: x
        run: |
          ls big | head -1
"""
    ok(len(_fixture(control)) == 0, 'the same pipe without pipefail is not flagged, because the reader decides the status')
    herestring = """jobs:
  a:
    steps:
      - name: x
        run: |
          set -euo pipefail
          grep -q stamp <<< "$B" || { echo FAIL; exit 1; }
"""
    ok(len(_fixture(herestring)) == 0, 'the herestring fix is not flagged')
    guarded = """jobs:
  a:
    steps:
      - name: x
        run: |
          set -euo pipefail
          X=$(ls big | head -1 || true)
"""
    ok(len(_fixture(guarded)) == 0, 'a pipe whose status is discarded with || true is not flagged')
    print(f'\nself-test: {n} checks passed')
    return 0

def main():
    args = sys.argv[1:]
    if '--self-test' in args:
        return self_test()
    files = sorted(glob.glob('.github/workflows/*.yml'))
    if not files:
        print('COULD-NOT-RUN: no .github/workflows/*.yml here - run this from the repository root')
        return 3
    hits = scan(files)
    per = {}
    for f, i, t in hits:
        per.setdefault(f, []).append((i, t))
    if '--baseline-write' in args:
        json.dump({k: len(v) for k, v in sorted(per.items())}, open(BASE, 'w'), indent=2)
        open(BASE, 'a').write('\n')
        print(f'baseline written: {sum(len(v) for v in per.values())} site(s) in {len(per)} file(s)')
        return 0
    base = {}
    if os.path.exists(BASE):
        base = json.load(open(BASE))
    new = []
    for f, items in sorted(per.items()):
        allowed = base.get(f, 0)
        for n, (i, t) in enumerate(items):
            if n >= allowed:
                new.append((f, i, t))
    total = sum(len(v) for v in per.values())
    frozen = sum(base.values())
    print(f'pipefail pipes: {total} site(s) in {len(per)} file(s), {frozen} frozen in the baseline, {len(new)} new')
    # EVERY FINDING CARRIES ITS OWN TEXT. A finding that is only a file and a line number goes wrong the
    # moment the tree moves: on 2026-12-19 a list of eight was handed over by line number, and by the time
    # it was read two of the lines held something else and two were not pipes into grep or head at all. A
    # reader had to go and check whether the check was right, which is the check not doing its job. The
    # text is the evidence, and it cannot go stale.
    for f, items in sorted(per.items()):
        allowed = base.get(f, 0)
        for n, (i, t) in enumerate(items):
            tag = 'FROZEN' if n < allowed else 'NEW'
            print(f'  {tag} {f}:{i}: {t}')
    if new:
        print('FAIL: a pipe into grep -q or head under pipefail fails on success. Use a herestring')
        print('      (grep -q PAT <<< "$VAR") or read the output into a variable first.')
        return 1
    return 0

if __name__ == '__main__':
    sys.exit(main())
