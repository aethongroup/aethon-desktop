#!/usr/bin/env python3
"""The identity document inside a package has to answer "which package, built from which tree" by itself.

Measured 2026-12-14, from the APK published as cortex-android-v5.16.25: its assets/version.json carried
the SITE's identity - product, build, version, source_commit, server, id_def - and nothing naming the
package's own versionName or versionCode. Somebody holding the APK could say which tree the web layer came
from and could not say which build of the app it was installed as. That is the question an update, a bug
report and a support call all start with.

Two facts, and the build is the only place both are known: the site's document is copied into assets by the
build, and the package's numbers come from the same build.gradle the build compiles. This tool merges the
second into the first at assembly time (`write`), and reads the result back out of the finished APK
(`check`), where the manifest is a second opinion on the same numbers.

TWO VERSIONS, AND EACH ONE SAYS WHOSE IT IS. The first shape put the site's 5.161.0 under `version` beside
the package's 5.87.2 under package.versionName, and two fields that both read as "the version" carrying
numbers nineteen minor versions apart is a bug waiting for a reader. So:

    build          the web build id                     (the site's tree)
    site_version   the version the site publishes       (the site's)
    package.version       the app's own version         (the package's)
    package.versionCode   the code Android compares     (the package's)

The site's own keys are otherwise left exactly as they are, and `write` accepts the old `version` key and
the old package.versionName and rewrites them under the new names, so a document made before the rename
still reads. `check` accepts both shapes for the same reason: there is one artifact in the world carrying
the old one and it must not become unreadable.

Usage:
  tools/release/package-identity.py write --assets DIR --name com.example.app \
      --version-name 1.2.3 --version-code 10203 [--edition plain] [--replace]
  tools/release/package-identity.py check --apk FILE [--badging FILE]
  tools/release/package-identity.py --self-test
Exit: 0 the document says what it should, 1 refused or wrong, 3 could not measure.
"""
import argparse, json, os, re, shutil, subprocess, sys, tempfile, zipfile

DOC = 'version.json'
BLOCK = 'package'


def fail(msg, code=1):
    print(msg)
    sys.exit(code)


def usable(v):
    return isinstance(v, str) and v.strip() and v.strip().lower() not in ('null', 'undefined', 'none')


def site_version_of(doc):
    """The site's version, under the name it has now or the name it had before the rename."""
    for k in ('site_version', 'version'):
        if usable(doc.get(k)):
            return doc[k].strip(), k
    return '', None


def package_version_of(pkg):
    """The app's own version, under the name it has now or the name it had before the rename."""
    if not isinstance(pkg, dict):
        return '', None
    for k in ('version', 'versionName'):
        if usable(pkg.get(k)):
            return pkg[k].strip(), k
    return '', None


def identity_line(doc, source):
    pkg = doc.get(BLOCK) if isinstance(doc.get(BLOCK), dict) else {}
    sv, _ = site_version_of(doc)
    pv, _ = package_version_of(pkg)
    commit = (doc.get('source_commit') or '')[:8] or 'none'
    return ('packaged identity: %s = package %s %s (%s)%s, web build %s, site version %s, source_commit %s'
            % (source, pkg.get('name') or 'none', pv or 'none',
               pkg.get('versionCode') if pkg.get('versionCode') is not None else 'none',
               (' ' + pkg['edition']) if usable(pkg.get('edition')) else '',
               doc.get('build') or 'none', sv or 'none', commit))


# ---------------------------------------------------------------- write

