#!/usr/bin/env python3
"""Does the APK carry every file the manifest describes, at the manifest's own bytes?

WHY THIS IS A FILE AND NOT A HEREDOC. On 2026-12-30 run 52846540160 stopped here with
  "MISSING from the manifest's tree: 1, first ten: .gitignore"
and the only way to change what it accepts was to edit a hundred-line heredoc inside a workflow, which
nothing can exercise. A rule that lives in a heredoc has no fixture, and a rule with no fixture has never
been seen to fail.

WHAT IT ACCEPTS, AND WHY. nur-files.json describes what the WEB HOST serves, and the host serves
.gitignore. An APK cannot carry a dotfile as an app asset. So the manifest is right and the package is
right, and the gate was comparing two true things as though one of them were wrong. The rule now ignores
dotfile entries and SAYS HOW MANY it ignored, because a gate that silently ignores something is the shape
this repository keeps paying for. Everything else is compared as before: a real file absent from the
package fails, a file at the wrong bytes fails, a file nothing declared fails, and a recitation the build
bundled and the package lacks fails.

usage: nur-apk-manifest.py --www DIR --manifest nur-files.json --audio bundled-audio.txt [--self-test]
exit:  0 the package is the package this build meant to ship, 1 it is not, 3 nothing could be measured
"""
import argparse
import hashlib
import json
import os
import sys


def sha(path):
    with open(path, 'rb') as fh:
        return hashlib.sha256(fh.read()).hexdigest()


def packaged(path):
    """AAPT strips a .gz suffix and stores the decompressed bytes, so <path>.gz is carried as <path>.bin."""
    return path + '.bin' if path.endswith('.gz') else path


def is_dotfile(rel):
    return any(seg.startswith('.') for seg in rel.split('/'))


def compare(www, manifest_path, audio_path):
    """(report lines, failed, could_not_run). Pure: no printing, so the self-test can assert on it."""
    lines = []
    with open(manifest_path, encoding='utf-8') as fh:
        m = json.load(fh)
    entries = m['files']
    dotfiles = [packaged(e['path']) for e in entries if is_dotfile(packaged(e['path']))]
    kept = [e for e in entries if not is_dotfile(packaged(e['path']))]

    missing, wrong = [], []
    for e in kept:
        p = os.path.join(www, packaged(e['path']))
        if not os.path.isfile(p):
            missing.append(packaged(e['path']))
            continue
        if os.path.getsize(p) != e['bytes'] or sha(p) != e['sha256']:
            wrong.append(packaged(e['path']))

    could_not_run = False
    audio = []
    if not os.path.isfile(audio_path) or os.path.getsize(audio_path) == 0:
        lines.append('COULD-NOT-RUN: the recitation list %s is missing or empty, so no recitation was '
                     'checked' % audio_path)
        could_not_run = True
    else:
        for line in open(audio_path, encoding='utf-8'):
            parts = line.rstrip('\n').split('\t')
            if len(parts) == 2:
                audio.append(parts)
        if not audio:
            lines.append('COULD-NOT-RUN: the recitation list %s holds no usable rows, so no recitation was '
                         'checked' % audio_path)
            could_not_run = True

    audio_missing, audio_wrong = [], []
    for path, want in audio:
        p = os.path.join(www, path)
        if not os.path.isfile(p):
            audio_missing.append(path)
        elif sha(p) != want:
            audio_wrong.append(path)

    allowed_extra = {'build-stamp.json'}
    known = set(packaged(e['path']) for e in kept) | set(p for p, _ in audio) | allowed_extra
    extra = []
    if could_not_run:
        lines.append('NOTE: the undeclared-file check needs the recitation list, so it was not run')
    else:
        for root, _, files in os.walk(www):
            for f in files:
                rel = os.path.relpath(os.path.join(root, f), www).replace(os.sep, '/')
                if rel not in known:
                    extra.append(rel)

    # THE NUMBER IS PRINTED, NOT ASSUMED. A gate that ignores something and does not say how much is a gate
    # whose blind spot grows without anybody noticing.
    if dotfiles:
        lines.append('ignored %d dotfile(s) the manifest names and an APK cannot carry: %s'
                     % (len(dotfiles), ', '.join(dotfiles[:10]) + (' ...' if len(dotfiles) > 10 else '')))
    else:
        lines.append('ignored 0 dotfiles: the manifest names none, so nothing was set aside here')
    lines.append('manifest files in the APK: %d of %d' % (len(kept) - len(missing), len(kept)))
    lines.append('bundled recitations in the APK: %d of %d' % (len(audio) - len(audio_missing), len(audio)))

    renamed = []
    for p in missing:
        if p.endswith('.gz') and os.path.isfile(os.path.join(www, p[:-3])):
            renamed.append((p, os.path.getsize(os.path.join(www, p[:-3]))))
    if renamed:
        lines.append('  NAMED DIFFERENTLY IN THE APK: %d, the manifest\'s name ends in .gz and the package holds '
                     'the stem:' % len(renamed))
        for p, n in renamed[:10]:
            lines.append('    %s -> %s (%d bytes in the package)' % (p, p[:-3], n))

    for label, items in (('MISSING from the manifest\'s tree', missing),
                         ('NOT THE MANIFEST\'S BYTES', wrong),
                         ('MISSING recitations', audio_missing),
                         ('RECITATIONS NOT THE BUILD\'S BYTES', audio_wrong),
                         ('FILES NOTHING DECLARED', extra)):
        if items:
            lines.append('  %s: %d, first ten: %s' % (label, len(items), ', '.join(items[:10])))

    failed = bool(missing or wrong or audio_missing or audio_wrong or extra)
    return lines, failed, could_not_run


