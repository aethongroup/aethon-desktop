#!/usr/bin/env python3
"""Does the APK this build just made declare exactly the permissions this product decided on?

Two lists are compared. One is committed next to the workflows, so the expectation is reviewable in a
diff. The other is read out of the APK's own binary manifest - not the source tree, because they are not
the same file: library manifests are merged in at build time, so an app can ship permissions its own
AndroidManifest.xml never mentions. EON's source declares six and its shipped APK carries eight.

The direction of the failure is deliberate. A permission in the APK that the expected list does not
carry fails: it is a capability the app can now ask for that nobody decided on. A permission in the
expected list that the APK no longer declares is printed as a note, not a failure, because losing one
does not put anything new in front of the user.

Usage: apk-permissions.py --apk FILE --expected FILE [--product NAME] [--source-manifest FILE]
"""
import argparse
import hashlib
import importlib.util
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
PERM_AUDIT = os.path.join(HERE, '..', 'release', 'perm-audit.py')


def load_reader():
    """The binary-manifest reader that already exists in tools/release/perm-audit.py.

    Imported rather than copied: two copies of a binary-XML walker drift, and the copy that drifts is the
    one that reports a permission as absent when the string pool holds it (LUCID 1.9.35 and DUMP).
    """
    spec = importlib.util.spec_from_file_location('perm_audit', PERM_AUDIT)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def read_expected(path):
    perms, source, notes = [], '', []
    for line in open(path, encoding='utf-8'):
        s = line.strip()
        if not s:
            continue
        if s.startswith('#'):
            body = s.lstrip('#').strip()
            low = body.lower()
            if low.startswith('source-of-record:') or low.startswith('source of record:'):
                source = body.split(':', 1)[1].strip()
            elif low.startswith('baseline:') or low.startswith('note:'):
                notes.append(body)
            continue
        perms.append(s)
    return perms, source, notes


def removed_reasons(notes):
    """The baseline's record of a permission that left on purpose.

    A line of the form `# note: removed <permission> <commit> <why>` in the expected list. A
    permission leaving the manifest is only not a failure if somebody wrote down why; without this
    the note below says a permission disappeared and the drift row in the workflow refuses it, which
    is two answers to one fact. Here the reason travels with the list it explains.
    """
    out = {}
    for n in notes:
        body = n[len('note:'):].strip() if n.lower().startswith('note:') else n
        if not body.lower().startswith('removed '):
            continue
        parts = body.split(None, 3)
        if len(parts) < 3:
            continue
        out[parts[1]] = {'commit': parts[2], 'why': parts[3] if len(parts) > 3 else ''}
    return out


def read_apk_perms(path):
    mod = load_reader()
    import zipfile
    with zipfile.ZipFile(path) as z:
        data = z.read('AndroidManifest.xml')
    pkg, perms = None, []
    for name, attrs in mod.axml(data):
        if name == 'manifest':
            pkg = attrs.get('package')
        elif name in ('uses-permission', 'uses-permission-sdk-23'):
            p = attrs.get('name')
            if p:
                perms.append(p)
    return pkg, sorted(set(perms))


def read_source_perms(path):
    import re
    s = open(path, encoding='utf-8').read()
    return sorted(set(re.findall(r'android:name="([^"]*permission\.[A-Za-z_0-9.]*)"', s)))