def cmd_write(a):
    path = os.path.join(a.assets, DOC)
    # >>> refusal: no-version-json
    if not os.path.isfile(path):
        fail('FAIL: %s carries no %s, so this build has no identity document to complete and the package '
             'would say nothing about the tree it came from' % (a.assets, DOC))
    # <<< refusal: no-version-json
    try:
        doc = json.load(open(path, encoding='utf-8'))
    except Exception as e:
        fail('FAIL: %s is not readable JSON (%s), so what the package would say about itself is unknown' % (path, e))
    # >>> refusal: not-an-object
    if not isinstance(doc, dict):
        fail('FAIL: %s holds a %s, not an object, so there is nowhere in it to put the package identity'
             % (path, type(doc).__name__))
    # <<< refusal: not-an-object
    # >>> refusal: write-no-build
    if not usable(doc.get('build')):
        fail('FAIL: %s names no build, so a reader of this package could not say which tree it was assembled '
             'from and the identity would be half a fact' % path)
    # <<< refusal: write-no-build
    site_version, site_key = site_version_of(doc)
    # >>> refusal: write-no-site-version
    if not site_version:
        fail('FAIL: %s names no version beside its build, so the package would carry a build id and no version '
             'for anything to compare against' % path)
    # <<< refusal: write-no-site-version
    # >>> refusal: write-no-package-name
    if not usable(a.name):
        fail('FAIL: --name is empty, so the document would not say which package it describes and the answer '
             'to "which package is this" would still need aapt')
    # <<< refusal: write-no-package-name
    # >>> refusal: write-no-package-version-name
    if not usable(a.version_name):
        fail('FAIL: --version-name is empty, so the document would carry the package id and not the version a '
             'person reads on the update screen')
    # <<< refusal: write-no-package-version-name
    vci = None
    if re.fullmatch(r'[1-9][0-9]*', str(a.version_code).strip()):
        vci = int(str(a.version_code).strip())
    # >>> refusal: bad-package-version-code
    if vci is None:
        fail('FAIL: --version-code %r is not a positive integer, so the document would carry a code no package '
             'manager could compare and Android would refuse to install over anything' % (a.version_code,))
    # <<< refusal: bad-package-version-code
    block = {'name': a.name.strip(), 'version': a.version_name.strip(), 'versionCode': vci}
    if usable(a.edition):
        block['edition'] = a.edition.strip()
    prev = doc.get(BLOCK)
    prev_version, _ = package_version_of(prev)
    # >>> refusal: disagreeing-block
    if isinstance(prev, dict) and not a.replace:
        if (prev.get('name'), prev_version, prev.get('versionCode')) != \
           (block['name'], block['version'], block['versionCode']):
            fail('FAIL: %s already names package %s %s (%s) and this build is %s %s (%s). Two identities in one '
                 'document is how a stale copy outlives the build that wrote it; pass --replace if this build is '
                 'the one that should win' % (path, prev.get('name'), prev_version, prev.get('versionCode'),
                                               block['name'], block['version'], block['versionCode']))
    # <<< refusal: disagreeing-block
    # The rename: the site's version gets the name that says whose it is, and the old key goes, so a reader
    # can never find two answers to "the version" in one document.
    if site_key == 'version':
        del doc['version']
    doc['site_version'] = site_version
    doc[BLOCK] = block
    with open(path, 'w', encoding='utf-8') as f:
        f.write(json.dumps(doc, indent=2) + '\n')
    print(identity_line(doc, path))
    return 0


# ---------------------------------------------------------------- check

def doc_from_apk(apk):
    # >>> refusal: not-a-zip
    try:
        zf = zipfile.ZipFile(apk)
    except Exception as e:
        fail('FAIL: %s could not be opened as a package (%s), so nothing here read its identity' % (apk, e))
    # <<< refusal: not-a-zip
    names = [n for n in zf.namelist() if n.startswith('assets/') and n.rsplit('/', 1)[-1] == DOC]
    if 'assets/%s' % DOC in names:
        names = ['assets/%s' % DOC]
    # >>> refusal: check-no-document
    if not names:
        fail('FAIL: %s carries no assets/%s, so it cannot say which tree it was built from - the document that '
             'answers this question is not in the package at all' % (apk, DOC))
    # <<< refusal: check-no-document
    doc, used = None, names[0]
    for n in names:
        try:
            d = json.loads(zf.read(n).decode('utf-8', 'replace'))
        except Exception:
            continue
        if isinstance(d, dict):
            doc, used = d, n
            break
    # >>> refusal: check-unreadable
    if doc is None:
        fail('FAIL: %s carries %s and it is not readable JSON, so its identity was not measured' % (apk, names[0]))
    # <<< refusal: check-unreadable
    return used, doc


