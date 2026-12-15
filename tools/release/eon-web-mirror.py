"""Make eon-web an exact, regenerable mirror of aethongroup/eon web/public at a pinned commit.

Why this exists: eon-web was a reconstruction, pulled back down from the host by
eon-web-recover.py because nothing in this repository owned the site, and then kept by hand.
By 2026-12-15 it had drifted from its own manifest on eight files (index.html, eon.css, eon.js,
eon-open.js, i18n/ar.js, sw.js, version.json and a second index.html entry), so the tree the i18n
gates graded was not the tree the host serves. A copy that looks like a source and is graded like
one is the hazard: an edit to it reads as a fix and publishes nothing, because aethongroup/eon
owns web/ and owns the deploy.

So the tree is a copy, and this is the only thing that writes it. The manifest records the commit
it came from and a digest per file, and --check fails on any byte that differs, any file that
appears and any file that goes missing.

Usage:
  python3 tools/release/eon-web-mirror.py --source ~/eon --commit 6678800 [--dest eon-web]
  python3 tools/release/eon-web-mirror.py --check [--dest eon-web]
  python3 tools/release/eon-web-mirror.py --self-test

--source is a clone of aethongroup/eon; the commit is resolved there, and its web/public is
extracted with `git archive`, so the bytes come from the commit and not from a working copy.
"""
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tarfile
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DEST = os.path.join(ROOT, 'eon-web')
MANIFEST = os.path.join(ROOT, 'eon-web-manifest.json')
REPO = 'aethongroup/eon'
SUBPATH = 'web/public'
SITE = 'https://aethon-eon.pages.dev'

# Files that are deploy configuration, not content: Cloudflare Pages reads them and never serves
# them, so a byte comparison against the host would be wrong to expect them there. Named here so
# the manifest says which files are in the tree for the deploy and not for a visitor.
UNSERVED = {
    '_headers': 'Pages reads this as response-header config and never serves it as a file',
    '_routes.json': 'Pages reads this as routing config and never serves it as a file',
}


def arg(name, default=None):
    if name in sys.argv:
        return sys.argv[sys.argv.index(name) + 1]
    return default


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def tree_files(dest):
    out = {}
    for base, _dirs, files in os.walk(dest):
        for f in files:
            p = os.path.join(base, f)
            rel = os.path.relpath(p, dest).replace(os.sep, '/')
            out[rel] = open(p, 'rb').read()
    return out


def git(source, *args):
    return subprocess.run(['git', '-C', source] + list(args), capture_output=True, text=True, check=True).stdout


def extract(source, commit):
    """The bytes of <commit>:web/public, from the commit object, never from a working tree."""
    sha = git(source, 'rev-parse', commit + '^{commit}').strip()
    subject = git(source, 'log', '-1', '--format=%s', sha).strip()
    tmp = tempfile.mkdtemp(prefix='eon-web-mirror-')
    archive = subprocess.run(['git', '-C', source, 'archive', '--format=tar', sha, SUBPATH],
                             capture_output=True, check=True).stdout
    with tempfile.NamedTemporaryFile(suffix='.tar', delete=False) as fh:
        fh.write(archive)
        tarpath = fh.name
    with tarfile.open(tarpath) as tf:
        tf.extractall(tmp)
    os.unlink(tarpath)
    return sha, subject, os.path.join(tmp, SUBPATH), tmp


def write_manifest(sha, subject, dest):
    files = tree_files(dest)
    version = {}
    if 'version.json' in files:
        try:
            version = json.loads(files['version.json'].decode('utf-8'))
        except Exception:
            version = {}
    entries = []
    unserved = []
    for path in sorted(files):
        data = files[path]
        entries.append({'path': path, 'bytes': len(data), 'sha256': sha256(data)})
        if path in UNSERVED:
            unserved.append({'path': path, 'why': UNSERVED[path]})
    manifest = {
        'site': SITE,
        'source': {
            'repo': REPO,
            'path': SUBPATH,
            'commit': sha,
            'subject': subject,
            'product': version.get('product'),
            'version': version.get('version'),
            'build': version.get('build'),
        },
        'generated_by': 'tools/release/eon-web-mirror.py --source <clone> --commit <sha>',
        'note': ('eon-web is a copy of %s %s at this commit, not a source: edit %s and re-run the '
                 'mirror. Nothing in this tree is written by hand, and no webfont ships - the served '
                 'stylesheet references none, so eon-web/fonts was a local artifact and is not here.'
                 % (REPO, SUBPATH, REPO)),
        'count': len(entries),
        'bytes': sum(e['bytes'] for e in entries),
        'files': entries,
        'unserved': unserved,
    }
    with open(MANIFEST, 'w', encoding='utf-8') as fh:
        json.dump(manifest, fh, indent=2, ensure_ascii=False)
        fh.write('\n')
    return manifest


def mirror(source, commit, dest):
    sha, subject, extracted, tmp = extract(source, commit)
    try:
        if os.path.isdir(dest):
            shutil.rmtree(dest)
        shutil.copytree(extracted, dest)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    return write_manifest(sha, subject, dest)


# While a self-test runs, every line a check prints is the planted fault it is proving it catches. They are
# prefixed so a reader of a build log cannot take one for a finding: on 15 December a planted "eon.css differs
# from the pinned commit" line was read as a red in this very file, and cost a look.
SELFTEST = False


def plant(text):
    """A line the self-test provoked, marked so it cannot be read as a finding."""
    return ('PASS/planted: ' + text) if SELFTEST else text