def short(p):
    return p.split('permission.')[-1] if 'permission.' in p else p


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--apk', required=True)
    ap.add_argument('--expected', required=True)
    ap.add_argument('--product', default='')
    ap.add_argument('--source-manifest', default='')
    a = ap.parse_args()

    expected, source, headnotes = read_expected(a.expected)
    # A short name ('RECORD_AUDIO') would never match the string the manifest carries
    # ('android.permission.RECORD_AUDIO'), and the miss would show up as a permission that
    # disappeared - a note, not a failure. Refuse the list instead of reading it wrong.
    shorts = [p for p in expected if '.' not in p]
    if shorts:
        print('FAIL: %s lists %s, which is not the full name a manifest carries. Every line in the'
              % (a.expected, ', '.join(shorts)))
        print('  expected list must be the permission string as the APK declares it, for example')
        print('  android.permission.RECORD_AUDIO. A short name never matches and would be read as a')
        print('  permission that disappeared, which is a note rather than a failure.')
        print('apk-permissions: %s NOT MEASURED - the expected list carries a short name'
              % (a.product or a.expected))
        return 1
    pkg, declared = read_apk_perms(a.apk)
    size = os.path.getsize(a.apk)
    sha = hashlib.sha256(open(a.apk, 'rb').read()).hexdigest()

    print('=== permissions: %s' % (a.product or a.expected))
    print('  apk: %s' % a.apk)
    print('  apk bytes: %d, sha256 %s' % (size, sha))
    print('  package: %s' % pkg)
    print('  expected list: %s (%d permissions)' % (a.expected, len(expected)))
    print('  source of record: %s' % (source or 'NOT STATED in %s - add a "# source-of-record:" line' % a.expected))
    for n in headnotes:
        print('  note: %s' % n)
    print('  declared in the APK: %d permissions' % len(declared))
    for p in declared:
        print('    %s%s' % (short(p), '' if p in expected else '   <- not in the expected list'))

    if a.source_manifest and os.path.exists(a.source_manifest):
        src = read_source_perms(a.source_manifest)
        merged = [p for p in declared if p not in src]
        print('  the app\'s own manifest declares: %d permissions' % len(src))
        if merged:
            print('  merged in from libraries, not in %s:' % a.source_manifest)
            for p in merged:
                print('    %s' % short(p))
        else:
            print('  nothing in the APK came from a library manifest')
        dropped = [p for p in src if p not in declared]
        if dropped:
            print('  declared in %s and NOT in the APK (the build links a different manifest, or the' % a.source_manifest)
            print('  merge removed it - this is the source tree disagreeing with the artifact):')
            for p in dropped:
                print('    %s' % short(p))

    extra = [p for p in declared if p not in expected]
    gone = [p for p in expected if p not in declared]

    if gone:
        why = removed_reasons(headnotes)
        print('NOTE: %d permission(s) in the expected list are not in this APK. That is not a failure -'
              % len(gone))
        print('      losing a permission does not put a new capability in front of the user - but the')
        print('      expected list is now describing something this build does not ship:')
        unrecorded = []
        for p in gone:
            rec = why.get(p)
            if rec:
                print('    %s - removed on purpose in %s: %s' % (short(p), rec['commit'], rec['why']))
            else:
                unrecorded.append(p)
                print('    %s - NO REASON RECORDED in the expected list. A permission that left without'
                      % short(p))
                print('      a reason is a defect, not a note: say which commit removed it and why, in a')
                print('      `# note: removed <permission> <commit> <why>` line.')
        if unrecorded:
            print('NOTE: %d of those have no recorded reason; the same fact is what the drift row refuses.'
                  % len(unrecorded))
    # One line, always, whatever the verdict. A build whose log lacks it is a build where this guard
    # did not run, which is the one failure the other eight builds cannot catch for each other.
    if extra:
        print('FAIL: %d permission(s) are in the APK and not in the expected list:' % len(extra))
        for p in extra:
            print('    %s' % p)
        print('  either the build grew a capability nobody decided on, or the expected list is out of')
        print('  date. Both are decisions for the product, not for this guard: do not edit the expected')
        print('  list to match the APK without the product saying so.')
        print('apk-permissions: %s %d declared against %d expected -> FAIL (%d extra, %d gone)'
              % (a.product or a.expected, len(declared), len(expected), len(extra), len(gone)))
        return 1
    print('PASS: the APK declares %d permissions, all of them in the expected list (%d listed, %d gone)'
          % (len(declared), len(expected), len(gone)))
    print('apk-permissions: %s %d declared against %d expected -> PASS'
          % (a.product or a.expected, len(declared), len(expected)))
    return 0


if __name__ == '__main__':
    sys.exit(main())