def cmd_check(a):
    used, doc = doc_from_apk(a.apk)
    pkg = doc.get(BLOCK)
    package_version, _ = package_version_of(pkg)
    # >>> refusal: check-no-package-block
    if not package_version or pkg.get('versionCode') in (None, ''):
        fail('FAIL: %s carries %s with no package block naming the package\'s own version and versionCode, so '
             'the document answers "which web build" and not "which package". Its build is %s and its site '
             'version is %s - the package\'s own numbers are not in it'
             % (a.apk, used, doc.get('build') or 'none', site_version_of(doc)[0] or 'none'))
    # <<< refusal: check-no-package-block
    # >>> refusal: check-no-build
    if not usable(doc.get('build')):
        fail('FAIL: %s names package %s %s (%s) and no web build, so which tree it was assembled from is still '
             'unanswered' % (a.apk, pkg.get('name'), package_version, pkg.get('versionCode')))
    # <<< refusal: check-no-build
    site_version, _ = site_version_of(doc)
    # >>> refusal: check-no-site-version
    if not site_version:
        fail('FAIL: %s names package %s %s (%s) and no site_version, so what the package is in step with is '
             'unknown' % (a.apk, pkg.get('name'), package_version, pkg.get('versionCode')))
    # <<< refusal: check-no-site-version
    if a.badging:
        try:
            txt = open(a.badging, encoding='utf-8', errors='replace').read()
        except Exception as e:
            fail('FAIL: the manifest dump at %s could not be read (%s), so the document was not compared with '
                 'the manifest it ships beside' % (a.badging, e), 3)
        mn = re.search(r"versionName='([^']*)'", txt)
        mc = re.search(r"versionCode='([^']*)'", txt)
        # >>> refusal: badging-unreadable
        if not mn or not mc:
            fail('COULD-NOT-MEASURE: %s carries no versionName/versionCode line, so whether the document agrees '
                 'with the manifest was not measured' % a.badging, 3)
        # <<< refusal: badging-unreadable
        # >>> refusal: badging-disagrees
        if package_version != mn.group(1) or str(pkg.get('versionCode')) != mc.group(1):
            fail('FAIL: the manifest says versionName %s versionCode %s and the document says %s %s, so one of '
                 'them is describing a different package than the other' %
                 (mn.group(1), mc.group(1), package_version, pkg.get('versionCode')))
        # <<< refusal: badging-disagrees
    print(identity_line(doc, a.apk))
    if a.badging:
        print('   and the manifest says the same: versionName %s versionCode %s' % (mn.group(1), mc.group(1)))
    return 0


# ---------------------------------------------------------------- self-test

SITE_DOC = {
    'product': 'cortex', 'build': 'v1c5d0f4', 'site_version': '5.161.0', 'server': 'v8b4096e',
    'id_def': 3, 'source_commit': '1807abe900c1ba70b6814c211208020293a53d73',
}
# The shape the one artifact in the world carries: the site's version under `version`, the app's under
# package.versionName. Both still have to read.
LEGACY_DOC = {
    'product': 'cortex', 'build': 'v1c5d0f4', 'version': '5.161.0', 'server': 'v8b4096e',
    'id_def': 3, 'source_commit': '1807abe900c1ba70b6814c211208020293a53d73',
}
GOOD_BADGING = "package: name='com.example.app' versionCode='10203' versionName='1.2.3'\n"


def _assets(tmp, doc):
    d = tempfile.mkdtemp(dir=tmp)
    with open(os.path.join(d, DOC), 'w', encoding='utf-8') as f:
        f.write(doc if isinstance(doc, str) else json.dumps(doc, indent=2))
    return d


def _apk(tmp, doc):
    p = os.path.join(tempfile.mkdtemp(dir=tmp), 'x.apk')
    with zipfile.ZipFile(p, 'w') as z:
        if doc is not None:
            z.writestr('assets/%s' % DOC, doc if isinstance(doc, str) else json.dumps(doc))
        z.writestr('assets/index.html', '<html></html>')
    return p


def _run(argv):
    r = subprocess.run([sys.executable, os.path.abspath(__file__)] + argv, capture_output=True, text=True)
    return r.returncode, (r.stdout + r.stderr)


def _expect(argv, want_rc, want_text):
    rc, out = _run(argv)
    first = out.strip().splitlines()[0] if out.strip() else 'no output'
    if rc != want_rc:
        return False, 'exited %s, wanted %s: %s' % (rc, want_rc, first)
    if want_text not in out:
        return False, 'exited %s and never said %r: %s' % (rc, want_text, first)
    return True, first


