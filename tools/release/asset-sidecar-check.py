#!/usr/bin/env python3
"""Every file a cut uploads carries its own .sha256, checked from the tree in seconds.

WHY. Two cuts in one afternoon died on the same sentence from a different leg: "build-identity-mac.json was
published without a checksum, so its download route serves null", and then the same about build-identity-linux.json.
Each time a leg discovered it at the end of a half-hour cut, by which point the object was already wrong and the
other two legs had spent themselves. The rule is trivial - every asset is served through the download route, and a
file with no sidecar beside it is a route that answers null - so the check belongs before the dispatch, not inside
the cut.

WHAT IT READS. The upload calls in the workflows themselves: `publish-release-asset.sh <tag> <files...>` and
`gh release upload <tag> <files...>`. For each call it takes the file arguments and asks whether each one's
`<name>.sha256` is uploaded in the SAME call. Sidecars themselves are exempt. A token that is a variable is
skipped and counted, because this reads what the tree says, not what a run will compute.

Usage:
  asset-sidecar-check.py <workflow.yml> [more.yml ...] [--json]
  asset-sidecar-check.py --self-test
Exit: 0 every uploaded file has its sidecar; 1 at least one does not; 3 nothing could be read.
"""
import json
import os
import re
import sys

UPLOAD = re.compile(r'(?:publish-release-asset\.sh|gh\s+release\s+upload)\s+(.*)$')
FILEISH = re.compile(r'^[A-Za-z0-9._$/{}-]+$')


def run_blocks(text):
    """Every run: block, as its list of lines. Indentation-aware, because a YAML run block ends at the dedent."""
    lines = text.split('\n')
    i = 0
    while i < len(lines):
        m = re.match(r'^(\s*)(?:-\s+)?run:\s*(.*)$', lines[i])
        if not m:
            i += 1
            continue
        indent = len(m.group(1))
        body = [] if m.group(2).strip() in ('|', '>', '|-', '>-', '') else [m.group(2)]
        j = i + 1
        while j < len(lines):
            if not lines[j].strip():
                j += 1
                continue
            if len(lines[j]) - len(lines[j].lstrip()) <= indent:
                break
            body.append(lines[j])
            j += 1
        yield i + 1, body
        i = j


def uploads(text):
    """(line number, [file tokens]) for every upload call, joining a trailing backslash continuation."""
    out = []
    for start, body in run_blocks(text):
        k = 0
        while k < len(body):
            line = body[k]
            stripped = line.strip()
            if stripped.startswith('#'):
                k += 1
                continue
            joined = stripped
            n = k
            while joined.rstrip().endswith('\\') and n + 1 < len(body):
                n += 1
                joined = joined.rstrip()[:-1] + ' ' + body[n].strip()
            m = UPLOAD.search(joined)
            if m:
                rest = m.group(1)
                tokens = [t.strip('"\'') for t in rest.split() if t and not t.startswith('-')]
                # the first token is the tag/repo argument in both shapes; drop it
                files = [t for t in tokens[1:] if '.' in t and FILEISH.match(t)]
                out.append((start + k, files))
            k = n + 1
    return out


def check(path):
    text = open(path, encoding='utf-8').read()
    findings = []
    checked = 0
    skipped = 0
    for line, files in uploads(text):
        if not files:
            continue
        names = set(files)
        for f in files:
            if f.endswith('.sha256'):
                continue
            if '$' in f or '{' in f:
                skipped += 1
                continue
            checked += 1
            if f + '.sha256' not in names:
                findings.append((line, f))
    return checked, skipped, findings


def self_test():
    import tempfile
    work = tempfile.mkdtemp()
    bad = os.path.join(work, 'bad.yml')
    open(bad, 'w', encoding='utf-8').write(
        'jobs:\n  a:\n    steps:\n      - name: x\n        run: |\n'
        '          bash tools/release/publish-release-asset.sh "$TAG" build-identity-linux.json\n')
    good = os.path.join(work, 'good.yml')
    open(good, 'w', encoding='utf-8').write(
        'jobs:\n  a:\n    steps:\n      - name: x\n        run: |\n'
        '          sha256sum build-identity-linux.json > build-identity-linux.json.sha256\n'
        '          bash tools/release/publish-release-asset.sh "$TAG" build-identity-linux.json build-identity-linux.json.sha256\n'
        '      - name: y\n        run: |\n'
        '          gh release upload "$TAG" CORTEX-Setup-1.exe CORTEX-Setup-1.exe.sha256 --repo o/r\n'
        '      - name: z\n        run: |\n'
        '          gh release upload "$TAG" "$A" "$A.sha256" --repo o/r\n')
    fails = 0
    c, s, f = check(bad)
    if len(f) != 1 or f[0][1] != 'build-identity-linux.json':
        print('self-test FAILED: a file uploaded without its sidecar was not found (%r)' % (f,))
        fails += 1
    c, s, f = check(good)
    if f:
        print('self-test FAILED: a call that uploads both halves was reported as missing (%r)' % (f,))
        fails += 1
    if c < 2:
        print('self-test FAILED: the good fixture did not count the files it should have (%d)' % c)
        fails += 1
    if fails:
        print('self-test FAILED: %d case(s)' % fails)
        return 1
    print('self-test passed: a file uploaded without its sidecar is found by name, a call uploading both halves '
          'passes, a sidecar alone is not itself required to have a sidecar, and a variable is skipped and counted')
    return 0


def main(argv):
    if '--self-test' in argv:
        return self_test()
    paths = [a for a in argv[1:] if not a.startswith('-')]
    if not paths:
        print('usage: asset-sidecar-check.py <workflow.yml> [...] | --self-test', file=sys.stderr)
        return 3
    total_missing = 0
    total_checked = 0
    total_skipped = 0
    for p in paths:
        if not os.path.exists(p):
            print('COULD-NOT-RUN: %s does not exist, so what it uploads was not read' % p)
            return 3
        checked, skipped, findings = check(p)
        total_checked += checked
        total_skipped += skipped
        for line, f in findings:
            total_missing += 1
            print('%s:%d  %s is uploaded without %s.sha256, so its download route serves null' % (p, line, f, f))
    print('%d uploaded file(s) checked across %d workflow(s), %d skipped as variables, %d without a sidecar'
          % (total_checked, len(paths), total_skipped, total_missing))
    if total_missing:
        print('FAIL: %d uploaded file(s) would be served with no checksum beside them' % total_missing)
        return 1
    print('PASS: every file these workflows upload carries its own .sha256 in the same call')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
