#!/usr/bin/env python3
"""The defaults rows in look-pins.json, checked against the code they pin.

A look row pins how something appears. A defaults row pins what something falls back to, and the fallback lives in code -
one line, the line that decides what a book or a file uses when nobody has chosen. This gate reads that line and nothing
else:

  * it does not search a built page for a string,
  * it does not read a comment,
  * it does not compare a user's stored choice - the picker exists so a pick outranks the default, and a gate that failed
    on his own choice would be fighting him.

THE RULE THAT MAKES IT A GATE RATHER THAN A GREP: if the constant cannot be found in exactly one place, that is the finding.
It prints COULD-NOT-CHECK naming every place it appears and pins none of them. A default that lives in three places will
disagree with itself, and a row that pins one of the three is a false pass dressed as a check.

Exit: 0 every row that can be read agrees; 1 a row disagreed (and the row is named with the file, the line and both values);
3 nothing could be read for at least one row - a could-not-check is never a pass.

Usage:
  python3 tools/ci/look-pins-defaults.py            check every defaults row
  python3 tools/ci/look-pins-defaults.py --self-test planted rows, one per outcome
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
import hashlib
import time
import urllib.request

ROOT = os.path.dirname(os.path.dirname(HERE))
PINS = os.path.join(ROOT, 'tools', 'release', 'look-pins.json')


def check_row(row, root):
    """Return (verdict, line). verdict is PASS, FAIL or COULD-NOT-CHECK."""
    product = row.get('product', '?')
    src = row.get('source_of_truth') or {}
    rel = src.get('file')
    token = ((row.get('value') or {}).get('token'))
    if not rel:
        return 'COULD-NOT-CHECK', '%s: the row names no source file, so the default was not read' % product
    url = src.get('url')
    if url:
        # A SUBJECT WHOSE SOURCE IS NOT IN THIS TREE, READ FROM THE PAGE THE HOST SERVES. The row says which bytes it
        # expects; a page that is not those bytes is not this row's subject, so it is COULD-NOT-CHECK naming both hashes
        # rather than a verdict about a page nobody is looking at. Measured 2026-12-27: maktab-library.pages.dev served
        # 4,589,022 bytes hashing to 831d6a13..., which is the library tree's own page, where the constant and its
        # fallback can be read - the same page the row had been waiting for since 26 December.
        try:
            sep = '&' if '?' in url else '?'
            ask = url if url.startswith('file:') else url + sep + 'cb=%d' % int(time.time())
            request = urllib.request.Request(ask, headers={'User-Agent': 'aethon-look-pins-defaults/1'})
            body = urllib.request.urlopen(request, timeout=40).read()
        except Exception as exc:
            return 'COULD-NOT-CHECK', '%s: %s could not be read (%s), so the default was not read' % (product, url, exc)
        want_sha = src.get('sha256')
        got_sha = hashlib.sha256(body).hexdigest()
        if want_sha and got_sha != want_sha:
            return 'COULD-NOT-CHECK', ('%s: %s serves %d bytes hashing to %s, and the row pins %s - the page is not the '
                                      'page this row is about, so its default was not read'
                                      % (product, url, len(body), got_sha, want_sha))
        text = body.decode('utf-8', 'replace')
        lines = text.split('\n')
        rel = rel or url
    else:
        path = os.path.join(root, rel)
        if not os.path.exists(path):
            # A row whose product is not in this repository is not a failure and not a pass: the row itself says why it
            # cannot be read here, and the honest output is that reason rather than a green nobody earned.
            why = (row.get('live_state') or {}).get('deploy_blocked_by') or src.get('tree') or 'the file is not in this tree'
            return 'COULD-NOT-CHECK', '%s: %s is not in this tree (%s)' % (product, rel, str(why)[:200])
        with open(path, encoding='utf-8', errors='replace') as handle:
            text = handle.read()
        lines = text.split('\n')

    pattern = (row.get('gate') or {}).get('pattern')
    if not pattern:
        return 'COULD-NOT-CHECK', '%s: the row carries no pattern, so nothing was read' % product
    rx = re.compile(pattern)
    hits = [(i + 1, m.group(1)) for i, line in enumerate(lines) for m in [rx.search(line)] if m]
    if len(hits) != 1:
        where = ', '.join('%s:%d' % (rel, n) for n, _ in hits) or 'nowhere'
        return 'COULD-NOT-CHECK', ('%s: the default is not in exactly one place - %s carries the pattern %d time(s) (%s) - so no'
                                  ' one of them was pinned' % (product, rel, len(hits), where))
    line_no, found = hits[0]
    if found != token:
        return 'FAIL', ('%s: %s:%d falls back to %r, and the row pins %r' % (product, rel, line_no, found, token))

    # The setting's own default, because a fallback nobody reaches is not the default he asked for.
    sd = src.get('setting_default') or {}
    if sd.get('file') and sd.get('line'):
        try:
            sline = open(os.path.join(root, sd['file']), encoding='utf-8', errors='replace').read().split('\n')[sd['line'] - 1]
        except (OSError, IndexError):
            return 'COULD-NOT-CHECK', '%s: %s:%s could not be read, so the setting default was not checked' % (product, sd['file'], sd['line'])
        if sd.get('expect', 'auto') not in sline:
            return 'FAIL', ('%s: %s:%s does not default the setting to %r: %s' % (product, sd['file'], sd['line'], sd.get('expect', 'auto'), sline.strip()[:120]))

    for need in (row.get('gate') or {}).get('must_contain') or []:
        wanted = need.get('text') if isinstance(need, dict) else need
        if wanted and wanted not in text:
            return 'FAIL', ('%s: %s no longer carries %r (%s)' % (product, rel, wanted, (need.get('why') if isinstance(need, dict) else '') or 'the row requires it'))

    if sd.get('file'):
        return 'PASS', '%s: %s:%d falls back to %r, the setting defaults to %r' % (product, rel, line_no, found, sd.get('expect', 'auto'))
    return 'PASS', '%s: %s:%d falls back to %r' % (product, rel, line_no, found)


def absent_verdict(row):
    """(verdict, line) for a row that declares its subject absent from this tree.

    Run 52077284569 (27 Dec) went red on maktab-library: its source is not in this tree, and this lane cannot dispatch a job
    in that repository at all - three dispatches (51420668255, 51769024629, 51985141373) each produced a job with zero steps
    and no log. A gate that waits for a capability nobody has is a red that teaches people to scroll past reds. But an
    absence must not read as a pass either: it carries its reason, its evidence and what would put it back, and the summary
    counts it apart from the rows that agreed. A row that says "absent" and nothing else is a FAIL, because one word must
    never be able to silence a subject.
    """
    a = row.get('absent')
    missing = [k for k in ('reason', 'evidence', 'put_back') if not (isinstance(a, dict) and str(a.get(k) or '').strip())]
    if missing:
        return 'FAIL', ('%s: the row is declared absent without %s, so nobody can tell a known gap from a silenced row'
                        % (row.get('product'), ', '.join(missing)))
    return 'ABSENT', ('%s: %s - CHECKED NOWHERE. Evidence: %s. It comes back when: %s'
                      % (row.get('product'), a['reason'], a['evidence'], a['put_back']))


def run(pins_path=PINS, root=ROOT):
    with open(pins_path, encoding='utf-8') as handle:
        doc = json.load(handle)
    rows = doc.get('defaults') or []
    if not rows:
        print('COULD-NOT-RUN: look-pins.json carries no defaults rows, so there is nothing to check')
        return 3
    bad = 0
    could = 0
    absent = 0
    for row in rows:
        if 'absent' in row:
            # A SUBJECT THIS TREE DOES NOT CARRY IS DECLARED ABSENT, NOT SILENTLY DROPPED AND NOT LEFT AS A RED THAT NOBODY
            # CAN ACT ON. Run 52077284569 (27 Dec) went red on maktab-library: its source is not in this tree, and this lane
            # cannot dispatch a job in that repository at all - three dispatches (51420668255, 51769024629, 51985141373) each
            # produced a job with zero steps and no log. A gate that waits for a capability nobody has is a red that teaches
            # people to scroll past reds. But an absence must not read as a pass either, so it is printed with its reason, its
            # evidence and what would put it back, and the summary counts it apart from the rows that agreed. A row cannot
            # declare itself absent without those three, because "absent" with no reason is a row somebody silenced.
            verdict, line = absent_verdict(row)
            print('%-15s %s' % (verdict + ':', line))
            if verdict == 'FAIL':
                bad += 1
            else:
                absent += 1
            continue
        verdict, line = check_row(row, root)
        print('%-15s %s' % (verdict + ':', line))
        if verdict == 'FAIL':
            bad += 1
        elif verdict == 'COULD-NOT-CHECK':
            could += 1
    print('defaults: %d row(s), %d agreed, %d disagreed, %d could not be checked, %d absent (absent means the subject is not'
          ' in this tree and its default is checked NOWHERE - it is a named gap, not a pass)'
          % (len(rows), len(rows) - bad - could - absent, bad, could, absent))
    if bad:
        return 1
    if could:
        return 3
    return 0


FIXTURE_SRC = '''function setting() {
    try { const v = JSON.parse(localStorage.getItem(LSKEY) || '"auto"'); return v == null ? "auto" : v; } catch (e) { return "auto"; }
}
function materialFor(b) {
    if (b && b.id != null) { const p = pickOf(b.id); if (p) return p; }
    const s = setting();
    if (s === "room") return "room";
    if (s === "auto") { const m = b && b.material; return m == null || m === "" ? "TOKEN" : String(m); }
    return String(s);
}
'''


def self_test():
    import tempfile
    row = {
        'product': 'fixture',
        'value': {'token': '6'},
        'source_of_truth': {'file': 'library.js', 'setting_default': {'file': 'library.js', 'line': 2, 'expect': 'auto'}},
        'gate': {'pattern': 'm === "" \\? "([^"]*)"', 'must_contain': [{'text': 'if (p) return p;', 'why': 'his own pick wins'}]},
    }
    cases = [
        ('the pinned token', FIXTURE_SRC.replace('TOKEN', '6'), 'PASS'),
        ('a different token', FIXTURE_SRC.replace('TOKEN', '7'), 'FAIL'),
        ('the constant removed', FIXTURE_SRC.replace('m == null || m === "" ? "TOKEN" : String(m)', 'String(m || TOKEN)'), 'COULD-NOT-CHECK'),
        ('the constant in two places', FIXTURE_SRC.replace('TOKEN', '6') + 'function other(b){ const m = b.material; return m == null || m === "" ? "6" : String(m); }\n', 'COULD-NOT-CHECK'),
        ('a book carrying his own pick', FIXTURE_SRC.replace('TOKEN', '6'), 'PASS'),
        ('the pick check removed', FIXTURE_SRC.replace('if (p) return p;', '').replace('TOKEN', '6'), 'FAIL'),
    ]
    bad = 0
    with tempfile.TemporaryDirectory() as tmp:
        for name, body, want in cases:
            with open(os.path.join(tmp, 'library.js'), 'w', encoding='utf-8') as handle:
                handle.write(body)
            got, line = check_row(row, tmp)
            ok = got == want
            print(('PASS: ' if ok else 'FAIL: ') + '%-32s -> %s' % (name, got))
            if not ok:
                bad += 1
                print('       ' + line)
    # A DECLARED ABSENCE, AND THE PLANTED CASE THAT KEEPS IT HONEST. The first is counted absent and prints its reason; the
    # second is a row that says "absent" and nothing else, which must be a FAIL - otherwise any row could be silenced by
    # THE URL BRANCH, PLANTED. A row whose subject is not in this tree is read from the page the host serves, and the
    # page is only that subject while it hashes to the row's bytes. Three directions: the page as pinned passes, a page
    # that hashes to something else is COULD-NOT-CHECK rather than a verdict, and a page carrying the constant twice is
    # COULD-NOT-CHECK because a default in two places will disagree with itself.
    import hashlib as _h
    import tempfile as _tf
    _url_tmp = _tf.mkdtemp(prefix='look-pins-url-')
    page = ('<html>\n' + 'x' * 40 + "\nvar LOOK_KEY = 'lib-look';\ntry { var v = localStorage.getItem(LOOK_KEY) || '6'; "
            "return v; } catch (e) {}\n</html>\n")
    page_path = os.path.join(_url_tmp, 'page.html')
    open(page_path, 'w').write(page)
    pinned = _h.sha256(page.encode()).hexdigest()
    url_row = {
        'product': 'fixture-url',
        'value': {'token': '6'},
        'source_of_truth': {'url': 'file://' + page_path, 'sha256': pinned, 'file': 'the served page'},
        'gate': {'pattern': "localStorage\\.getItem\\(LOOK_KEY\\) \\|\\| '([^']*)'", 'must_contain': [{'text': 'LOOK_KEY'}]},
    }
    got, line = check_row(url_row, _url_tmp)
    ok = got == 'PASS'
    print(('PASS: ' if ok else 'FAIL: ') + '%-38s -> %s' % ('a page that is the pinned bytes', got))
    if not ok:
        bad += 1
        print('       ' + line)

    wrong = dict(url_row, source_of_truth=dict(url_row['source_of_truth'], sha256='0' * 64))
    got, line = check_row(wrong, _url_tmp)
    ok = got == 'COULD-NOT-CHECK' and 'not the page this row is about' in line
    print(('PASS: ' if ok else 'FAIL: ') + '%-38s -> %s' % ('a page that is not the pinned bytes', got))
    if not ok:
        bad += 1
        print('       ' + line)

    twice = page.replace('</html>', "\ntry { var w = localStorage.getItem(LOOK_KEY) || '6'; } catch (e) {}\n</html>")
    open(page_path, 'w').write(twice)
    twice_row = dict(url_row, source_of_truth=dict(url_row['source_of_truth'], sha256=_h.sha256(twice.encode()).hexdigest()))
    got, line = check_row(twice_row, _url_tmp)
    ok = got == 'COULD-NOT-CHECK' and 'not in exactly one place' in line
    print(('PASS: ' if ok else 'FAIL: ') + '%-38s -> %s' % ('the constant twice on the page', got))
    if not ok:
        bad += 1
        print('       ' + line)
    open(page_path, 'w').write(page)

    # typing one word, and the gate would report a clean run over a subject nobody checked.
    # These two drive absent_verdict itself - the function run() calls - so the planted case cannot pass while the gate
    # behaves differently.
    for name, row_in, want in (
        ('a declared absence carries its reason',
         {'product': 'fixture', 'absent': {'reason': 'the source is not in this tree',
                                           'evidence': 'a dispatch there produced a job with zero steps',
                                           'put_back': 'the source is checked out here, or a job runs there'}}, 'ABSENT'),
        ('a bare "absent" is refused', {'product': 'fixture', 'absent': True}, 'FAIL'),
        ('an absence missing its put-back', {'product': 'fixture', 'absent': {'reason': 'r', 'evidence': 'e'}}, 'FAIL'),
    ):
        got, line = absent_verdict(row_in)
        ok = got == want
        print(('PASS: ' if ok else 'FAIL: ') + '%-38s -> %s' % (name, got))
        if not ok:
            bad += 1
            print('       ' + line)
    print('look-pins-defaults self-test: %d of %d cases behaved' % (len(cases) + 6 - bad, len(cases) + 6))
    return 0 if bad == 0 else 1


if __name__ == '__main__':
    # AN ARGUMENT THIS SCRIPT DOES NOT KNOW IS REFUSED, NOT IGNORED. On 2026-12-29 a script that took
    # --self-test quietly ran its live check for --selftest, the spelling used elsewhere in the tree: a
    # misspelling produced a green that read like a passing selftest. Both spellings are accepted here, and
    # any other argument that starts with -- stops the script by name. A positional argument is left alone.
    _unknown = [a for a in sys.argv[1:] if a.startswith('--') and a not in ('--self-test', '--selftest')]
    if _unknown:
        print(f'REFUSED: this script does not take {_unknown[0]!r}. It accepts --self-test (or --selftest), and nothing else.')
        sys.exit(2)
    if '--self-test' in sys.argv or '--selftest' in sys.argv:
        sys.exit(self_test())
    sys.exit(run())
