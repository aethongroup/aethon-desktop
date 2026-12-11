#!/usr/bin/env python3
"""Edit a file by anchoring on one unique string, and refuse when the anchor is not unique.

Why this exists: on 2026-12-11 an edit script anchored on the first `for i in $(seq 1` in
lucid-build-linux.yml, which turned out to be the devtools-port wait rather than the publish
loop. It replaced 68 lines and two whole steps. The diff showed it and nothing was pushed, but
that is luck with a process behind it. A tool that cannot say what it matched cannot be trusted
to change it.

    anchor-edit.py FILE --anchor TEXT --replace-with TEXT   # one match, exactly
    anchor-edit.py FILE --anchor TEXT --insert-before TEXT
    anchor-edit.py FILE --anchor TEXT --insert-after TEXT
    anchor-edit.py FILE --anchor TEXT --delete             # the one line carrying it

Exit codes: 0 changed, 2 the anchor was not unique or not found (nothing written), 1 bad usage.
Text may also be given with --*-file for anything long enough to be awkward in a shell.
"""
import argparse, sys

def load(v, vf):
    if vf:
        with open(vf, encoding='utf-8') as f:
            return f.read()
    return v

def main():
    ap = argparse.ArgumentParser(add_help=True)
    ap.add_argument('file')
    ap.add_argument('--anchor', required=True)
    ap.add_argument('--replace-with', dest='replace')
    ap.add_argument('--replace-with-file', dest='replace_file')
    ap.add_argument('--insert-before')
    ap.add_argument('--insert-before-file', dest='insert_before_file')
    ap.add_argument('--insert-after')
    ap.add_argument('--insert-after-file', dest='insert_after_file')
    ap.add_argument('--delete', action='store_true')
    a = ap.parse_args()

    modes = [bool(a.replace or a.replace_file), bool(a.insert_before or a.insert_before_file),
             bool(a.insert_after or a.insert_after_file), a.delete]
    if sum(modes) != 1:
        print('FAIL: give exactly one of --replace-with, --insert-before, --insert-after, --delete')
        return 1

    with open(a.file, encoding='utf-8') as f:
        text = f.read()

    hits = []
    start = 0
    while True:
        i = text.find(a.anchor, start)
        if i < 0:
            break
        hits.append(i)
        start = i + 1
    lines = [text.count('\n', 0, i) + 1 for i in hits]

    if len(hits) != 1:
        print(f'REFUSING: the anchor appears {len(hits)} time(s) in {a.file}'
              + (f' at line(s) {", ".join(map(str, lines[:20]))}' if hits else ''))
        print('          exactly one match is required, so nothing was written.')
        print(f'          anchor: {a.anchor[:120]!r}')
        return 2

    at = hits[0]
    line_no = lines[0]
    if a.delete:
        line_start = text.rfind('\n', 0, at) + 1
        line_end = text.find('\n', at)
        line_end = len(text) if line_end < 0 else line_end + 1
        new = text[:line_start] + text[line_end:]
    elif a.replace or a.replace_file:
        new = text[:at] + load(a.replace, a.replace_file) + text[at + len(a.anchor):]
    elif a.insert_before or a.insert_before_file:
        line_start = text.rfind('\n', 0, at) + 1
        new = text[:line_start] + load(a.insert_before, a.insert_before_file) + '\n' + text[line_start:]
    else:
        line_end = text.find('\n', at)
        line_end = len(text) if line_end < 0 else line_end + 1
        new = text[:line_end] + load(a.insert_after, a.insert_after_file) + '\n' + text[line_end:]

    with open(a.file, 'w', encoding='utf-8') as f:
        f.write(new)
    print(f'changed {a.file} at line {line_no} (1 match)')
    return 0

if __name__ == '__main__':
    sys.exit(main())