def _write_args(assets, **kw):
    a = ['write', '--assets', assets, '--name', kw.pop('name', 'com.example.app'),
         '--version-name', kw.pop('version_name', '1.2.3'), '--version-code', kw.pop('version_code', '10203')]
    for k, v in kw.items():
        flag = '--' + k.replace('_', '-')
        a += [flag] if v is True else [flag, str(v)]
    return a


def _clean_write(tmp):
    d = _assets(tmp, SITE_DOC)
    rc, out = _run(_write_args(d, edition='plain'))
    if rc != 0:
        return False, 'exited %s: %s' % (rc, out.strip())
    doc = json.load(open(os.path.join(d, DOC)))
    for k in ('build', 'site_version', 'source_commit', 'id_def', 'server', 'product'):
        if doc.get(k) != SITE_DOC.get(k):
            return False, 'writing the package block changed the site\'s own %s (now %r)' % (k, doc.get(k))
    if (doc.get(BLOCK) or {}).get('version') != '1.2.3' or (doc.get(BLOCK) or {}).get('versionCode') != 10203:
        return False, 'the block it wrote is %r' % (doc.get(BLOCK),)
    if '= package com.example.app 1.2.3 (10203) plain, web build v1c5d0f4, site version 5.161.0' not in out:
        return False, 'it wrote the block and its line does not say it: %s' % out.strip()
    return True, out.strip().splitlines()[0]


def _rename(tmp):
    """The old shape is rewritten under the new names, and no `version` is left behind to be misread."""
    d = _assets(tmp, LEGACY_DOC)
    rc, out = _run(_write_args(d))
    if rc != 0:
        return False, 'exited %s: %s' % (rc, out.strip())
    doc = json.load(open(os.path.join(d, DOC)))
    if 'version' in doc:
        return False, 'it left the old top-level version key in place beside site_version'
    if doc.get('site_version') != '5.161.0':
        return False, 'it did not carry the site version across the rename: %r' % (doc.get('site_version'),)
    if (doc.get(BLOCK) or {}).get('version') != '1.2.3' or 'versionName' in (doc.get(BLOCK) or {}):
        return False, 'the package block still uses the old name: %r' % (doc.get(BLOCK),)
    return True, out.strip().splitlines()[0]


def _replace(tmp):
    d = _assets(tmp, SITE_DOC)
    _run(_write_args(d))
    rc, out = _run(_write_args(d, version_name='1.2.4', version_code='10204', replace=True))
    if rc != 0:
        return False, 'with --replace it exited %s: %s' % (rc, out.strip())
    doc = json.load(open(os.path.join(d, DOC)))
    if (doc.get(BLOCK) or {}).get('versionCode') != 10204:
        return False, 'it did not replace the block: %r' % (doc.get(BLOCK),)
    return True, out.strip().splitlines()[0]


def _check_good(tmp):
    d = _assets(tmp, SITE_DOC)
    _run(_write_args(d))
    p = _apk(tmp, json.load(open(os.path.join(d, DOC))))
    b = os.path.join(tempfile.mkdtemp(dir=tmp), 'badging.txt')
    open(b, 'w').write(GOOD_BADGING)
    rc, out = _run(['check', '--apk', p, '--badging', b])
    if rc != 0:
        return False, 'exited %s: %s' % (rc, out.strip())
    if 'packaged identity: ' not in out or 'web build v1c5d0f4' not in out or 'and the manifest says the same' not in out:
        return False, 'the line does not answer both questions: %s' % out.strip()
    return True, out.strip().splitlines()[0]


def _check_legacy(tmp):
    """The one artifact in the world carries the old shape, and it must still read."""
    p = _apk(tmp, dict(LEGACY_DOC, package={'name': 'com.example.app', 'versionName': '1.2.3', 'versionCode': 10203}))
    rc, out = _run(['check', '--apk', p])
    if rc != 0:
        return False, 'a package made before the rename exited %s: %s' % (rc, out.strip())
    if 'site version 5.161.0' not in out or 'package com.example.app 1.2.3 (10203)' not in out:
        return False, 'it read the old shape and its line does not name both: %s' % out.strip()
    return True, out.strip().splitlines()[0]