def main(argv=None):
    ap = argparse.ArgumentParser()
    # BOTH SHAPES, ON PURPOSE. The workflow calls this with flags, and the NUR lane's own fixture calls a checker as
    # `python3 <checker> <www> <manifest> <audio>` - the interface the heredoc this replaced had. A file that can only
    # be driven one way is a file whose fixture has to be rewritten to look at it, and the fixture is the thing that
    # decides whether this rule is honest.
    ap.add_argument('positional', nargs='*', help='www manifest audio - the shape the fixture uses')
    ap.add_argument('--www')
    ap.add_argument('--manifest')
    ap.add_argument('--audio')
    ap.add_argument('--self-test', action='store_true')
    args = ap.parse_args(argv)
    if len(args.positional) == 3 and not (args.www or args.manifest or args.audio):
        args.www, args.manifest, args.audio = args.positional
    if args.self_test:
        return self_test()
    if not (args.www and args.manifest and args.audio):
        print('usage: nur-apk-manifest.py --www DIR --manifest FILE --audio FILE')
        return 2
    lines, failed, could_not_run = compare(args.www, args.manifest, args.audio)
    for line in lines:
        print(line)
    if failed:
        print('FAIL: the APK is not the package this build meant to ship')
        return 1
    if could_not_run:
        print('COULD-NOT-RUN: the package holds every file the manifest names, and the recitations were not '
              'checked because the build\'s list was unusable, so this row cannot say the release carries them')
        return 3
    print('PASS: the APK holds every file the manifest names at the manifest\'s own bytes, and every recitation '
          'the build bundled')
    return 0


