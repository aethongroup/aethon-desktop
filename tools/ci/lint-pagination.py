#!/usr/bin/env python3
"""Fail when a paginated listing is read for a fixed number of pages.

The rule, in one line: page until a page comes back short, and make hitting a cap loud.

On 2026-12-09 this repo passed 400 releases and three scripts still read a fixed number of pages of
them: dl-worker-drift.mjs stopped at 3 (300 releases), version-parity at 5, derive-downloads at 10. The
drift check printed "all 300 releases either classify into a family the router knows or are not routes"
and was green while an unclassified release beyond the third page would have gone unread - the exact
class of release that check exists to find. The same shape appeared by hand: a 300-of-400 listing was
read as an absence claim, and an asset that did exist was reported as missing.

This check is deliberately narrow. It flags a small literal upper bound in a loop whose counter is
named page or paged, and a per_page below GitHub's own 100 maximum. Anything else is not its business.

An exception is a decision someone wrote down, not a number someone typed: a comment on the line above
the loop, or within three lines of it, that starts `pagination-cap-ok:` and gives a reason.

Two blind spots, written down so that silence from this lint means something:

- It reads shape, not intent. A fixed page count that arrives as a variable, an environment value or a
  number in a config file is not caught, and neither is a listing fetched once with no per_page at all.
- It does not judge whether a verdict line measured anything beyond whether it is bare. `echo "PASS: done"`
  is not flagged even though it measured nothing.

A tool that states its blind spots is a tool whose silence means something.

Usage:
  python3 tools/ci/lint-pagination.py             # check the repo
  python3 tools/ci/lint-pagination.py --self-test # prove the check still catches a planted case
"""
import glob
import os
import re
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
TARGETS = (['.github/workflows/*.yml', '.github/actions/**/*.yml']
           + ['tools/**/*.mjs', 'tools/**/*.js', 'tools/**/*.py', 'tools/**/*.sh'])
CAP = 100          # GitHub's per_page maximum; a loop bounded below it cannot read a long list
MARKER = 'pagination-cap-ok:'
MARKER_REASON = 10  # characters after the marker before an excuse counts as written down

JS_LOOP = re.compile(r'for\s*\(\s*(?:let|var|const)?\s*(page|paged|p)\s*=\s*1\s*;\s*\1\s*<=\s*(\d+)\s*;')
SH_LOOP = re.compile(r'for\s+(page|paged|p)\s+in\s+\$\(\s*seq\s+1\s+(\d+)\s*\)')
PER_PAGE = re.compile(r'per_page=(\d+)')
# A verdict printed with nothing measured: the same defect as a bounded read, one step further on. A
# check that says PASS without saying what it read cannot be audited, and when it is wrong nobody can
# tell from the log. Interpolation or a number means something was measured.
BARE_VERDICT = re.compile(r'^\s*(echo|print\(|console\.log\(|Write-Host|printf)\b.*["\']\s*(PASS|VERDICT PASS|OK)\s*["\']\s*\)?\s*$')


def escaped(lines, idx):
    for j in range(max(0, idx - 3), idx + 1):
        if MARKER in lines[j]:
            tail = lines[j].split(MARKER, 1)[1].strip()
            if len(tail) >= MARKER_REASON:
                return True
    return False


def scan(path):
    out = []
    try:
        text = open(path, encoding='utf-8', errors='replace').read()
    except OSError:
        return out
    lines = text.split('\n')
    for i, line in enumerate(lines):
        for rx, what in ((JS_LOOP, 'a loop over pages bounded at %s'), (SH_LOOP, 'a shell loop over pages bounded at %s')):
            m = rx.search(line)
            if m and int(m.group(2)) < CAP and not escaped(lines, i):
                out.append((path, i + 1, what % m.group(2) + ', so a list longer than that is read as the whole list', line.strip()))
        if BARE_VERDICT.search(line) and not escaped(lines, i):
            out.append((path, i + 1, 'prints a verdict with nothing measured in it, so the log cannot be audited', line.strip()))
        for m in PER_PAGE.finditer(line):
            # per_page=1 is the "newest one, please" idiom and is a decision, not a truncation; 2..99
            # asks for part of a list and looks like the whole of it.
            if 1 < int(m.group(1)) < CAP and not escaped(lines, i):
                out.append((path, i + 1, 'per_page=%s is below the %d maximum, so this reads part of a list' % (m.group(1), CAP), line.strip()))
    return out