def cases(tmp):
    """Every case, and the refusal each one proves. A case with no refusal is a pass case."""
    good = lambda: _assets(tmp, SITE_DOC)
    good_apk = lambda: _apk(tmp, dict(SITE_DOC, package={'name': 'com.example.app', 'version': '1.2.3', 'versionCode': 10203}))
    badging = lambda text: (lambda p: (open(p, 'w').write(text), p)[1])(os.path.join(tempfile.mkdtemp(dir=tmp), 'b.txt'))
    return [
        ('a clean write adds the package and leaves the site alone', None, lambda: _clean_write(tmp)),
        ('the old shape is renamed, not left beside the new one', None, lambda: _rename(tmp)),
        ('--replace lets this build win', None, lambda: _replace(tmp)),
        ('a finished package answers both questions', None, lambda: _check_good(tmp)),
        ('a package made before the rename still reads', None, lambda: _check_legacy(tmp)),
        ('a build with no version.json is refused', 'no-version-json',
         lambda: _expect(_write_args(tempfile.mkdtemp(dir=tmp)), 1, 'carries no version.json')),
        ('a document holding a list is refused', 'not-an-object',
         lambda: _expect(_write_args(_assets(tmp, [1, 2])), 1, 'not an object')),
        ('a document with no build is refused', 'write-no-build',
         lambda: _expect(_write_args(_assets(tmp, dict(SITE_DOC, build=''))), 1, 'names no build')),
        ('a document with no site version is refused', 'write-no-site-version',
         lambda: _expect(_write_args(_assets(tmp, dict(SITE_DOC, site_version='null'))), 1, 'names no version')),
        ('an empty package name is refused', 'write-no-package-name',
         lambda: _expect(_write_args(good(), name=' '), 1, '--name is empty')),
        ('an empty versionName is refused', 'write-no-package-version-name',
         lambda: _expect(_write_args(good(), version_name=''), 1, '--version-name is empty')),
        ('a versionCode that is not a positive integer is refused', 'bad-package-version-code',
         lambda: _expect(_write_args(good(), version_code='abc'), 1, 'is not a positive integer')),
        ('an existing block that disagrees is refused', 'disagreeing-block',
         lambda: _expect(_write_args(_assets(tmp, dict(SITE_DOC, package={'name': 'com.example.app', 'version': '1.2.2', 'versionCode': 10202}))), 1, 'already names package')),
        ('something that is not a package is refused', 'not-a-zip',
         lambda: _expect(['check', '--apk', (lambda p: (open(p, 'w').write('not a zip'), p)[1])(os.path.join(tempfile.mkdtemp(dir=tmp), 'x.apk'))], 1, 'could not be opened as a package')),
        ('a package with no identity document is refused', 'check-no-document',
         lambda: _expect(['check', '--apk', _apk(tmp, None)], 1, 'carries no assets/version.json')),
        ('a document that is not JSON is refused', 'check-unreadable',
         lambda: _expect(['check', '--apk', _apk(tmp, 'not json at all')], 1, 'not readable JSON')),
        ('a document with no package block is refused', 'check-no-package-block',
         lambda: _expect(['check', '--apk', _apk(tmp, SITE_DOC)], 1, 'no package block')),
        ('a document with a package and no build is refused', 'check-no-build',
         lambda: _expect(['check', '--apk', _apk(tmp, dict(SITE_DOC, build='', package={'name': 'x', 'version': '1.0.0', 'versionCode': 1}))], 1, 'and no web build')),
        ('a document with no site version at all is refused', 'check-no-site-version',
         lambda: _expect(['check', '--apk', _apk(tmp, {'build': 'v1c5d0f4', 'package': {'name': 'x', 'version': '1.0.0', 'versionCode': 1}})], 1, 'and no site_version')),
        ('a manifest that disagrees with the document is refused', 'badging-disagrees',
         lambda: _expect(['check', '--apk', good_apk(), '--badging', badging(GOOD_BADGING.replace("10203", "10202"))], 1, 'one of them is describing a different package')),
        ('a manifest with no version line cannot be measured', 'badging-unreadable',
         lambda: _expect(['check', '--apk', good_apk(), '--badging', badging("package: name='x'\n")], 3, 'COULD-NOT-MEASURE')),
    ]


