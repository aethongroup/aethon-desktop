#!/usr/bin/env python3
"""Planted cases for split_check.py.

Every fixture here is constructed - no run has drawn a story screen since the split was added, so there
is no dump of one to build from. What the cases pin down is the rule, not the page: a tag on a verse the
package carries is wrong, a verse it does not carry and does not tag is wrong, and a screen with no verse
on it is not measured rather than passed.
"""
# A cp1252 stdout raises UnicodeEncodeError on the Arabic paths and names these tools print, after the
# work is done and before the record is written. Importing the shared guard keeps the run alive and the
# log readable; tools/ci/lint-utf8-stdout.py fails a new tool that prints non-ASCII text without it.
import sys as _sys
for _stream in (_sys.stdout, _sys.stderr):
    try:
        _stream.reconfigure(encoding='utf-8', errors='backslashreplace')
    except Exception:
        pass
import json
import os
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
CHECK = os.path.join(HERE, 'split_check.py')
AR = str.maketrans('0123456789', '\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669')
FAILS = []
CASES = [0]


def apk(tmp, keys, files, stories=None, listing=True, name='app', flat=False, reciter=None):
    import zipfile
    path = os.path.join(tmp, name + '.apk')
    with zipfile.ZipFile(path, 'w') as z:
        if listing:
            z.writestr('assets/www/data/audio-bundled.js',
                       '/* measured on sha256 %s */\nwindow.MK_BUNDLED=%s;\n'
                       % ('a' * 64, json.dumps({'dir': 'Alafasy_64kbps', 'count': len(keys), 'keys': keys})))
        for f in files:
            z.writestr('assets/www/audio/%s%s.mp3' % ('' if flat else 'Alafasy_64kbps/', f), b'\0')
        if reciter:
            z.writestr('assets/www/data/reciters.js',
                       "window.RECITERS=[{dir:'%s',ar:'x'},{dir:'Husary_64kbps',ar:'y'}];" % reciter)
        for name, pairs in (stories or {}).items():
            body = ','.join('{"k":%d,"a":%d,"ar":"x"}' % p for p in pairs)
            z.writestr('assets/www/data/%s' % name, 'window.S=[{"scenes":[{"ayahs":[%s]}]}];' % body)
    return path


def dump(tmp, nodes, name='screen.xml'):
    path = os.path.join(tmp, name)
    with open(path, 'w', encoding='utf-8') as f:
        f.write("<?xml version='1.0' encoding='UTF-8'?>\n<hierarchy rotation=\"0\">\n")
        for t in nodes:
            f.write('  <node index="0" text="%s" resource-id="" class="android.view.View" />\n' % t)
        f.write('</hierarchy>\n')
    return path


def ref(k, a, label='سُورَةُ'):
    return '%s · %s:%s' % (label, str(k).translate(AR), str(a).translate(AR))


def run(args, want, name):
    CASES[0] += 1
    p = subprocess.run([sys.executable, CHECK] + args, capture_output=True, text=True)
    got = p.returncode
    out = (p.stdout + p.stderr).strip().splitlines()
    verdict = out[-1] if out else '(no output)'
    ok = got == want
    if not ok:
        FAILS.append('%s: wanted exit %d, got %d - %s' % (name, want, got, verdict))
    print('%-4s %-46s exit %d  %s' % ('ok' if ok else 'WRONG', name, got, verdict[:110]))


def main():
    tmp = tempfile.mkdtemp()
    try:
        K = ['003026', '003027', '003028']
        # 3:27 is the verse the package does not carry: it is in the story, not in the list.
        a = apk(tmp, ['003026', '003028'], ['003026', '003028'], {'s-x.js': [(3, 26), (3, 27), (3, 28)]})
        run(['artifact', a], 0, 'artifact: keys and files agree')
        b = apk(tmp, K, K[:2], {'s-x.js': [(3, 26), (3, 27)]}, name='b')
        run(['artifact', b], 1, 'artifact: a key with no file')
        c = apk(tmp, K[:2], K, {'s-x.js': [(3, 26), (3, 27)]}, name='c')
        run(['artifact', c], 1, 'artifact: a file with no key')
        d = apk(tmp, K, K, {}, listing=False, name='d')
        run(['artifact', d], 1, 'artifact: no list in the package at all')
        run(['artifact', os.path.join(tmp, 'nope.apk')], 3, 'artifact: no package to read')
        flat = apk(tmp, ['003026'], ['003026'], {'s-x.js': [(3, 26)]}, name='flat', flat=True)
        run(['artifact', flat], 0, 'artifact: the flat layout the APK really uses')
        wrongdir = apk(tmp, ['003026'], ['003026'], {'s-x.js': [(3, 26)]}, name='wd', reciter='Husary_64kbps')
        run(['artifact', wrongdir], 1, 'artifact: the list names a reciter the page cannot pick')
        rightdir = apk(tmp, ['003026'], ['003026'], {'s-x.js': [(3, 26)]}, name='rd', reciter='Alafasy_64kbps')
        run(['artifact', rightdir], 0, 'artifact: the list names a reciter the page offers')

        run(['page', a, dump(tmp, [ref(3, 26), '٠:٠٧', ref(3, 27), '٠:٠٩', 'بثّ', 'صورة', ref(3, 28), '٠:١١'])], 0,
            'page: the tag on the verse the package lacks')
        run(['page', a, dump(tmp, [ref(3, 26), '٠:٠٧', 'بثّ', ref(3, 27), '٠:٠٩'])], 1,
            'page: a tag on a verse the package carries')
        run(['page', a, dump(tmp, [ref(3, 26), '٠:٠٧', ref(3, 27), '٠:٠٩', ref(3, 28), '٠:١١'])], 1,
            'page: an unmarked verse in the middle')
        run(['page', a, dump(tmp, [ref(3, 26), '٠:٠٧', ref(3, 27), '٠:٠٩'])], 0,
            'page: the last verse cut off before its tag')
        run(['page', a, dump(tmp, ['بثّ', ref(3, 26), '٠:٠٧'])], 1, 'page: a tag before any verse')
        run(['page', a, dump(tmp, ['القرآن الكريم', '١١٤ سورة · ٦٢٣٦ آية', 'السور'])], 3,
            'page: a home screen, nothing to compare')
        run(['page', a, dump(tmp, [ref(9, 1), '٠:٠٧'])], 3, 'page: verses of no packaged story')
        run(['page', a, os.path.join(tmp, 'nope.xml')], 3, 'page: no dump to read')
    finally:
        shutil.rmtree(tmp)
    if FAILS:
        print('\nFAIL: %d planted case(s) came out wrong' % len(FAILS))
        for f in FAILS:
            print('  ' + f)
        return 1
    print('\nPASS: %d planted cases, 0 wrong' % CASES[0])
    return 0


if __name__ == '__main__':
    sys.exit(main())
