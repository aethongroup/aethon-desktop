#!/usr/bin/env python3
"""Count visible uppercase AETHON strings in a packaged web payload.

Identifiers and hosts keep the old spelling on purpose (rename rule): the auth
module, the desktop bridge, the aethongroup host and the aethon: IPC channels.
Anything else that a person can read is a rename miss.
"""
import os, re, sys

ALLOW = re.compile(r'AETHON(-auth|Desktop|group|:|_)|aethon', re.I)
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

if __name__ == '__main__':
    target = sys.argv[1] if len(sys.argv) > 1 else '.'
    hits = scan(target)
    for h in hits:
        print(h)
    print(f'visible AETHON hits: {len(hits)}')
    sys.exit(0 if not hits else 1)
