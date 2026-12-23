#!/usr/bin/env python3
"""A version number inside a translated string is a number nobody will update.

Measured 2026-12-23: CORTEX's Android package carried the key "CORTEX Android 5.15.1" in 104 language packs -
the Amharic pack said 5.15.1 because the English key said it - while the product had moved to 5.162.23. Nothing
rendered it, which is the only reason it was harmless: a string that IS rendered and carries a version goes
stale in every language at once, and the fix then looks like 104 translation edits instead of one line.

The rule: a pack may not carry a bare three-part version in a key or a value. Two-part numbers are left alone
(HTTP/1.1, CSS 2.1, and the like are not build numbers), and a version that must be shown comes from the build,
never from a literal someone has to remember.

Usage:
  python3 tools/ci/lint-i18n-version-literals.py [--root .] [--self-test]

Exit: 0 no pack carries a version literal; 1 findings, each naming file, key and the literal; 3 no pack was
read at all, which is not a pass.
"""
import argparse
import glob
import json
import os
import re
import sys
import tempfile

VERSION = re.compile(r'\b\d+\.\d+\.\d+\b')

# Recursive on purpose: a product's packs sit at different depths (cortex/desk-src/app/i18n, prism/i18n,
# nur/app/i18n), and a one-level glob silently read 209 files while missing the 104 that carried the defect this
# lint exists for. tools/ is excluded because it holds the tooling's own data - a CLDR package name in
# tools/i18n/lang-names.json is a dependency, not a string a product shows anyone.
PACK_GLOBS = [
    '**/i18n/*.json',             # desk and web packs, at whatever depth the product keeps them
    '**/site-src/i18n-src.json',  # the site's translation source list
]
SKIP_PREFIXES = ('tools/', 'node_modules/', '.git/')


def pack_files(root):
    seen = []
    for pattern in PACK_GLOBS:
        for path in glob.glob(os.path.join(root, pattern), recursive=True):
            if '/node_modules/' in path or '/.git/' in path:
                continue
            rel = os.path.relpath(path, root)
            if any(rel.startswith(pref) for pref in SKIP_PREFIXES):
                continue
            if path not in seen:
                seen.append(path)
    return sorted(seen)


def strings_of(data):
    """Every (key, value) pair a pack holds, whether it is an object or a list."""
    if isinstance(data, dict):
        for k, v in data.items():
            yield k, v if isinstance(v, str) else ''
    elif isinstance(data, list):
        for v in data:
            if isinstance(v, str):
                yield None, v


def read_baseline(path):
    known = set()
    try:
        with open(path, encoding='utf-8') as fh:
            for line in fh:
                line = line.rstrip('\n')
                if not line or line.startswith('#'):
                    continue
                known.add(line)
    except FileNotFoundError:
        return None
    return known


def finding_line(path, where, text):
    return '%s\t%s\t%s' % (os.path.relpath(path), where, text)


def write_baseline(root, path):
    files = pack_files(root)
    if not files:
        print('COULD-NOT-RUN: no language pack was found under %s - nothing to record' % root)
        return 3
    lines = []
    for f in files:
        with open(f, encoding='utf-8') as fh:
            data = json.load(fh)
        for key, value in strings_of(data):
            for where, text in (('key', key), ('value', value)):
                if text and VERSION.search(text):
                    lines.append(finding_line(f, where, text))
    lines = sorted(set(lines))
    with open(path, 'w', encoding='utf-8') as fh:
        fh.write('# Every translated string that carries a bare version literal, recorded 2026-12-23.\n'
                 '#\n'
                 '# This is a fixed set identified by file, key-or-value and the string itself, and it may only\n'
                 '# shrink: a new literal fails the lint on its first appearance, and a line leaves the file when\n'
                 '# the string is deleted or the version is taken out of it. The language lane owns the deletion;\n'
                 '# the rule and this record are what stop the shape coming back in the next product.\n')
        for line in lines:
            fh.write(line + '\n')
    print('recorded %d line(s) in %s' % (len(lines), path))
    return 0


