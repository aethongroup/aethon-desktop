#!/usr/bin/env python3
"""android-identity.py - the document an Android APK carries about the build it IS.

Why. A release can name the commit its TAG points at and still say nothing about the commit the binary
was built from. tools/release/verify-release-exact.sh could read datum-tv-android-v1.0.10's tag commit
and then had to answer "COULD NOT LOOK: the asset carries no assets/build-identity.json" - two
instruments, only one of them present. Nine of the fleet's sixteen Android families carry the document;
seven did not.

TWO CONDITIONS, AND BOTH ARE TESTS IN THIS FILE.

1. Written BEFORE the packaging step and read back OUT OF THE SIGNED APK. A file sitting in app/assets
   that never made it into the APK looks exactly like one that did, until somebody unpacks the artefact.
   The self-test builds an APK that does NOT contain the document while the tree does, and requires the
   verify to refuse it.

2. It carries the commit the BINARY was built from, not the commit the tag points at. Those are the same
   value on a good day and different values on exactly the days this matters. The self-test offers a
   document whose commit is the tag's while the run built another, and requires the refusal to name both.

USAGE
  android-identity.py write  --product datum-tv --version 1.0.11 --commit <40hex> --build <build id> --assets DIR
  android-identity.py verify --apk PATH --expect-commit <40hex> [--expect-version V] [--product P]
  android-identity.py --self-test

EXIT: 0 written / verified; 1 the document disagrees with what was asked for; 3 nothing could be read.
"""
import argparse, json, os, re, sys, tempfile, zipfile

# THE ONE PATH THE FLEET RULED. tools/release/APK-IDENTITY-SCHEMA.md (2026-12-18) says every Android APK carries
# assets/version.json and lists assets/build-identity.json among the paths a reader accepts only to tell "this lane
# wrote the facts somewhere else" from "this lane wrote no facts". This tool wrote the second path, which is the drift
# the schema exists to stop; measured 2026-12-31 by counting both paths across sixteen published APKs.
DOC = 'assets/version.json'
SHA = re.compile(r'^[0-9a-f]{40}$')
VERSIONISH = re.compile(r'^v?\d+(\.\d+)+$')

def fail(code, msg):
    print(('FAIL: ' if code == 1 else 'COULD-NOT-RUN: ') + msg, file=sys.stderr)
    sys.exit(code)

def cmd_write(a):
    if not SHA.match(a.commit or ''):
        fail(3, 'the commit %r is not a full 40-character lowercase hex sha. A short sha is a name a '
                'checkout can move under, and a document naming one is not a document about a tree' % (a.commit,))
    if not (a.build or '').strip():
        fail(3, 'no build id was given, and a document that names no build looks measured without being it')
    if VERSIONISH.match(a.build.strip()):
        fail(3, 'the build %r is a version, not a build id; writing it would compare a version against a '
                'build forever' % a.build)
    if not os.path.isdir(a.assets):
        fail(3, 'the assets directory %s does not exist, so nothing was written' % a.assets)
    doc = {
        'product': a.product,
        'version': a.version,
        'build': a.build.strip(),
        'commit': a.commit,
        'pageStamp': a.page_stamp or None,
        'writtenBy': 'tools/release/android-identity.py',
        'cutAt': a.cut_at,
    }
    out = os.path.join(a.assets, 'version.json')
    # MERGED, NOT REPLACED. Other lanes already write facts into this document - the package's versionName and
    # versionCode, the payload id, the page label - and overwriting it would delete work that is checked elsewhere.
    # The five schema fields this tool owns are set; everything else in the file is carried through untouched.
    merged = {}
    if os.path.exists(out):
        try:
            with open(out, encoding='utf-8') as f:
                merged = json.load(f)
        except (ValueError, OSError):
            merged = {}
    merged.update(doc)
    with open(out, 'w', encoding='utf-8') as f:
        json.dump(merged, f, indent=1, sort_keys=True)
        f.write('\n')
    print('wrote %s: version %s, build %s, commit %s (fields this tool does not own were kept: %s)'
          % (out, doc['version'], doc['build'], doc['commit'],
             ', '.join(sorted(k for k in merged if k not in doc)) or 'none'))
    return 0

