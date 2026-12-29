#!/usr/bin/env python3
"""Re-pin a defaults row's page, but only to a page that still carries the default the row pins.

WHY THIS EXISTS. A defaults row whose subject is not in this repository reads its default from the page the host
serves, and it pins that page's bytes so the checker can tell "the page this row is about" from any other page that
happens to answer at that URL. The page moves every time the product deploys. Nothing moved the pin, so on 2026-12-29
look-pins-defaults refused maktab-library with "serves 4600677 bytes hashing to 625dd726..., and the row pins
a9b84be7... - the page is not the page this row is about" and exited 3, and the reconcile job that exists to keep this
file true could not fix it: its writer walked only the `pins` rows. The only way out was a hand edit of the file the
job exists to keep out of people's hands.

WHAT IT WRITES, AND WHAT IT REFUSES. The digest is not refreshed because the page answered - it is refreshed because
the page still carries the default the row pins, read the same way the checker reads it: the row's pattern exactly
once, the capture equal to the row's token, and every must_contain string present. A page that fails any of those is
not this row's subject, and re-pinning it would turn a refusal into a pass about a page nobody is looking at. So that
is a COULD-NOT-RUN naming what the new page carried, and the row is left exactly as it was.

Usage: refresh-look-default.py <product> [--check]
       refresh-look-default.py --self-test
  --check  say what would change and exit 1 if anything would, writing nothing.
"""
import hashlib
import json
import os
import re
import sys
import tempfile
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
PINS = os.path.join(ROOT, 'tools', 'release', 'look-pins.json')
UA = {'User-Agent': 'aethon-look-default-refresh/1'}


def fetch(url, timeout=40):
    ask = url if url.startswith('file:') else url + ('&' if '?' in url else '?') + 'cb=%d' % int(time.time())
    request = urllib.request.Request(ask, headers=UA)
    with urllib.request.urlopen(request, timeout=timeout) as handle:
        return handle.read()


def read_default(row, text):
    """(verdict, detail). verdict is PASS, or COULD-NOT-RUN when the page is not this row's subject."""
    product = row.get('product', '?')
    gate = row.get('gate') or {}
    token = (row.get('value') or {}).get('token')
    pattern = gate.get('pattern')
    if not pattern:
        return 'COULD-NOT-RUN', '%s: the row carries no pattern, so nothing about the new page could be read' % product
    hits = [(i + 1, m.group(1)) for i, line in enumerate(text.split('\n')) for m in [re.compile(pattern).search(line)] if m]
    if len(hits) != 1:
        where = ', '.join('line %d' % n for n, _ in hits) or 'nowhere'
        return 'COULD-NOT-RUN', ('%s: the page carries the default pattern %d time(s) (%s), so no one of them would be '
                                 'pinned - a page with the constant in three places will disagree with itself'
                                 % (product, len(hits), where))
    line_no, found = hits[0]
    if found != token:
        return 'COULD-NOT-RUN', ('%s: the new page falls back to %r at line %d and the row pins %r, so this is not the '
                                 'default this row is about' % (product, found, line_no, token))
    for need in gate.get('must_contain') or []:
        wanted = need.get('text') if isinstance(need, dict) else need
        if wanted and wanted not in text:
            return 'COULD-NOT-RUN', ('%s: the new page no longer carries %r (%s), so it is not the page this row is '
                                     'about' % (product, wanted, (need.get('why') if isinstance(need, dict) else '') or 'the row requires it'))
    return 'PASS', 'the page still carries the default %r at line %d' % (found, line_no)


def run(product, pins_path=PINS, check=False):
    with open(pins_path, encoding='utf-8') as handle:
        doc = json.load(handle)
    row = next((r for r in (doc.get('defaults') or []) if r.get('product') == product), None)
    if row is None:
        print('COULD-NOT-RUN: %s has no defaults row for %s, so there was nothing to refresh' % (pins_path, product))
        return 3
    src = row.get('source_of_truth') or {}
    url = src.get('url')
    if not url:
        print('ok %s/default: its source is a file in this tree (%s), not a page, so no page digest to refresh'
              % (product, src.get('file') or 'unnamed'))
        return 0
    try:
        body = fetch(url)
    except Exception as exc:
        print('LEFT ALONE: %s/default - %s could not be read (%s), so the row is untouched. A pin that disappears is '
              'worse than a pin that is late.' % (product, url, exc))
        return 3
    got = hashlib.sha256(body).hexdigest()
    want = src.get('sha256')
    if want and got == want:
        print('ok %s/default: already pinned to the page %s serves (%s)' % (product, url, got[:12]))
        return 0
    verdict, detail = read_default(row, body.decode('utf-8', 'replace'))
    if verdict != 'PASS':
        print('LEFT ALONE: %s/default - %s' % (product, detail))
        return 3
    line = ('refresh %s/default: page sha256 %s -> %s (%d bytes), and %s. Re-pinned because the page still carries '
            'the default this row pins, read here and not chosen here.'
            % (product, str(want)[:12] if want else 'unpinned', got[:12], len(body), detail))
    print(line)
    if check:
        return 1
    src['sha256'] = got
    src['sha256_note'] = ('refreshed %s by the reconcile that owns this file, from %s: %s. The digest is the proof that '
                          'this is the page the row is about, so it moves with the page and only to a page that still '
                          'carries the default.' % (time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), url, detail))
    with open(pins_path, 'w', encoding='utf-8') as handle:
        handle.write(json.dumps(doc, indent=2, ensure_ascii=False) + '\n')
    print('wrote %s' % pins_path)
    return 0