def scan(root, baseline=None):
    files = pack_files(root)
    if not files:
        print('COULD-NOT-RUN: no language pack was found under %s (looked for %s) - nothing was checked'
              % (root, ', '.join(PACK_GLOBS)))
        return 3
    findings = []
    read = 0
    for path in files:
        try:
            with open(path, encoding='utf-8') as fh:
                data = json.load(fh)
        except Exception as exc:
            print('COULD-NOT-RUN: %s could not be read as a pack (%s: %s) - unmeasured, not clean'
                  % (path, type(exc).__name__, exc))
            return 3
        read += 1
        for key, value in strings_of(data):
            for where, text in (('key', key), ('value', value)):
                if not text:
                    continue
                m = VERSION.search(text)
                if m:
                    findings.append((path, where, text, m.group(0)))
    known = read_baseline(baseline) if baseline else None
    current = {finding_line(path, where, text) for path, where, text, _ in findings}
    # With no baseline every finding is new: a run without a record is a run that refuses everything it finds,
    # which is what a gate should do - and what the self-test relies on.
    new = sorted(current) if known is None else sorted(current - known)
    amended = [] if known is None else sorted(known - current)
    for path, where, text, literal in findings:
        line = finding_line(path, where, text)
        if known is not None and line in known:
            continue
        print('FAIL: %s: the %s %r carries the version literal %s - a version shown to a person comes from the '
              'build, and a version inside a translated string goes stale in every language at once'
              % (path, where, text[:70], literal))
    for line in amended:
        print('AMENDED: %s no longer carries a version literal, so remove its line from the baseline' % line.split('\t')[0])
    if findings:
        by_literal = {}
        for path, where, text, literal in findings:
            by_literal.setdefault(literal, set()).add(text)
        for literal, texts in sorted(by_literal.items()):
            print('  %s: %d finding(s), %d distinct string(s), e.g. %r'
                  % (literal, sum(1 for f in findings if f[3] == literal), len(texts), sorted(texts)[0][:60]))
    print('%d pack(s) read, %d version literal(s) found, %d of them already recorded, %d new'
          % (read, len(findings), len(current) - len(new) if known is not None else 0, len(new)))
    return 1 if new else 0


def self_test():
    fails = 0

    def want(condition, message):
        nonlocal fails
        print(('PASS self-test: ' if condition else 'SELF-TEST FAIL: ') + message)
        if not condition:
            fails += 1

    with tempfile.TemporaryDirectory() as tmp:
        os.makedirs(os.path.join(tmp, 'prod/app/i18n'))
        # A clean tree first: the numbers that are not build versions must not fire.
        clean = {'HTTP/1.1 is used': 'HTTP/1.1 is used', 'CSS 2.1 grid': 'CSS 2.1 grid',
                 'Version 1.1 of the file': 'Version 1.1 of the file'}
        with open(os.path.join(tmp, 'prod/app/i18n/en.json'), 'w', encoding='utf-8') as fh:
            json.dump(clean, fh)
        rc = scan(tmp)
        want(rc == 0, 'a pack whose numbers are not build versions passes (HTTP/1.1, CSS 2.1, 1.1)')

        # A planted version in a KEY must fail, and must name the file and the literal.
        dirty = dict(clean)
        dirty['CORTEX Android 5.15.1'] = 'CORTEX Android 5.15.1'
        with open(os.path.join(tmp, 'prod/app/i18n/en.json'), 'w', encoding='utf-8') as fh:
            json.dump(dirty, fh)
        import io
        from contextlib import redirect_stdout
        buf = io.StringIO()
        with redirect_stdout(buf):
            rc = scan(tmp)
        out = buf.getvalue()
        want(rc == 1, 'a planted "App 1.2.3" key fails')
        want('5.15.1' in out and 'en.json' in out, 'the finding names the file and the literal')

        # A version in a VALUE must fail too - the translation is what a person reads.
        valueonly = {'the app version': 'the app is 5.162.23 today'}
        with open(os.path.join(tmp, 'prod/app/i18n/en.json'), 'w', encoding='utf-8') as fh:
            json.dump(valueonly, fh)
        buf = io.StringIO()
        with redirect_stdout(buf):
            rc = scan(tmp)
        want(rc == 1 and 'value' in buf.getvalue(), 'a version inside a value fails, and says it is the value')

        # A list-shaped pack (the site's source list) is read the same way.
        os.makedirs(os.path.join(tmp, 'prod/site-src'), exist_ok=True)
        with open(os.path.join(tmp, 'prod/site-src/i18n-src.json'), 'w', encoding='utf-8') as fh:
            json.dump(['Download CORTEX 1.0.155'], fh)
        buf = io.StringIO()
        with redirect_stdout(buf):
            rc = scan(tmp)
        want(rc == 1 and 'i18n-src.json' in buf.getvalue(), 'a list-shaped pack is read, and its literal fails')

        # An empty tree is not a clean tree.
        with tempfile.TemporaryDirectory() as empty:
            buf = io.StringIO()
            with redirect_stdout(buf):
                rc = scan(empty)
            want(rc == 3, 'a tree with no packs is COULD-NOT-RUN, not a pass')

    print('selftest passed: every planted case came back as expected' if not fails
          else 'SELF-TEST FAIL: %d case(s)' % fails)
    return 1 if fails else 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--root', default='.')
    ap.add_argument('--baseline', default='tools/ci/i18n-version-literals-baseline.txt')
    ap.add_argument('--write-baseline', action='store_true')
    ap.add_argument('--self-test', action='store_true')
    args = ap.parse_args()
    if args.self_test:
        return self_test()
    if args.write_baseline:
        return write_baseline(args.root, args.baseline)
    return scan(args.root, args.baseline)


if __name__ == '__main__':
    sys.exit(main())
