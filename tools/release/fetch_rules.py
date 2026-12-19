#!/usr/bin/env python3
"""fetch_rules.py - what a desktop or Android bundle leaves out of the site it fetches, in one place.

Why one place: every product has its own fetcher (orion-android-src/gate/fetch-web.py,
eon-android-src/gate/fetch-live.py, nur-desktop/fetch-nur-web.py, alhayat-desktop/fetch-alhayat-web.py,
ferry/tools/release/fetch-page.py). A rule kept in each of them is a rule that will be true in some of
them, and the failure is silent: the bundle carries a file it should not, and nobody reads the list.

The incident that put documentation in here: on 12 December ORION 0.5.4's mac and linux legs both
refused with "carries more than one build stamp". The second stamp was not a build at all - it was a
line in the site's BUILD-NOTES.md explaining how the stamp is written, with a literal ellipsis as its
value, and the fetcher had copied the note into the package along with everything else. The gate was
right; the bundle was wrong. A build note is something a person reads in the repository, not
something the app loads.

What the module does NOT decide: it never decides a file the site serves is missing. Exclusions are
only for files that are deliberately not payload, and every exclusion carries the reason it exists, so
the next person reads a decision rather than a gap. Whatever fetches also prints what it left out -
an exclusion that says nothing is how a file goes missing for a month without anyone noticing.

Usage from a fetcher:

    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'tools' / 'release'))
    from fetch_rules import excluded, report_exclusions

    ...
    kept = [p for p in paths if not excluded(p)]
    report_exclusions(paths)

Self-test: python3 tools/release/fetch_rules.py --self-test
"""
import sys

# Suffixes that are documentation rather than payload. Matched case-insensitively on the whole path,
# so a note in a subdirectory is covered as well as one at the root.
DOC_SUFFIXES = ('.md', '.markdown', '.rst')

# Paths a site serves that are deliberately not client files, with the reason. Prefix match: 'tests/'
# covers everything under it.
PATH_RULES = {
    'tests/': 'build-time test pages, not app assets',
    '_headers': 'Cloudflare Pages configuration, not a client file - the site answers 404 for it',
    '_redirects': 'Cloudflare Pages configuration, not a client file - the site answers 404 for it',
    'probe.html': ('a diagnostic copy of the page, not payload: the site\'s clean URLs map /probe.html to '
                   '/probe, which is a Pages Function route answering 14 bytes of its own, so this path can '
                   'never be fetched or compared as the file the manifest names - measured 2026-12-19, it '
                   'stopped ORION 0.6.2 on both legs with "probe.html (served df6948704f8b, the manifest '
                   'says 79eb05a34620)"'),
}


def excluded_reason(path):
    """Why this path is not payload, or None when it is payload."""
    low = path.lower()
    for suffix in DOC_SUFFIXES:
        if low.endswith(suffix):
            return 'documentation, not a payload file'
    for key, reason in PATH_RULES.items():
        if path == key or path.startswith(key):
            return reason
    return None


def excluded(path):
    return excluded_reason(path) is not None


def report_exclusions(paths, stream=None):
    """Print what was left out and why, grouped, one line per reason. Returns the count."""
    stream = stream or sys.stdout
    left = {}
    for p in paths:
        reason = excluded_reason(p)
        if reason is None:
            continue
        left.setdefault(reason, []).append(p)
    total = 0
    for reason, items in sorted(left.items()):
        items = sorted(items)
        total += len(items)
        shown = ', '.join(items[:8]) + (' ...' if len(items) > 8 else '')
        stream.write('left out on purpose: %d file(s) - %s: %s\n' % (len(items), reason, shown))
    return total


def _self_test():
    cases = [
        ('BUILD-NOTES.md', True),
        ('assets/progs/NOTICE.md', True),
        ('README.MD', True),
        ('docs/guide.rst', True),
        ('index.html', False),
        ('orion-open.js', False),
        ('assets/progs/1.svg', False),
        ('tests/page.html', True),
        ('_headers', True),
        ('_redirects', True),
        ('manifest-files.json', False),
        ('lang/ar.json', False),
    ]
    bad = 0
    for path, want in cases:
        got = excluded(path)
        if got != want:
            print('SELF-TEST FAIL: %s -> %s, wanted %s' % (path, got, want))
            bad += 1
    # A report that says nothing is not a report: with one exclusion it must name it and the reason.
    import io
    buf = io.StringIO()
    n = report_exclusions(['index.html', 'BUILD-NOTES.md', 'tests/a.html'], buf)
    text = buf.getvalue()
    if n != 2 or 'BUILD-NOTES.md' not in text or 'documentation' not in text:
        print('SELF-TEST FAIL: the report did not name both exclusions and their reason: %r' % text)
        bad += 1
    buf = io.StringIO()
    if report_exclusions(['index.html'], buf) != 0 or buf.getvalue() != '':
        print('SELF-TEST FAIL: a tree with nothing to leave out printed something')
        bad += 1
    if bad:
        print('SELF-TEST FAIL: %d case(s)' % bad)
        return 1
    print('SELF-TEST PASS: %d path cases and 2 report cases - documentation and site configuration are '
          'left out with a reason, payload is kept, and a tree with nothing to leave out says nothing'
          % len(cases))
    return 0


if __name__ == '__main__':
    if '--self-test' in sys.argv:
        sys.exit(_self_test())
    print(__doc__)
    sys.exit(0)