def self_test():
    """Drive the real functions. A row whose page moved, a page that is not the row's subject, and a host that is not
    there - the three answers this must give, plus idempotence, which is what makes a reconcile safe to run every hour."""
    tmp = tempfile.mkdtemp(prefix='look-default-')
    page = os.path.join(tmp, 'page.html')
    pins_path = os.path.join(tmp, 'look-pins.json')
    good = "<html>\nvar LOOK_KEY = 'lib-look';\ntry { var v = localStorage.getItem(LOOK_KEY) || '6'; } catch (e) {}\n</html>\n"
    moved = good.replace('<html>', '<html><!-- a deploy added a line -->')
    wrong = good.replace("|| '6'", "|| '9'")
    twice = good.replace('</html>', "var w = localStorage.getItem(LOOK_KEY) || '6';\n</html>")
    row = {
        'kind': 'default', 'product': 'fixture-library',
        'value': {'token': '6'},
        'gate': {'pattern': r"localStorage\.getItem\(LOOK_KEY\) \|\| '([^']*)'",
                 'must_contain': [{'text': 'LOOK_KEY', 'why': 'the constant the default is read through'}]},
        'source_of_truth': {'url': 'file://' + page, 'file': 'the served page',
                            'sha256': hashlib.sha256(good.encode()).hexdigest()},
    }
    ok = True

    def case(name, expected_rc, expect_in, write=None, expect_sha=None, keep_pins=False):
        nonlocal ok
        if write is not None:
            open(page, 'w').write(write)
        if not keep_pins:
            with open(pins_path, 'w', encoding='utf-8') as handle:
                handle.write(json.dumps({'schema': 1, 'defaults': [row]}, indent=2))
        import io
        import contextlib
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            rc = run('fixture-library', pins_path=pins_path)
        out = buf.getvalue()
        got_sha = json.load(open(pins_path))['defaults'][0]['source_of_truth'].get('sha256')
        passed = rc == expected_rc and expect_in in out and (expect_sha is None or got_sha == expect_sha)
        ok = ok and passed
        print(('PASS: ' if passed else 'FAIL: ') + '%-46s -> exit %d' % (name, rc))
        if not passed:
            print('      wanted exit %d containing %r; got: %s' % (expected_rc, expect_in, out.strip()[:400]))
        return got_sha

    pinned = row['source_of_truth']['sha256']
    case('the page has not moved', 0, 'already pinned to the page', write=good, expect_sha=pinned)
    new = case('the page moved and still carries the default', 0, 'still carries the default', write=moved,
               expect_sha=hashlib.sha256(moved.encode()).hexdigest())
    # THE SECOND RUN MUST BE A NO-OP, so this one keeps the pins file the previous case wrote: a reconcile that
    # re-pins a page it already pinned would commit every hour for a file that has not changed.
    case('the row is not re-pinned twice', 0, 'already pinned to the page', write=moved, expect_sha=new, keep_pins=True)
    case('the page moved and carries another default', 3, 'falls back to', write=wrong, expect_sha=pinned)
    case('the page carries the constant twice', 3, 'carries the default pattern 2 time(s)', write=twice, expect_sha=pinned)
    row['source_of_truth']['url'] = 'file://' + os.path.join(tmp, 'nothing-here.html')
    case('the host cannot be read', 3, 'LEFT ALONE: fixture-library/default', write=good, expect_sha=pinned)
    print('look-default refresh self-test: %s' % ('6 of 6 cases behaved' if ok else 'a case did not behave'))
    return 0 if ok else 1


if __name__ == '__main__':
    if len(sys.argv) < 2:
        print('FAIL: usage: refresh-look-default.py <product> [--check] | --self-test')
        sys.exit(2)
    if sys.argv[1] == '--self-test':
        sys.exit(self_test())
    sys.exit(run(sys.argv[1], check='--check' in sys.argv[2:]))