def read_doc(apk):
    try:
        with zipfile.ZipFile(apk) as z:
            names = z.namelist()
            if DOC not in names:
                fail(3, '%s carries no %s, so nothing in its bytes says which tree built it. A document in the '
                        'source tree that never reached the package is the same as no document' % (apk, DOC))
            raw = z.read(DOC)
    except FileNotFoundError:
        fail(3, '%s does not exist' % apk)
    except zipfile.BadZipFile:
        fail(3, '%s is not a zip, so it is not an APK this can read' % apk)
    try:
        return json.loads(raw.decode('utf-8'))
    except Exception as e:
        fail(3, '%s inside %s is not JSON (%s), so the build it claims was not read' % (DOC, apk, e))

def cmd_verify(a):
    doc = read_doc(a.apk)
    got = str(doc.get('commit') or '')
    if not got:
        fail(3, '%s in %s names no commit, so the tree this binary was built from was not measured' % (DOC, a.apk))
    if a.expect_commit and got != a.expect_commit:
        fail(1, 'the APK was built from %s and this run built %s. The tag may point at either; the document says '
                'which binary this is' % (got, a.expect_commit))
    if a.expect_version and str(doc.get('version') or '') != a.expect_version:
        fail(1, 'the APK says version %s and this cut is %s' % (doc.get('version'), a.expect_version))
    if a.product and str(doc.get('product') or '') != a.product:
        fail(1, 'the APK says product %s and this cut is %s' % (doc.get('product'), a.product))
    if not str(doc.get('build') or '').strip():
        fail(1, 'the APK names no build id, so what it packages was not measured')
    if not str(doc.get('version') or '').strip():
        fail(1, 'the APK names no version, so the document cannot be matched to the release it belongs to')
    print('OK: %s carries %s - version %s, build %s, commit %s' % (a.apk, DOC, doc.get('version'), doc.get('build'), got))
    return 0

