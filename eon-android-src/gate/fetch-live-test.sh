#!/bin/bash
# Controls for the expect_stamp message in fetch-live.py.
#
# Why: run 48263316863 died with "the site is serving build 0.85, this build was asked to ship
# 647fc7d2" - which reads as though 647fc7d2 were a build id, when 647fc7d2 is the content
# fingerprint printed on the line above. The dispatch had passed the fingerprint in expect_stamp
# and the message never said so. A message is part of the gate: if it cannot be read for the
# answer in one look, it costs a build run. So each case below is a message this gate can produce,
# and the answer it must give.
#
# A check that has never been shown to fail is not a check: case 2 fails if the fingerprint hint
# leaks into a message about a plain wrong build id, and case 4 fails if the gate ever cries wolf
# when the stamp agrees.
set -u
here=$(cd "$(dirname "$0")" && pwd)

python3 - "$here/fetch-live.py" <<'PY'
import importlib.util
import sys

path = sys.argv[1]
# fetch-live.py reads the site and the destination from argv at import time.
sys.argv = ['fetch-live.py', 'https://example.invalid', '/tmp/fetch-live-test-out']
spec = importlib.util.spec_from_file_location('fetch_live', path)
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)

fails = 0


def check(name, ok, detail):
    global fails
    print('%s %s' % ('PASS' if ok else 'FAIL', name))
    if not ok:
        fails += 1
        print('     %s' % detail)


LIVE_ID = '0.85'
LIVE_FP = '647fc7d2'

# 1. The real one: the content fingerprint was passed as expect_stamp.
msg = mod.stamp_mismatch(LIVE_FP, LIVE_ID, LIVE_FP)
check('fingerprint passed in expect_stamp names both and says so',
      msg is not None
      and "expect_stamp '647fc7d2'" in msg
      and "live build id '0.85'" in msg
      and 'looks like the fingerprint was passed' in msg,
      repr(msg))

# 2. A plain wrong build id: both names, and no fingerprint hint.
msg = mod.stamp_mismatch('0.84', LIVE_ID, LIVE_FP)
check('a wrong build id names both and does not blame the fingerprint',
      msg is not None
      and "expect_stamp '0.84'" in msg
      and "live build id '0.85'" in msg
      and 'fingerprint' not in msg,
      repr(msg))

# 3. A content-id-shaped stamp that is not the live fingerprint: the shape is called out. The width comes
#    from tools/release/content-id.json rather than from this file, so the fixture asks the module for it -
#    a fixture that types 8 would keep passing after the declaration moved, which is how this file went red.
msg = mod.stamp_mismatch('deadbeefcafe'[:mod.CONTENT_ID_HEX], LIVE_ID, LIVE_FP)
check('a fingerprint-shaped stamp is called out as the wrong shape',
      msg is not None and ('%d hex digits' % mod.CONTENT_ID_HEX) in msg and LIVE_FP in msg,
      repr(msg))

# 4. Agreement is silent. This is the control in the other direction: if this fails, every good
#    build would stop on a message about nothing.
msg = mod.stamp_mismatch(LIVE_ID, LIVE_ID, LIVE_FP)
check('an agreeing stamp produces no message', msg is None, repr(msg))

# 5. No stamp asked for is silent too.
msg = mod.stamp_mismatch('', LIVE_ID, LIVE_FP)
check('no expect_stamp produces no message', msg is None, repr(msg))

print('%d control(s) failed' % fails if fails else 'all 5 controls green')
sys.exit(1 if fails else 0)
PY
