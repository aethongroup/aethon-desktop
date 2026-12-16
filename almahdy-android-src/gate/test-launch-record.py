#!/usr/bin/env python3
"""test-launch-record.py - the launch gate has to fail for the right reason, and never pass on nothing.

Four runs of the ALMAHY release were blocked by one line, "no run of frames with a flat top strip", which
could have meant three different things: the recorder produced nothing, the app never came to the front, or
the app came up but this device does not draw the cover the criterion reads. This fixture pins the verdict
for each of them, and pins the case that must never pass: a recording where nothing changed at all.

    python3 gate/test-launch-record.py     exit 0 = every case says what it is
"""
import importlib.util
import os
import sys
import tempfile

here = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('launch_record', os.path.join(here, 'launch-record.py'))
lr = importlib.util.module_from_spec(spec)
spec.loader.exec_module(lr)

fails = []


def check(name, got, want):
    if want is None:
        ok = got is None
    else:
        ok = got is not None and want in got
    if not ok:
        fails.append('%s: got %r, wanted %r' % (name, got, want))


# A frame is (r, g, b, std). A flat strip is std < FLAT_STD (3.0 by default).
launcher = (40.0, 60.0, 90.0, 30.0)
cover = (244.0, 239.0, 232.0, 0.5)
page = (18.0, 22.0, 27.0, 20.0)

# 1. every frame the same: the recorder captured nothing, and that is the instrument, not the app
same = [launcher] * 12
check('empty recording', lr.classify(same, [False] * 12, False), 'recorder')

# 2. the screen changed and the app says it painted, but no flat strip was ever seen: the cover is not
#    being drawn on this device
changed = [launcher, launcher, (70.0, 80.0, 100.0, 25.0), page, page, page, page, page, page, page, page, page]
check('cover not drawn', lr.classify(changed, [False] * 12, True), 'cover is not')

# 3. the screen changed and came back to the launcher, and the app never reported a first frame: it never
#    came to the front (a launch that dies before its first frame looks like this)
bounced = [launcher, launcher, (70.0, 80.0, 100.0, 25.0), page, page, launcher, launcher, launcher,
           launcher, launcher, launcher, launcher]
check('never to the front', lr.classify(bounced, [False] * 12, False), 'never came to the front')

# 4. a real launch: launcher, then two flat cover frames, then the page
launch = [launcher, launcher, cover, cover, cover, page, page, page, page, page, page, page]
flat = [s[3] < lr.FLAT_STD for s in launch]
check('a real launch', lr.classify(launch, flat, True), None)

# 5. one flat frame on its own is not a surface: it must not be read as a launch
one = [launcher, cover, page, page, page, page, page, page, page, page, page, page]
check('a single flat frame', lr.classify(one, [s[3] < lr.FLAT_STD for s in one], False), 'never showed a run')

# 6. and the file itself refuses to pass an empty recording even before classify runs: fewer than eight
#    frames is could-not-run
tmp = tempfile.mkdtemp()
open(os.path.join(tmp, 'pts.txt'), 'w').write('0,0\n')
rc = lr.main(tmp, os.path.join(tmp, 'pts.txt'), os.path.join(tmp, 'log.txt'))
if rc != 3:
    fails.append('an empty recording returned %r, not 3' % rc)

if fails:
    for f in fails:
        print('FAIL: ' + f)
    sys.exit(1)
print('PASS: an empty recording is the recorder, a missing cover says so, a launch that never reached the '
      'front says so, a single flat frame is not a surface, and a real launch is measured')
