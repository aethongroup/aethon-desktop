#!/usr/bin/env python3
"""A look round is made here, not checked here.

Why this exists. On 2026-12-25 four installer frames went to the owner unmeasured. The check that would
have stopped them already existed and already refused - `prescheck.py screens` exited 2 on every row -
but nothing called it, because the thing that sends a look round is a message, not a job. No CI step can
stand between a picture and a chat window, so the only enforceable shape is that the round's file list
COMES FROM THE CHECK: this wrapper renders the frame, measures it against the screen's recorded
direction, and prints the exact files to attach. A picture that is not on that list is a picture nobody
attached, and a round that skips this has no round.json beside its pictures, which is visible after the
fact.

  # produce a round: refuses a screen with no recorded direction, measures the frame, prints what to attach
  python3 tools/prescheck/round.py --screen ferry/home --page <page> --size 390x844 --out /tmp/round

  # after the fact: every picture in a round directory must be one this tool made
  python3 tools/prescheck/round.py --verify /tmp/round

  # prove it refuses, on fixtures built for exactly that
  python3 tools/prescheck/round.py --selftest

exit: 0 the frame was produced, measured and is cleared to attach; 1 it was produced and did not pass;
2 refused - no manifest row, no recorded direction, or a picture in a round directory that this tool
did not make.
"""
import argparse
import glob
import json
import os
import re
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import prescheck as P  # noqa: E402  the engine this wrapper drives

MANIFEST = os.path.join(HERE, 'screens.json')
ROUND_FILE = 'round.json'


def slug(screen):
    return screen.replace('/', '__').replace(' ', '-')


def row_for(manifest, screen):
    for entry in manifest.get('screens') or []:
        if entry.get('screen') == screen:
            return entry
    return None


def spec_path(manifest_path, entry):
    spec = (entry or {}).get('spec')
    if not spec:
        return None
    base = os.path.dirname(os.path.abspath(manifest_path))
    full = spec if os.path.isabs(spec) else os.path.join(base, spec)
    return full if os.path.exists(full) else None