def self_test():
    good = 'a' * 40
    other = 'b' * 40
    bad = 0
    ran = 0
    T = tempfile.mkdtemp()

    def apk(path, doc=None, extra=None):
        with zipfile.ZipFile(path, 'w') as z:
            z.writestr('AndroidManifest.xml', b'x')
            if doc is not None:
                z.writestr(DOC, json.dumps(doc).encode())
            for k, v in (extra or {}).items():
                z.writestr(k, v)

    def case(name, fn, want_code, want_text):
        nonlocal bad, ran
        ran += 1
        import contextlib, io
        out, err = io.StringIO(), io.StringIO()
        code = 0
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            try:
                fn()
            except SystemExit as e:
                code = e.code if isinstance(e.code, int) else 1
        text = out.getvalue() + err.getvalue()
        if code == want_code and want_text in text:
            print('PASS self-test: ' + name)
        else:
            bad += 1
            print('FAIL self-test: %s -> exit %s, text %r' % (name, code, text.strip()[:160]))

    # 1. the happy path: written, then read back out of the package
    assets = os.path.join(T, 'assets'); os.makedirs(assets, exist_ok=True)
    def write_ok():
        cmd_write(argparse.Namespace(product='datum-tv', version='1.0.11', commit=good, build='vabc1234',
                                      assets=assets, page_stamp=None, cut_at='2026-12-31T00:00:00Z'))
    case('a document is written from a real commit and a real build id', write_ok, 0, 'wrote ')
    doc = json.load(open(os.path.join(assets, 'version.json')))
    good_apk = os.path.join(T, 'good.apk'); apk(good_apk, doc)
    case('the same document read back out of the APK verifies',
         lambda: cmd_verify(argparse.Namespace(apk=good_apk, expect_commit=good, expect_version='1.0.11', product='datum-tv')),
         0, 'OK: ')

    # 1b. THE DOCUMENT IS SHARED, SO IT IS MERGED. Other lanes write the package's versionName/versionCode and the
    #     payload id into this same file; a writer that replaced it would delete facts that are checked elsewhere.
    shared = os.path.join(T, 'shared'); os.makedirs(shared, exist_ok=True)
    with open(os.path.join(shared, 'version.json'), 'w') as f:
        json.dump({'product': 'x', 'version': '1.0.10', 'versionCode': 10010, 'payload': 'vp5eb27da',
                   'pageTag': 'x-1.0.10'}, f)
    cmd_write(argparse.Namespace(product='x', version='1.0.11', commit=good, build='vabc1234',
                                 assets=shared, page_stamp=None, cut_at='t'))
    kept = json.load(open(os.path.join(shared, 'version.json')))
    case('writing the identity into an existing version.json keeps the fields this tool does not own',
         lambda: (_ for _ in ()).throw(SystemExit(0)) if kept.get('versionCode') == 10010 and kept.get('payload') == 'vp5eb27da'
                 and kept.get('pageTag') == 'x-1.0.10' and kept.get('build') == 'vabc1234' and kept.get('version') == '1.0.11'
                 else (_ for _ in ()).throw(SystemExit(9)), 0, '')

    # 2. THE FIRST TRAP: in the tree, not in the package.
    empty_apk = os.path.join(T, 'empty.apk'); apk(empty_apk, None)
    case('a document in the tree that never reached the APK is refused, not assumed',
         lambda: cmd_verify(argparse.Namespace(apk=empty_apk, expect_commit=good, expect_version=None, product=None)),
         3, 'carries no assets/version.json')

    # 3. THE SECOND TRAP: the tag's commit offered as the build's.
    tagdoc = dict(doc); tagdoc['commit'] = other
    tag_apk = os.path.join(T, 'tag.apk'); apk(tag_apk, tagdoc)
    case('a document naming the tag\'s commit while the run built another is refused, naming both',
         lambda: cmd_verify(argparse.Namespace(apk=tag_apk, expect_commit=good, expect_version=None, product=None)),
         1, 'was built from ' + other + ' and this run built ' + good)

    # 4. a version offered as a build id
    def write_version_as_build():
        cmd_write(argparse.Namespace(product='x', version='1.0.11', commit=good, build='1.0.11',
                                     assets=assets, page_stamp=None, cut_at='t'))
    case('a version offered as a build id is refused, by name', write_version_as_build, 3, 'is a version, not a build id')

    # 5. a short sha
    def write_short():
        cmd_write(argparse.Namespace(product='x', version='1.0.11', commit='abc1234', build='vabc1234',
                                     assets=assets, page_stamp=None, cut_at='t'))
    case('a short sha is refused, by name', write_short, 3, 'not a full 40-character lowercase hex sha')

    # 6. a document with no build id
    nobuild = dict(doc); nobuild['build'] = ''
    nb_apk = os.path.join(T, 'nb.apk'); apk(nb_apk, nobuild)
    case('an APK whose document names no build id is refused',
         lambda: cmd_verify(argparse.Namespace(apk=nb_apk, expect_commit=good, expect_version=None, product=None)),
         1, 'names no build id')

    # 7. a document with no version
    nover = dict(doc); nover['version'] = ''
    nv_apk = os.path.join(T, 'nv.apk'); apk(nv_apk, nover)
    case('an APK whose document names no version is refused',
         lambda: cmd_verify(argparse.Namespace(apk=nv_apk, expect_commit=good, expect_version=None, product=None)),
         1, 'names no version')

    print('android-identity self-test: %d cases, %d passed, %d failed' % (ran, ran - bad, bad))
    return 0 if bad == 0 else 1

def main():
    if '--self-test' in sys.argv[1:]:
        return self_test()
    p = argparse.ArgumentParser()
    sub = p.add_subparsers(dest='cmd', required=True)
    w = sub.add_parser('write')
    for f in ('--product', '--version', '--commit', '--build', '--assets', '--page-stamp', '--cut-at'):
        w.add_argument(f, default=None)
    v = sub.add_parser('verify')
    for f in ('--apk', '--expect-commit', '--expect-version', '--product'):
        v.add_argument(f, default=None)
    a = p.parse_args()
    if a.cmd == 'write':
        return cmd_write(a)
    return cmd_verify(a)

if __name__ == '__main__':
    sys.exit(main())
