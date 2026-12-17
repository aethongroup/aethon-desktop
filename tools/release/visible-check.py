#!/usr/bin/env python3
"""Count visible uppercase AETHON strings in a packaged web payload.

It lives here, in the release tools, rather than beside the desk tree: a check must come from the
commit the run is built by, not from the tree it is judging. Until 14 Dec 2026 it was
lucid-desk-src/visible_check.py on gate-lucid-v58-desktop - a branch last moved on 6 December and not
on main - so the desktop legs could only run it while they built that week-old tree. The moment they
built main (which never had the file) the mac leg died with "can't open file 'work/visible_check.py'"
and reported it as a rename miss. Usage is unchanged: python3 tools/release/visible-check.py <dir>.

Identifiers and hosts keep the old spelling on purpose (rename rule): the auth
module, the desktop bridge, the aethongroup host and the aethon: IPC channels.
Anything else that a person can read is a rename miss.
"""
import os, re, sys

# NOT re.I. With re.I the bare alternative `aethon` matched the uppercase string it is meant to
# exclude, so every hit was allowed and this check could not fail: "Welcome to AETHON cloud" scanned
# clean on 14 Dec. The allowed spellings are exactly the ones the rename rule keeps - the auth module,
# the desktop bridge, the aethongroup host and the aethon: IPC channels - and everything else a person
# can read is a miss. --selftest holds all five cases, including that one.
ALLOW = re.compile(r'AETHON(-auth|Desktop|group|:|_)|aethon')
SKIP = ('.mp4', '.png', '.jpg', '.webp', '.woff2', '.ico', '.svg')

def scan(path):
    hits = []
    for root, _, files in os.walk(path):
        for f in files:
            if f.lower().endswith(SKIP):
                continue
            p = os.path.join(root, f)
            try:
                text = open(p, encoding='utf-8', errors='ignore').read()
            except OSError:
                continue
            for m in re.finditer(r'AETHON', text):
                window = text[m.start():m.start() + 24]
                if ALLOW.match(window):
                    continue
                line = text.count('\n', 0, m.start()) + 1
                hits.append(f'{p}:{line}: {window.splitlines()[0][:60]}')
    return hits

def selftest():
    import tempfile
    cases = [
        ('AETHON cloud', 1), ('AETHON-auth', 0), ('aethongroup host', 0),
        ('AETHONDesktop', 0), ('aethon: channel', 0), ('LUCID by DATUM', 0),
    ]
    bad = 0
    for body, want in cases:
        with tempfile.TemporaryDirectory() as d:
            with open(os.path.join(d, 'page.html'), 'w', encoding='utf-8') as fh:
                fh.write(body + '\n')
            got = len(scan(d))
        mark = 'ok  ' if got == want else 'FAIL'
        if got != want:
            bad += 1
        print(f'{mark} {body!r}: {got} hit(s), expected {want}')
    with tempfile.TemporaryDirectory() as d:
        with open(os.path.join(d, 'shot.png'), 'wb') as fh:
            fh.write(b'AETHON')
        got = len(scan(d))
        print(f"{'ok  ' if got == 0 else 'FAIL'} a .png carrying AETHON is skipped: {got} hit(s)")
        if got:
            bad += 1
    print(f'selftest: {len(cases) + 1 - bad}/{len(cases) + 1} cases behave')
    return 0 if bad == 0 else 1

if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == '--selftest':
        sys.exit(selftest())
    target = sys.argv[1] if len(sys.argv) > 1 else '.'
    hits = scan(target)
    for h in hits:
        print(h)
    print(f'visible AETHON hits: {len(hits)}')
    sys.exit(0 if not hits else 1)