def produce(screen, page, size, out, manifest_path=MANIFEST, tol=2, pre=None):
    """Render, measure, and return (rc, files_to_attach, lines_to_print)."""
    manifest = json.load(open(manifest_path, encoding='utf-8'))
    entry = row_for(manifest, screen)
    lines = []
    if entry is None:
        return 2, [], ['REFUSED  %s: no row in %s. A screen nobody listed is not cleared - add the row '
                       'first, with the direction it is measured against.' % (screen, os.path.basename(manifest_path))]
    spec = spec_path(manifest_path, entry)
    if not spec:
        return 2, [], ['REFUSED  %s: no recorded direction. %s' % (screen, entry.get('why') or
                                                                  'the manifest names no spec for it')]
    os.makedirs(out, exist_ok=True)
    picture = os.path.join(out, slug(screen) + '.png')
    rc = P.cmd_check(argparse.Namespace(page=page, spec=spec, tol=tol, json=True, png=picture,
                                        annotated=None, screen=screen, pre=pre))
    verdict = 'GREEN' if rc == 0 else 'RED'
    files = [os.path.abspath(picture)] if rc == 0 else []
    # A FRAME WITHOUT ITS SIDECAR IS NOT PRODUCED. Measured 2026-12-26: 71 pictures on one disk, 22 attributable
    # to a product by name, not one carrying the tree it came from and none carrying the layout width - so the
    # whole set was unreadable as evidence, and a lane had already reported a defect from a 720x1280 frame that
    # had been laid out at desktop rules. The sidecar is written here, in the path that takes the picture, so
    # "not recorded" cannot happen again. The 71 old pictures are not retro-fitted: a guessed sidecar is worse
    # than an empty one.
    if os.path.exists(picture):
        side = sidecar_for(screen, page, size, picture, spec)
        json.dump(side, open(picture + '.frame.json', 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
    record = {'screen': screen, 'spec': os.path.abspath(spec), 'page': os.path.abspath(page) if page else None,
              'picture': os.path.abspath(picture) if os.path.exists(picture) else None,
              'sidecar': (os.path.abspath(picture) + '.frame.json') if os.path.exists(picture) else None,
              'verdict': verdict, 'files': files}
    json.dump(record, open(os.path.join(out, ROUND_FILE), 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
    if rc != 0:
        lines.append('RED      %s: the frame was made and did not pass. Nothing here is attachable.' % screen)
    return rc, files, lines



def _git(where, *args):
    try:
        r = subprocess.run(['git', '-C', where] + list(args), capture_output=True, text=True, timeout=15)
        return r.stdout.strip() if r.returncode == 0 else None
    except Exception:
        return None


def sidecar_for(screen, page, size, picture, spec):
    """What a picture is evidence OF: the tree, the layout width, and the moment.

    layout_width is the width the page was LAID OUT at, which is not the picture's pixel width - a 720x1280
    crop of a page laid out at desktop rules is the failure this field exists to make impossible to hide.
    A field that cannot be read is written as "not recorded" with nothing invented: an empty field is honest,
    a guessed one is worse than none.
    """
    import datetime
    from PIL import Image
    w = h = None
    m = re.match(r'^(\d+)x(\d+)$', size or '')
    if m:
        w, h = int(m.group(1)), int(m.group(2))
    px = [None, None]
    try:
        with Image.open(picture) as im:
            px = [im.size[0], im.size[1]]
    except Exception:
        pass
    where = os.path.dirname(os.path.abspath(page)) if page else HERE
    commit = _git(where, 'rev-parse', 'HEAD')
    build = None
    for cand in ('version.json', 'build-identity.json'):
        p2 = os.path.join(where, cand)
        if os.path.exists(p2):
            try:
                build = json.load(open(p2, encoding='utf-8')).get('build') or \
                        json.load(open(p2, encoding='utf-8')).get('buildId')
            except Exception:
                build = None
            break
    return {
        'product': screen.split('/')[0],
        'screen': screen,
        'spec': os.path.abspath(spec),
        'tree_commit': commit or 'not recorded',
        'tree_dirty': bool(_git(where, 'status', '--porcelain', '--', os.path.abspath(page) or '.')) if commit else 'not recorded',
        'tree_build_id': build or 'not recorded',
        'layout_width': w if w else 'not recorded',
        'layout_height': h if h else 'not recorded',
        'picture_px': px,
        'language': 'not recorded',
        'theme': 'not recorded',
        'shot_at': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
    }

def verify(directory):
    """Every picture in a round directory must be one this tool made and cleared."""
    made = set()
    rp = os.path.join(directory, ROUND_FILE)
    if os.path.exists(rp):
        for f in (json.load(open(rp, encoding='utf-8')).get('files') or []):
            made.add(os.path.abspath(f))
    strays = [p for p in sorted(glob.glob(os.path.join(directory, '*.png')))
              if os.path.abspath(p) not in made]
    if strays:
        print('REFUSED  %d picture(s) in %s were not made and cleared by this tool:' % (len(strays), directory))
        for p in strays:
            print('         %s' % p)
        return 2
    # A CLEARED PICTURE WITH NO SIDECAR IS NOT EVIDENCE EITHER. The sidecar says which tree, at which layout
    # width, and when; without it the picture is a claim about a screen with no subject attached.
    noside = [p for p in sorted(glob.glob(os.path.join(directory, '*.png')))
              if not os.path.exists(p + '.frame.json')]
    if noside:
        print('REFUSED  %d cleared picture(s) in %s carry no sidecar, so nothing says which tree or which '
              'layout width they are of:' % (len(noside), directory))
        for p in noside:
            print('         %s' % p)
        return 2
    print('ok       every picture in %s was made and cleared here (%d)' % (directory, len(made)))
    return 0


def selftest():
    import contextlib
    import io
    ok = 0
    cases = []
    d = tempfile.mkdtemp(prefix='round-selftest-')
    tpl = ('<!doctype html><meta charset=utf-8><style>body{margin:0;background:#0b0f16;color:#fff;'
           'font:16px system-ui}button{position:absolute;width:120px;height:44px;border-radius:12px;'
           'border:0;background:#1f6feb;color:#fff}</style>'
           '<button style="left:20px;top:40px">Files</button>'
           '<button style="left:20px;top:%dpx">Receive</button>'
           '<button style="left:20px;top:%dpx">Send</button>')
    base = os.path.join(d, 'base.html')
    moved = os.path.join(d, 'moved.html')
    open(base, 'w').write(tpl % (100, 160))
    open(moved, 'w').write(tpl % (110, 160))   # Receive moves exactly ten pixels down
    spec = os.path.join(d, 'spec.json')
    with contextlib.redirect_stdout(io.StringIO()):
        P.cmd_record(argparse.Namespace(page=base, out=spec, size='390x400', name='fixture/pass'))
    manifest = os.path.join(d, 'screens.json')
    json.dump({'screens': [
        {'screen': 'fixture/pass', 'spec': spec},
        {'screen': 'fixture/refused', 'spec': None, 'why': 'no recorded direction'},
        {'screen': 'fixture/gone', 'spec': 'specs/does-not-exist.json'},
    ]}, open(manifest, 'w'), indent=1)

    # 1. a screen with no manifest row is refused
    rc, files, lines = produce('fixture/unlisted', base, '390x400', os.path.join(d, 'r1'), manifest)
    cases.append(('a screen with no manifest row is refused', rc == 2 and not files, lines))
    # 2. a row with no recorded direction is refused
    rc, files, lines = produce('fixture/refused', base, '390x400', os.path.join(d, 'r2'), manifest)
    cases.append(('a row with no recorded direction is refused', rc == 2 and not files, lines))
    # 3. a row naming a spec that is not there is refused, not passed
    rc, files, lines = produce('fixture/gone', base, '390x400', os.path.join(d, 'r3'), manifest)
    cases.append(('a row naming a missing spec is refused', rc == 2 and not files, lines))
    # 4. a frame that passes is produced and printed as attachable
    r4 = os.path.join(d, 'r4')
    with contextlib.redirect_stdout(io.StringIO()):
        rc, files, lines = produce('fixture/pass', base, '390x400', r4, manifest)
    made = os.path.exists(os.path.join(r4, 'fixture__pass.png')) and len(files) == 1
    cases.append(('a frame that passes is produced and listed to attach', rc == 0 and made, lines))
    # 5. a frame that fails is produced and is NOT attachable
    r5 = os.path.join(d, 'r5')
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        rc, files, lines = produce('fixture/pass', moved, '390x400', r5, manifest)
    cases.append(('a frame that does not pass is produced and attaches nothing', rc == 1 and not files, lines))
    # 6. a picture nobody made is refused by --verify
    os.makedirs(os.path.join(d, 'r6'), exist_ok=True)
    open(os.path.join(d, 'r6', 'hand-made.png'), 'wb').write(b'\x89PNG\r\n\x1a\n')
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        rc6 = verify(os.path.join(d, 'r6'))
    cases.append(('a picture the tool did not make is refused', rc6 == 2, buf.getvalue().splitlines()))
    # 7. a directory whose pictures were all made here passes --verify
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        rc7 = verify(r4)
    cases.append(('a directory this tool filled passes --verify', rc7 == 0, buf.getvalue().splitlines()))
    # 8. a cleared picture whose sidecar is gone is refused: the picture alone is not evidence
    gone = sorted(glob.glob(os.path.join(r4, '*.png')))
    if gone:
        os.remove(gone[0] + '.frame.json')
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            rc8 = verify(r4)
        cases.append(('a cleared picture with no sidecar is refused', rc8 == 2, buf.getvalue().splitlines()))

    # THE COUNT IS NAMED, NOT COUNTED FROM THE LIST. A self-test that reports len(cases) of len(cases) passes
    # when a case is deleted, and on 2026-12-26 a suite that threw while building its list ran zero cases and
    # printed success. So the number of cases this file is supposed to run is written here, and a list that
    # shrinks fails rather than reporting 7/7.
    expected_cases = 8
    for name, good, lines in cases:
        print(('PASS  ' if good else 'FAIL  ') + name)
        if not good:
            for l in lines:
                print('        ' + l)
        ok += 1 if good else 0
    if len(cases) != expected_cases:
        print('FAIL  %d case(s) ran and %d are named in this file' % (len(cases), expected_cases))
        return 1
    print('round self-test: %d/%d' % (ok, expected_cases))
    return 0 if ok == expected_cases else 1


def main(argv):
    ap = argparse.ArgumentParser(description='Make a look round: render, measure, and print what to attach.')
    ap.add_argument('--screen')
    ap.add_argument('--page')
    ap.add_argument('--size')
    ap.add_argument('--out')
    ap.add_argument('--screens', default=MANIFEST)
    ap.add_argument('--tol', type=int, default=2)
    ap.add_argument('--pre')
    ap.add_argument('--verify')
    ap.add_argument('--selftest', action='store_true')
    a = ap.parse_args(argv)
    if a.selftest:
        return selftest()
    if a.verify:
        return verify(a.verify)
    missing = [n for n in ('screen', 'page', 'size', 'out') if not getattr(a, n)]
    if missing:
        ap.error('missing --%s (or use --verify DIR / --selftest)' % ', --'.join(missing))
    rc, files, lines = produce(a.screen, a.page, a.size, a.out, a.screens, a.tol, a.pre)
    for l in lines:
        print(l)
    if rc == 0:
        print('attach these, and nothing else:')
        for f in files:
            print('  %s' % f)
    return rc


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