def self_test():
    import tempfile
    bad = 0

    def case(name, files, manifest_entries, audio_rows, want):
        nonlocal bad
        with tempfile.TemporaryDirectory() as tmp:
            www = os.path.join(tmp, 'www')
            os.makedirs(www)
            for rel, body in files.items():
                p = os.path.join(www, rel)
                os.makedirs(os.path.dirname(p), exist_ok=True) if os.path.dirname(p) else None
                with open(p, 'wb') as fh:
                    fh.write(body)
            entries = []
            for rel, body in manifest_entries.items():
                entries.append({'path': rel, 'bytes': len(body), 'sha256': hashlib.sha256(body).hexdigest()})
            mpath = os.path.join(tmp, 'nur-files.json')
            with open(mpath, 'w', encoding='utf-8') as fh:
                json.dump({'files': entries}, fh)
            apath = os.path.join(tmp, 'audio.txt')
            with open(apath, 'w', encoding='utf-8') as fh:
                for rel, body in audio_rows.items():
                    fh.write('%s\t%s\n' % (rel, hashlib.sha256(body).hexdigest()))
            lines, failed, could_not_run = compare(www, mpath, apath)
            got = 1 if failed else (3 if could_not_run else 0)
            if got != want:
                bad += 1
                print('  WRONG %s: wanted %d, got %d' % (name, want, got))
                for line in lines:
                    print('     ', line)
            else:
                print('ok   %s' % name)
            return lines

    page = b'<h1>NUR</h1>\n'
    css = b'body{}\n'
    ignored = b'node_modules/\n'
    rec = b'sound'

    lines = case('a package that carries what the manifest names passes, and says it ignored nothing',
                 {'index.html': page, 'app.css': css, 'data/hd/a.mp3': rec},
                 {'index.html': page, 'app.css': css}, {'data/hd/a.mp3': rec}, 0)
    if not any('ignored 0 dotfiles' in l for l in lines):
        print('  WRONG the zero case did not say it ignored nothing')
        bad += 1

    # THE CASE THIS FILE EXISTS FOR: the manifest names .gitignore because the web host serves it, the APK
    # cannot carry it, and that is not a defect in either of them.
    lines = case('a dotfile the manifest names is ignored, counted, and named',
                 {'index.html': page, 'data/hd/a.mp3': rec},
                 {'index.html': page, '.gitignore': ignored}, {'data/hd/a.mp3': rec}, 0)
    if not any('ignored 1 dotfile' in l and '.gitignore' in l for l in lines):
        print('  WRONG the ignored dotfile was not counted and named')
        bad += 1

    # THE FIXTURE THE FIXTURE NEEDS: ignoring dotfiles must not become ignoring files. A real file the
    # package lacks still fails, by name.
    lines = case('a non-dot file the manifest names and the package lacks still fails',
                 {'index.html': page, 'data/hd/a.mp3': rec},
                 {'index.html': page, 'app.css': css}, {'data/hd/a.mp3': rec}, 1)
    if not any('MISSING from the manifest' in l and 'app.css' in l for l in lines):
        print('  WRONG the missing real file was not named')
        bad += 1

    lines = case('a file at the wrong bytes fails',
                 {'index.html': page, 'app.css': b'body{color:red}\n', 'data/hd/a.mp3': rec},
                 {'index.html': page, 'app.css': css}, {'data/hd/a.mp3': rec}, 1)
    if not any('NOT THE MANIFEST\'S BYTES' in l for l in lines):
        print('  WRONG the wrong-bytes file was not named')
        bad += 1

    lines = case('a file nothing declared fails',
                 {'index.html': page, 'sneaky.js': b'x\n', 'data/hd/a.mp3': rec},
                 {'index.html': page}, {'data/hd/a.mp3': rec}, 1)
    if not any('FILES NOTHING DECLARED' in l for l in lines):
        print('  WRONG the undeclared file was not named')
        bad += 1

    case('a recitation the build bundled and the package lacks fails',
         {'index.html': page}, {'index.html': page}, {'data/hd/a.mp3': rec}, 1)

    case('a clean package with recitations passes',
         {'index.html': page, 'data/hd/a.mp3': rec}, {'index.html': page}, {'data/hd/a.mp3': rec}, 0)

    # A ROW THAT CANNOT SEE ITS INPUT IS NOT A PASS. The build's list is a product of the build; an absent one
    # means no recitation was checked, which is a could-not-run and never a green.
    case('an absent recitation list is could-not-run, not a pass',
         {'index.html': page}, {'index.html': page}, {}, 3)

    print('self-test: ' + ('all cases behaved' if bad == 0 else '%d case(s) misbehaved' % bad))
    return 0 if bad == 0 else 1


if __name__ == '__main__':
    sys.exit(main())
