# -*- coding: utf-8 -*-
"""Write or check the desktop fetch manifest for the Nur site.

The desktop package proves the live site is the build we tested by comparing
every file's byte length and sha256 against nur-desktop/nur-files.json in
aethongroup/aethon-desktop. That manifest therefore has to describe exactly the
files the site serves, and it must not lag the site by even one deploy.

Two modes:
  python3 desktop_manifest.py <site-dir> <out.json>
      write the manifest for this working tree
  python3 desktop_manifest.py --check <committed.json> <fresh.json>
      compare; exit 1 and explain if they differ

The exclusion list mirrors what the desktop bundle leaves out: the deploy's own
tooling, which lives in this directory but is not part of the app.
"""
import hashlib
import json
import os
import re
import sys
import time

SKIP_DIRS = {'.wrangler', '.upload', 'node_modules', '.git'}
# nur-files.json is derived from the manifest by deploy.sh: it must never be inside it, or the
# two branches compute different digests depending on whether the file already exists.
SKIP_NAMES = {'cut.sh', 'deploy.sh', 'stamp.py', 'desktop_manifest.py', 'credits-adhan.txt',
              'data.json', '_headers', 'proof-basmala.html', 'deploy-dev-files.txt',
              'stage_upload.py', 'hadith-full.json.gz', 'build.json', 'nur-files.json'}
# fill-ui.js was skipped here until 09 Dec: index.html loads it, so every desktop
# and Android package built from this manifest was missing it. It is an app file.
SKIP_PREFIXES = ('check_', 'build_', 'patch_', 'diag')
SKIP_SUFFIXES = ('.py', '.pyc')


def keep(rel, name):
    if name in SKIP_NAMES or name.startswith('.') or name.endswith(SKIP_SUFFIXES):
        return False
    if name.startswith(SKIP_PREFIXES):
        return False
    if rel == 'data/hadith-full.json.gz':
        return False
    return True


STAMP_LINE = re.compile(rb'(<meta name="build" content=")[^"]*(")')
STAMP_RULE = ('index.html: the value of <meta name="build" content="..."> is replaced by the literal '
              'BUILD before the byte length and sha256 are taken, because deploy.sh rewrites the '
              'stamp into that line at cut time. Every other byte of every file, index.html '
              'included, is hashed as served. To check a package, apply the same replacement to '
              'the served index.html and compare; do not skip the file.')


def normalise(rel, data):
    """The stamp is rewritten by every cut, so it cannot be part of the hash: a manifest written
    before a cut would disagree with the site on one file for ever. Normalising keeps index.html
    verified - the other 69,000 bytes still have to match - instead of exempting it."""
    if rel == 'index.html':
        return STAMP_LINE.sub(rb'\1BUILD\2', data)
    return data


def build(root):
    files = []
    for base, dirs, names in os.walk(root):
        dirs[:] = sorted(d for d in dirs if d not in SKIP_DIRS)
        for n in sorted(names):
            p = os.path.join(base, n)
            rel = os.path.relpath(p, root).replace(os.sep, '/')
            if not keep(rel, n):
                continue
            data = normalise(rel, open(p, 'rb').read())
            files.append({'path': rel, 'bytes': len(data),
                          'sha256': hashlib.sha256(data).hexdigest()})
    files.sort(key=lambda f: f['path'])
    return {
        'product': 'Nur',
        'slug': 'nur',
        'files': files,
        'count': len(files),
        'bytes': sum(f['bytes'] for f in files),
        'note': ('generated from the built bundle by desktop_manifest.py; the fetcher '
                 'refuses any file whose length or sha256 differs'),
        'normalisation': STAMP_RULE,
    }


def main():
    if sys.argv[1] == '--build-json':
        # python3 desktop_manifest.py --build-json <manifest.json> <out> <stamp> <build> <branch>
        man = json.load(open(sys.argv[2], encoding='utf-8'))
        out, stamp, build_hash, branch = sys.argv[3], sys.argv[4], sys.argv[5], sys.argv[6]
        # optional 7th argument: this build's immutable address. build.json is uploaded
        # inside the snapshot and cannot name its own address (it does not exist until the
        # upload finishes), so deploy.sh uploads a second tree whose only change is this
        # field. build.json is excluded from the manifest above, so the address it names
        # and the alias serve identical app files.
        deploy_url = sys.argv[7].strip() if len(sys.argv) > 7 else ''
        digest = hashlib.sha256()
        for f in sorted(man['files'], key=lambda x: x['path']):
            digest.update(('%s\0%d\0%s\n' % (f['path'], f['bytes'], f['sha256'])).encode('utf-8'))
        doc = {
            'product': man['product'],
            'slug': man['slug'],
            'stamp': stamp,
            'build': build_hash,
            'branch': branch,
            'deployed_at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
            'files': man['count'],
            'bytes': man['bytes'],
            'digest': digest.hexdigest(),
            'digest_recipe': ("sha256 over each file as 'path\\0bytes\\0sha256\\n', "
                              "sorted by path, UTF-8"),
            'manifest_path': 'nur-desktop/nur-files.json',
        }
        if deploy_url.startswith('https://'):
            doc['deployment_url'] = deploy_url
            doc['deployment_url_note'] = (
                'immutable address of this build; build.json is not part of the desktop '
                'manifest, so this address and the branch alias serve identical app files')
        elif deploy_url:
            print('build.json: refusing a non-URL deployment address: %r' % deploy_url)
        json.dump(doc, open(out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print('build.json: %s %s %s files %s bytes digest %s'
              % (doc['stamp'], doc['build'], doc['files'], doc['bytes'], doc['digest'][:16]))
        return 0
    if sys.argv[1] == '--check':
        committed = json.load(open(sys.argv[2], encoding='utf-8'))
        fresh = json.load(open(sys.argv[3], encoding='utf-8'))
        old = {f['path']: f for f in committed.get('files', [])}
        new = {f['path']: f for f in fresh.get('files', [])}
        added = sorted(set(new) - set(old))
        removed = sorted(set(old) - set(new))
        changed = sorted(k for k in set(old) & set(new)
                         if (old[k]['sha256'], old[k]['bytes']) != (new[k]['sha256'], new[k]['bytes']))
        if not (added or removed or changed):
            print('desktop manifest: in sync (%d files, %d bytes)'
                  % (fresh['count'], fresh['bytes']))
            return 0
        print('desktop manifest: THE SITE HAS MOVED AHEAD OF THE COMMITTED MANIFEST')
        for label, items in (('added', added), ('removed', removed), ('changed', changed)):
            if items:
                print('  %s (%d): %s%s' % (label, len(items), ', '.join(items[:8]),
                                           ' ...' if len(items) > 8 else ''))
        print('  committed: %d files, %d bytes' % (committed.get('count', -1), committed.get('bytes', -1)))
        print('  this tree: %d files, %d bytes' % (fresh['count'], fresh['bytes']))
        print('  fix: commit %s to aethongroup/aethon-desktop as nur-desktop/nur-files.json'
              % sys.argv[3])
        return 1

    root, out = sys.argv[1], sys.argv[2]
    man = build(root)
    json.dump(man, open(out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('desktop manifest: %d files, %d bytes (%.1f MiB) -> %s'
          % (man['count'], man['bytes'], man['bytes'] / 1048576, out))
    return 0


if __name__ == '__main__':
    sys.exit(main())