def strip_refusal(src, rid):
    """Remove one refusal's block from this file's source, so the case that proves it can be seen to fail."""
    begin = '    # >>> refusal: %s\n' % rid
    end = '    # <<< refusal: %s\n' % rid
    if begin not in src or end not in src:
        return None
    i = src.index(begin)
    j = src.index(end, i) + len(end)
    return src[:i] + src[j:]


def self_test():
    tmp = tempfile.mkdtemp()
    fails = 0
    all_cases = cases(tmp)
    by_refusal = {}
    for cid, rid, fn in all_cases:
        if rid:
            by_refusal.setdefault(rid, []).append(cid)
        try:
            ok, note = fn()
        except Exception as e:
            ok, note = False, 'the case itself raised %s: %s' % (type(e).__name__, e)
        print(('PASS: ' if ok else 'FAIL: ') + cid + ('' if ok else ' - ' + str(note)))
        if not ok:
            fails += 1

    src = open(os.path.abspath(__file__), encoding='utf-8').read()
    refusals = re.findall(r'# >>> refusal: (\S+)\n', src)
    for rid in refusals:
        if not by_refusal.get(rid):
            print('FAIL: %s - the refusal has no case, so nothing proves it can fire' % rid)
            fails += 1
            continue
        mutated = strip_refusal(src, rid)
        if mutated is None:
            print('FAIL: %s - the refusal is not in this file as a marked block, so its case cannot be proved' % rid)
            fails += 1
            continue
        d = tempfile.mkdtemp(dir=tmp)
        p = os.path.join(d, 'mutated.py')
        open(p, 'w', encoding='utf-8').write(mutated)
        for cid in by_refusal[rid]:
            r = subprocess.run([sys.executable, p, '--case', cid], capture_output=True, text=True)
            if r.returncode == 0:
                print('FAIL: %s - with the refusal removed, "%s" still passed, so that case proves nothing' % (rid, cid))
                fails += 1
            elif 'the case itself raised' in (r.stdout + r.stderr):
                print('FAIL: %s - with the refusal removed, "%s" raised instead of reporting, so it is not proving '
                      'the refusal' % (rid, cid))
                fails += 1
            else:
                print('PASS: %s - the refusal removed, "%s" went red: %s'
                      % (rid, cid, (r.stdout + r.stderr).strip().splitlines()[0][:150]))

    shutil.rmtree(tmp, ignore_errors=True)
    if fails:
        print('package identity self-test: FAILED (%d)' % fails)
        return 1
    print('package identity self-test: %d cases and %d refusals proved' % (len(all_cases), len(refusals)))
    return 0


def main():
    if '--self-test' in sys.argv[1:]:
        return self_test()
    if '--case' in sys.argv[1:]:
        cid = sys.argv[sys.argv.index('--case') + 1]
        tmp = tempfile.mkdtemp()
        for c, rid, fn in cases(tmp):
            if c == cid:
                try:
                    ok, note = fn()
                except Exception as e:
                    print('the case itself raised %s: %s' % (type(e).__name__, e))
                    return 1
                print(('PASS: ' if ok else 'FAIL: ') + c + ('' if ok else ' - ' + str(note)))
                return 0 if ok else 1
        print('FAIL: no case named %r' % cid)
        return 2
    ap = argparse.ArgumentParser(description='Write and read the package identity inside an app package.')
    sub = ap.add_subparsers(dest='cmd')
    w = sub.add_parser('write')
    w.add_argument('--assets', required=True)
    w.add_argument('--name', required=True)
    w.add_argument('--version-name', required=True)
    w.add_argument('--version-code', required=True)
    w.add_argument('--edition', default='')
    w.add_argument('--replace', action='store_true')
    c = sub.add_parser('check')
    c.add_argument('--apk', required=True)
    c.add_argument('--badging', default='')
    a = ap.parse_args()
    if a.cmd == 'write':
        return cmd_write(a)
    if a.cmd == 'check':
        return cmd_check(a)
    ap.print_help()
    return 2


if __name__ == '__main__':
    sys.exit(main())
