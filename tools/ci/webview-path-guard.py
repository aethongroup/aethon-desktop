#!/usr/bin/env python3
"""webview-path-guard.py - a WebViewAssetLoader path that does not end in "/" is refused by name.

Why this exists. PRISM 1.0.97 through 1.0.156 died in onCreate and nobody could see why from the release
page: MainActivity registered "/assets/sw.js" as a path handler, and WebViewAssetLoader refuses any path
that does not end in a slash -

    java.lang.IllegalArgumentException: Path should end with a slash '/'

- so the app crashed before it drew a frame. It was found by a gate that starts the APK, which is the most
expensive place to find it: after a payload, a build, a signature and a device. The rule is a property of
the source text, so it is checked here, before anything is built.

    python3 tools/ci/webview-path-guard.py <tree>

Endings:
  0  every addPathHandler() call in the tree passes a literal path that ends in "/" (the count is printed)
  1  MEASURED, and the answer is no: at least one call passes a literal that does not end in "/", named by
     file and line with the literal quoted, so the message is the fix
  3  nothing was measured: the tree holds no Java or Kotlin source at all, which says nothing about the app

A call whose path is not a literal (a constant, a concatenation) is reported as NOT CHECKED rather than
passed or failed: the rule is about text this tool can read, and pretending to have read the rest would be
the "a check that did not look" this repository keeps paying for.
"""
import os
import re
import sys

CALL = re.compile(r'addPathHandler\s*\(')
LITERAL = re.compile(r'"((?:[^"\\]|\\.)*)"')
SKIP_DIRS = {'.git', 'build', '.gradle', 'node_modules', 'intermediates'}


def scan(root):
    files = 0
    calls = 0
    bad = []
    unchecked = []
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = sorted(d for d in dirnames if d not in SKIP_DIRS)
        for name in sorted(filenames):
            if not name.endswith(('.java', '.kt')):
                continue
            files += 1
            path = os.path.join(dirpath, name)
            try:
                with open(path, encoding='utf-8', errors='replace') as fh:
                    text = fh.read()
            except OSError as exc:
                return None, f'{path}: {exc}'
            for match in CALL.finditer(text):
                calls += 1
                line = text.count('\n', 0, match.start()) + 1
                lit = LITERAL.search(text, match.end())
                if not lit:
                    unchecked.append((path, line))
                    continue
                literal = lit.group(1)
                if not literal.endswith('/'):
                    bad.append((path, line, literal))
    return (files, calls, bad, unchecked), None


def main(argv):
    if len(argv) != 2:
        print('usage: webview-path-guard.py <tree>', file=sys.stderr)
        return 2
    root = argv[1]
    if not os.path.isdir(root):
        print(f'COULD-NOT-RUN: {root} is not a directory, so nothing about its source was read')
        return 3
    result, error = scan(root)
    if error:
        print(f'COULD-NOT-RUN: {error}')
        return 3
    files, calls, bad, unchecked = result
    if files == 0:
        print(f'COULD-NOT-RUN: {root} holds no .java or .kt file, so no WebViewAssetLoader path was read. '
              'That is a fact about this tree, not a pass.')
        return 3
    if bad:
        for path, line, literal in bad:
            print(f'FAIL: {path}:{line} registers the WebViewAssetLoader path "{literal}", which does not end '
                  'in "/". The loader throws IllegalArgumentException("Path should end with a slash \'/\'") '
                  'in onCreate and the app never draws - serve that file from shouldInterceptRequest instead.')
        print(f'FAIL: {len(bad)} path handler(s) of {calls} in {files} source file(s) would crash the app at launch')
        return 1
    for path, line in unchecked:
        print(f'NOT CHECKED: {path}:{line} passes a path this tool cannot read as a literal, so the rule was '
              'not applied to it')
    print(f'every WebViewAssetLoader path ends in "/": {calls} handler(s) in {files} source file(s)')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
