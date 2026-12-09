# -*- coding: utf-8 -*-
"""Stage exactly what the site is allowed to serve, and refuse to guess.

`wrangler pages deploy <dir>` uploads every file in <dir>. Deploying the working
tree therefore published the build scripts, the gates and the deploy mechanics.
This stages an allowlist instead:

  allowlist = every path in the cut manifest
            + EXTRA (the files the site needs that the manifest leaves out)

Anything else in the tree has to be named in deploy-dev-files.txt. A file that is
in neither stops the deploy and is printed, so a new app file can never vanish
from the site silently and a new tool file can never be published silently.

Usage:  python3 stage_upload.py <site-dir> <manifest.json> <stage-dir>
"""
import hashlib
import io
import json
import os
import re
import shutil
import sys

# files the site serves that the desktop manifest deliberately leaves out
EXTRA = ['_headers', 'build.json', 'nur-files.json']
SKIP_DIRS = {'.wrangler', '.upload', 'node_modules', '.git'}


def tree_files(root):
    out = []
    for base, dirs, names in os.walk(root):
        dirs[:] = sorted(d for d in dirs if d not in SKIP_DIRS)
        for n in sorted(names):
            rel = os.path.relpath(os.path.join(base, n), root).replace(os.sep, '/')
            out.append(rel)
    return out


def main():
    root, man_path, stage = sys.argv[1], sys.argv[2], sys.argv[3]
    man = json.load(io.open(man_path, encoding='utf-8'))
    allow = set(f['path'] for f in man['files'])
    allow |= set(EXTRA)

    files = tree_files(root)
    dev_file = os.path.join(root, 'deploy-dev-files.txt')
    known_dev = set()
    if os.path.exists(dev_file):
        for line in io.open(dev_file, encoding='utf-8'):
            line = line.strip()
            if line and not line.startswith('#'):
                known_dev.add(line)

    unclassified = [f for f in files if f not in allow and f not in known_dev]
    if unclassified:
        print('!! refusing to deploy: %d file(s) are neither on the allowlist nor named in deploy-dev-files.txt:' % len(unclassified))
        for f in unclassified:
            print('   ', f)
        print('!! decide for each one: add it to EXTRA if the site serves it, or to deploy-dev-files.txt if it is tooling.')
        sys.exit(1)

    if os.path.exists(stage):
        shutil.rmtree(stage)
    os.makedirs(stage)
    staged = []
    for rel in sorted(allow):
        src = os.path.join(root, rel)
        if not os.path.exists(src):
            print('!! allowlisted file is missing from the tree:', rel)
            sys.exit(1)
        dst = os.path.join(stage, rel)
        d = os.path.dirname(dst)
        if d:
            os.makedirs(d, exist_ok=True)
        shutil.copy2(src, dst)
        staged.append(rel)

    # every local file index.html asks for must be in the staged set
    idx = io.open(os.path.join(root, 'index.html'), encoding='utf-8').read()
    refs = [r for r in set(re.findall(r'(?:src|href)="([^"#]+)"', idx))
            if not r.startswith(('http', 'data:', 'mailto:'))]
    missing_refs = sorted(r for r in refs if r not in allow)
    if missing_refs:
        print('!! index.html references files that are not on the allowlist:', missing_refs)
        sys.exit(1)

    # the mushaf and the stories are loaded at runtime, so check the counts
    q = len([f for f in allow if re.match(r'data/q/q-\d{3}\.js$', f)])
    s = len([f for f in allow if re.match(r'data/s-[a-z0-9-]+\.js$', f)])
    tree_q = len([f for f in files if re.match(r'data/q/q-\d{3}\.js$', f)])
    tree_s = len([f for f in files if re.match(r'data/s-[a-z0-9-]+\.js$', f)])
    if (q, s) != (tree_q, tree_s):
        print('!! runtime data would be incomplete: staged %d/%d quran files, %d/%d story files' % (q, tree_q, s, tree_s))
        sys.exit(1)

    total = sum(os.path.getsize(os.path.join(stage, f)) for f in staged)
    print('staged %d files, %d bytes into %s' % (len(staged), total, stage))
    print('   quran files %d, story files %d, index refs %d all present' % (q, s, len(refs)))
    print('   not staged (tooling, %d files): %s' % (len(known_dev), ', '.join(sorted(known_dev)[:6]) + (' ...' if len(known_dev) > 6 else '')))


if __name__ == '__main__':
    main()