def check(dest, manifest_path=MANIFEST):
    if not os.path.exists(manifest_path):
        print(plant('FAIL: no manifest at %s, so there is nothing to check the tree against' % manifest_path))
        return 1
    with open(manifest_path, encoding='utf-8') as fh:
        manifest = json.load(fh)
    want = {f['path']: f for f in manifest['files']}
    have = tree_files(dest)
    bad = []
    for path, f in sorted(want.items()):
        if path not in have:
            bad.append((path, 'is in the manifest and not in the tree'))
        elif len(have[path]) != f['bytes']:
            bad.append((path, 'is %d bytes, the pinned commit has %d' % (len(have[path]), f['bytes'])))
        elif sha256(have[path]) != f['sha256']:
            bad.append((path, 'differs from the pinned commit byte for byte (same length, %d bytes)' % f['bytes']))
    for path in sorted(set(have) - set(want)):
        bad.append((path, 'is in the tree and not in the pinned commit'))
    src = manifest['source']
    pin = '%s %s@%s (%s %s build %s)' % (manifest['count'], src['repo'], src['commit'][:7],
                                         src.get('product'), src.get('version'), src.get('build'))
    if bad:
        print(plant('FAIL: %d file(s) of eon-web are not the pinned commit: %s' % (len(bad), pin)))
        for path, why in bad:
            print(plant('  %-40s %s' % (path, why)))
        return 1
    print('PASS: eon-web is %s byte for byte, %d files, %d bytes' % (pin, manifest['count'], manifest['bytes']))
    return 0


def self_test():
    """Plant the three ways a mirror goes wrong on a fixture and require each to fail."""
    global SELFTEST
    SELFTEST = True
    tmp = tempfile.mkdtemp(prefix='eon-web-mirror-test-')
    src = os.path.join(tmp, 'eon')
    pub = os.path.join(src, SUBPATH)
    os.makedirs(pub)
    open(os.path.join(pub, 'index.html'), 'w').write('<html>one</html>\n')
    open(os.path.join(pub, 'eon.css'), 'w').write('.a{color:red}\n')
    open(os.path.join(pub, '_headers'), 'w').write('/*\n')
    open(os.path.join(pub, 'version.json'), 'w').write('{"product":"eon","version":"9.9.9","build":"abc12345"}\n')
    git(src, 'init', '-q')
    git(src, '-c', 'user.email=t@t', '-c', 'user.name=t', 'add', '-A')
    git(src, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'fixture')
    dest = os.path.join(tmp, 'mirror')
    mpath = os.path.join(tmp, 'manifest.json')
    global MANIFEST, DEST
    real_manifest, real_dest = MANIFEST, DEST
    MANIFEST, DEST = mpath, dest
    try:
        manifest = mirror(src, 'HEAD', dest)
        cases = []

        rc = check(dest, mpath)
        cases.append(('the fixture mirrors and checks clean', rc == 0, 'a clean mirror must pass'))

        p = os.path.join(dest, 'eon.css')
        data = open(p, 'rb').read().replace(b'red', b'RED')
        open(p, 'wb').write(data)
        rc = check(dest, mpath)
        cases.append(('a changed byte of the same length is a finding', rc == 1, 'must not pass on content drift'))
        open(p, 'wb').write(data.replace(b'RED', b'red'))

        open(os.path.join(dest, 'hand-edit.js'), 'w').write('// mine\n')
        rc = check(dest, mpath)
        cases.append(('a file that is not in the commit is a finding', rc == 1, 'must not pass on an extra file'))
        os.unlink(os.path.join(dest, 'hand-edit.js'))

        os.unlink(os.path.join(dest, 'eon.css'))
        rc = check(dest, mpath)
        cases.append(('a missing file is a finding', rc == 1, 'must not pass on a deletion'))
        open(os.path.join(dest, 'eon.css'), 'w').write('.a{color:red}\n')

        pin = manifest['source']
        cases.append(('the pin carries the commit it came from',
                      pin['commit'] == git(src, 'rev-parse', 'HEAD').strip() and pin['build'] == 'abc12345',
                      'a mirror with no commit in it cannot be regenerated'))
        cases.append(('deploy config is named as unserved, not served',
                      [u['path'] for u in manifest['unserved']] == ['_headers'],
                      'a byte check against the host would be wrong to expect _headers there'))

        cases.append(('the check passes again after the fixture is restored', check(dest, mpath) == 0,
                      'a reader that fails everything is as useless as one that passes everything'))

        bad = [c for c in cases if not c[1]]
        for name, ok, why in cases:
            print('%s %s' % ('PASS' if ok else 'FAIL', name))
        if bad:
            print('self-test: %d case(s) did not behave' % len(bad))
            return 1
        print('self-test: %d cases behaved, including three planted faults' % len(cases))
        return 0
    finally:
        MANIFEST, DEST = real_manifest, real_dest
        SELFTEST = False
        shutil.rmtree(tmp, ignore_errors=True)


def main():
    if '--self-test' in sys.argv:
        return self_test()
    dest = arg('--dest', DEST)
    if '--check' in sys.argv:
        return check(dest)
    source = arg('--source')
    commit = arg('--commit')
    if not source or not commit:
        print(__doc__.strip().splitlines()[0])
        print('usage: eon-web-mirror.py --source <clone of %s> --commit <sha> [--dest eon-web]' % REPO)
        print('       eon-web-mirror.py --check | --self-test')
        return 2
    manifest = mirror(source, commit, dest)
    src = manifest['source']
    print('mirrored %s %s@%s into %s: %d files, %d bytes, %s %s build %s'
          % (src['repo'], src['path'], src['commit'][:7], os.path.relpath(dest, ROOT),
             manifest['count'], manifest['bytes'], src['product'], src['version'], src['build']))
    return check(dest)


if __name__ == '__main__':
    sys.exit(main())
