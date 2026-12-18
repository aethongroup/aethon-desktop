#!/usr/bin/env python3
"""No tool builds a release asset's name out of its tag.

WHY THIS EXISTS. On 2026-12-18 the feed's forge/web row named forge-web-vaacfd55 while the assets inside
that release were called forge-web-vvaacfd55.* - the packer had named the files from a tag template that
prefixed a "v" the id already carried. The row is right because it names the file the release actually
carries. Any tool that instead ASSUMED the asset is "<tag>.<ext>" would have looked for a file that does
not exist, and it would have looked correct while doing it: a tag and an asset name agree in almost every
family, so the mistake only shows on the release where they do not.

So a filename comes from one place, the feed's `file` field (or the release's own asset list), and never
from the tag. This lint fails when a line takes the tag and builds a filename from it: the same variable as
the tag path segment and again inside the file name, or a file extension applied straight to a variable
called tag/TAG on a line that is fetching from a download path.

WHAT IT DOES NOT FLAG. Naming a file you are creating (the packers do that, and the name they choose IS the
asset's name), and a local scratch path like /tmp/probe.apk. Only the shape "the tag decided the filename
of something already published" is a finding.

Usage: python3 tools/ci/lint-asset-names-from-tags.py [--self-test]
Exit: 0 clean, 1 a construction was found, 3 the tree could not be read.
"""
import glob
import os
import re
import sys

EXT = r'(?:zip|exe|msi|dmg|apk|deb|AppImage|tar\.gz)'

# The same variable as the tag segment and again inside the filename, in a download path. This is the
# shape that breaks: .../download/${tag}/${tag}.zip
# Three shapes of the same mistake, kept apart because one pattern that tries to cover all three either
# misses the shell form or reads `$oldRel/$oldAsset` as `$oldRel/$old` - which it did, and flagged two
# correct lines before this was split.
#   JS template:  .../download/${tag}/${tag}.zip
#   Python f:     .../download/{tag}/{tag}.zip
#   Shell/Pwsh:   .../download/$tag/$tag.zip
BRACED = re.compile(r'download[^"\'\s]{0,60}\$\{([^{}]+)\}[^"\'\s]{0,20}/\$\{\1\}(?!\w)')
FSTRING = re.compile(r'download[^"\'\s]{0,60}\{([^{}]+)\}[^"\'\s]{0,20}/\{\1\}(?!\w)')
SHELL = re.compile(r'download[^"\'\s]{0,60}\$([A-Za-z_]\w*)[^"\'\s]{0,20}/\$\1(?!\w)')
# A filename with a release-asset extension built from a variable called tag/TAG, on a fetching line.
TAG_NAME = re.compile(r'(?:\$\{?[Tt]ag\}?|\{[Tt]ag\})\.' + EXT + r'\b')

SCAN = ['tools/**/*.mjs', 'tools/**/*.py', 'tools/**/*.sh', '.github/workflows/*.yml']

# A recorded exception, file: line pattern -> reason. Empty today; the shape is here so an exception is a
# diff with a sentence rather than a silent skip.
EXCEPTIONS = {}


def judge_line(line):
    """Return the finding for one line, or None. Pure, so the self-test drives the same code that runs."""
    if line.lstrip().startswith('#'):
        return None
    m = BRACED.search(line) or FSTRING.search(line) or SHELL.search(line)
    if m:
        return f'a filename is built from the tag it belongs to ({m.group(0)[:60]}) - read the asset name from the feed row or the release\'s own asset list'
    if TAG_NAME.search(line) and ('download' in line or 'releases' in line):
        return f'a file name is built from the tag ({TAG_NAME.search(line).group(0)}) on a download line - the asset name is not the tag'
    return None


def scan(root='.'):
    findings = []
    seen = set()
    for pattern in SCAN:
        for path in glob.glob(os.path.join(root, pattern), recursive=True):
            if path in seen or path.endswith('lint-asset-names-from-tags.py'):
                continue
            seen.add(path)
            try:
                text = open(path, encoding='utf-8', errors='replace').read()
            except OSError as e:
                findings.append((path, 0, f'could not be read ({e})'))
                continue
            for i, line in enumerate(text.split('\n'), 1):
                if f'{path}:{i}' in EXCEPTIONS:
                    continue
                why = judge_line(line)
                if why:
                    findings.append((path, i, why))
    return findings


def self_test():
    cases = [
        ('export const partUrl = (p) => `https://github.com/${p.repo}/releases/download/${p.tag}/${p.file}`;', False,
         'a download URL that takes the asset name from its own field is fine - this is the right shape'),
        ('url = f"https://github.com/x/y/releases/download/{tag}/{tag}.zip"', True,
         'a filename built from the tag in an f-string is caught'),
        ('const u = `.../releases/download/${tag}/${tag}.zip`;', True,
         'a filename built from the tag in a template literal is caught'),
        ('Invoke-WebRequest -Uri "https://github.com/a/b/releases/download/$oldRel/$oldRel.zip"', True,
         'the same shape in PowerShell is caught'),
        ('ASSET="AlHayat-$VERSION.apk"', False,
         'naming a file the packer is creating is not a finding'),
        ('cp app-debug.apk "$GITHUB_WORKSPACE/probe.apk"', False,
         'a local scratch path is not a finding'),
        ('  # url = `${tag}/${tag}.zip`', False,
         'a commented example is not a finding'),
    ]
    failures = 0
    for line, want, why in cases:
        got = judge_line(line) is not None
        if got != want:
            print(f'FAIL: {why} -> got {got}, wanted {want}')
            failures += 1
        else:
            print(f'  ok {why}')
    if failures:
        print(f'self-test FAILED: {failures} of {len(cases)}')
        return 1
    print(f'self-test: {len(cases)} checks passed')
    return 0


def main():
    if '--self-test' in sys.argv:
        return self_test()
    root = '.'
    for i, a in enumerate(sys.argv):
        if a == '--root' and i + 1 < len(sys.argv):
            root = sys.argv[i + 1]
    if not os.path.isdir(os.path.join(root, 'tools')):
        print(f'COULD-NOT-RUN: there is no tools/ directory under {root}, so nothing was scanned.')
        return 3
    findings = scan(root)
    if not findings:
        print('asset names: no tool builds a release asset name from its tag')
        return 0
    for path, line, why in findings:
        print(f'{path}:{line}: {why}')
    print(f'ASSET NAME FROM TAG: {len(findings)} construction(s). A filename comes from the feed row or the release\'s asset list, never from the tag.')
    return 1


if __name__ == '__main__':
    sys.exit(main())
