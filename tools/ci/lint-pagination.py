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
# THE MAXIMUM IS A FACT ABOUT THE API, NOT A UNIVERSAL. Measured 2026-12-24: six findings were Cloudflare
# reads graded against GitHub's 100, and per_page=50 on Cloudflare is the maximum, not a truncation -
# Cloudflare's own reference for List Zones says "per_page ... maximum: 50 - minimum: 5 - default: 20"
# (https://developers.cloudflare.com/api/resources/zones/methods/list/). The message names which maximum it
# used, so a wrong host guess is visible in the output instead of looking like a finding.
CF_CAP = 50        # Cloudflare's per_page maximum, quoted above.
CF_HINT_LINES = 8  # how far above a line the word "cloudflare" still names the API that line reads
MARKER = 'pagination-cap-ok:'
MARKER_REASON = 10  # characters after the marker before an excuse counts as written down

JS_LOOP = re.compile(r'for\s*\(\s*(?:let|var|const)?\s*(page|paged|p)\s*=\s*1\s*;\s*\1\s*<=\s*(\d+)\s*;')
SH_LOOP = re.compile(r'for\s+(page|paged|p)\s+in\s+\$\(\s*seq\s+1\s+(\d+)\s*\)')
PER_PAGE = re.compile(r'per_page=(\d+)')
# A per_page inside a STRING REWRITE is not a request. Measured 2026-12-24: private-repo-runner-watch.mjs:51
# is `.replace(/\/actions\/runs\?per_page=30$/, '.runs.json')`, which turns a link into a filename and reads
# nothing, and the lint called it a truncated listing. Shape cannot tell a fetch from a rewrite, so a line
# that rewrites a string is left alone.
NON_FETCH = re.compile(r'\.replace\s*\(')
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


def cap_for(lines, i):
    """The per_page maximum of the API the line at index i reads, and the name to print with it.

    Two ways to name the host, because one was not enough: the URL often sits on the line, and when it does
    not - console-versions.yml calls a helper `api()` whose base is set fifty lines above - the helper and the
    file's own base URL are the only evidence there is. The window is deliberately narrow and the message
    always prints which maximum it used, so a wrong guess is visible as a wrong number rather than as a
    finding. The blind spot is written down: a file that reads both APIs and calls its helper `api(` is graded
    as Cloudflare, which can only ever excuse a 50 and never flag a 100.
    """
    window = '\n'.join(lines[max(0, i - CF_HINT_LINES):i + 1]).lower()
    if 'cloudflare' in window:
        return CF_CAP, 'Cloudflare'
    if re.search(r'\bapi\(', lines[i]) and 'api.cloudflare.com' in '\n'.join(lines).lower():
        return CF_CAP, 'Cloudflare'
    return CAP, 'GitHub'


def scan(path):
    out = []
    try:
        text = open(path, encoding='utf-8', errors='replace').read()
    except OSError:
        return out
    lines = text.split('\n')
    for i, line in enumerate(lines):
        cap, api = cap_for(lines, i)
        for rx, what in ((JS_LOOP, 'a loop over pages bounded at %s'), (SH_LOOP, 'a shell loop over pages bounded at %s')):
            m = rx.search(line)
            if m and int(m.group(2)) < cap and not escaped(lines, i):
                out.append((path, i + 1, what % m.group(2) + ', so a list longer than that is read as the whole list (%s allows %d per page)' % (api, cap), line.strip()))
        if BARE_VERDICT.search(line) and not escaped(lines, i):
            out.append((path, i + 1, 'prints a verdict with nothing measured in it, so the log cannot be audited', line.strip()))
        if NON_FETCH.search(line):
            continue
        for m in PER_PAGE.finditer(line):
            # per_page=1 is the "newest one, please" idiom and is a decision, not a truncation; anything
            # between that and the API's own maximum asks for part of a list and looks like the whole of it.
            if 1 < int(m.group(1)) < cap and not escaped(lines, i):
                out.append((path, i + 1, 'per_page=%s is below the %d maximum %s allows, so this reads part of a list' % (m.group(1), cap, api), line.strip()))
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
    # The maximum is the API's, not a universal: Cloudflare allows 50 per page, so 50 there is the maximum
    # and 50 on GitHub is a truncated read. Both are planted so neither direction can rot.
    cf_max = "const r = await fetch('https://api.cloudflare.com/client/v4/zones?per_page=50');\n"
    gh_part = "const r = await fetch('https://api.github.com/repos/o/r/releases?per_page=50');\n"
    # A per_page inside a string rewrite is not a request, and 2026-12-24 shipped a finding that said it was.
    rewrite = "const u = url.replace(/\\/actions\\/runs\\?per_page=30$/, '.runs.json');\n"
    tmp = tempfile.mkdtemp()
    paths = {}
    bare = 'echo "PASS"\n'
    measured = 'echo "PASS: $n routes answered"\n'
    for name, body in (('bad.mjs', bad), ('good.mjs', good), ('short.sh', short), ('bare.sh', bare), ('measured.sh', measured), ('baremarker.mjs', bare_marker), ('cfmax.mjs', cf_max), ('ghpart.mjs', gh_part), ('rewrite.mjs', rewrite)):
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
    if scan(paths['cfmax.mjs']):
        print('SELF-TEST FAIL: per_page=50 on Cloudflare was flagged, though 50 is that API\'s maximum')
        ok = False
    if not scan(paths['ghpart.mjs']):
        print('SELF-TEST FAIL: per_page=50 on GitHub was not flagged, though GitHub allows 100')
        ok = False
    if scan(paths['rewrite.mjs']):
        print('SELF-TEST FAIL: a per_page inside a string rewrite was read as a listing')
        ok = False
    if ok:
        print('SELF-TEST PASS: a planted fixed-page loop is flagged, an explained bound is not, a shell loop is flagged, a bare PASS is flagged while a measured one is not, a marker with no reason is still a finding, per_page=50 is the maximum on Cloudflare and a truncation on GitHub, and a string rewrite is not a read')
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