def self_test():
    bad = '''for (let page = 1; page <= 3; page++) {
  const r = await fetch(url);
}
'''
    good = '''// pagination-cap-ok: the API documents at most two pages here, and the vendor caps it.
for (let page = 1; page <= 2; page++) {
  const r = await fetch(url);
}
'''
    short = 'for page in $(seq 1 5); do curl "x?per_page=50&page=$page"; done\n'
    # The marker with nothing after it. The exemption needs a reason, and until now nothing held that
    # direction: the only marked case in this self-test carried its reason, so a bare marker would have
    # silenced a bound silently and this check would have stayed green about it.
    bare_marker = '''// pagination-cap-ok:
for (let page = 1; page <= 2; page++) {
  const r = await fetch(url);
}
'''
    tmp = tempfile.mkdtemp()
    paths = {}
    bare = 'echo "PASS"\n'
    measured = 'echo "PASS: $n routes answered"\n'
    for name, body in (('bad.mjs', bad), ('good.mjs', good), ('short.sh', short), ('bare.sh', bare), ('measured.sh', measured), ('baremarker.mjs', bare_marker)):
        p = os.path.join(tmp, name)
        open(p, 'w').write(body)
        paths[name] = p
    hits_bad = scan(paths['bad.mjs'])
    hits_good = scan(paths['good.mjs'])
    hits_short = scan(paths['short.sh'])
    hits_bare_marker = scan(paths['baremarker.mjs'])
    ok = True
    if not hits_bad:
        print('SELF-TEST FAIL: a planted three-page loop was not flagged')
        ok = False
    if hits_good:
        print('SELF-TEST FAIL: a loop whose bound is explained was flagged anyway')
        ok = False
    if not hits_short:
        print('SELF-TEST FAIL: a planted shell loop over five pages was not flagged')
        ok = False
    if not scan(paths['bare.sh']):
        print('SELF-TEST FAIL: a planted bare PASS with nothing measured was not flagged')
        ok = False
    if scan(paths['measured.sh']):
        print('SELF-TEST FAIL: a PASS that names what it measured was flagged anyway')
        ok = False
    if not hits_bare_marker:
        print('SELF-TEST FAIL: a pagination-cap-ok: marker with no reason behind it was accepted')
        ok = False
    if ok:
        print('SELF-TEST PASS: a planted fixed-page loop is flagged, an explained bound is not, a shell loop is flagged, a bare PASS is flagged while a measured one is not, and a marker with no reason is still a finding')
    return 0 if ok else 1


def main(argv):
    if '--self-test' in argv:
        return self_test()
    files = []
    for pat in TARGETS:
        files.extend(glob.glob(os.path.join(ROOT, pat), recursive=True))
    files = sorted(f for f in set(files) if os.path.abspath(f) != os.path.abspath(__file__))
    hits = []
    for f in files:
        hits.extend(scan(f))
    for path, line, why, text in hits:
        print('%s:%d: %s' % (os.path.relpath(path, ROOT), line, why))
        print('    %s' % text)
    print('checked %d files, %d finding(s)' % (len(files), len(hits)))
    if hits:
        print('FAIL: page until a page comes back short and throw when a cap is hit with a full page;')
        print('      if a bound is genuinely right, say why on the line above with "%s <reason>"' % MARKER)
        return 1
    print('PASS: no listing is read for a fixed number of pages, and no verdict is printed without what it measured')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
