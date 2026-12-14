#!/bin/sh
# The invariants of the one-server page, in the same shape the Android guard already uses: strings
# that must be in the page bytes, and strings that must not be.
#
# This is the check the APK build runs before it wraps a page, and it exists because the guard it
# replaced asserted a '#k=' fragment - how the old room model joined - so a correct page with no
# fragment failed a build that should have passed. An invariant has to name the model that is
# actually shipped.
#
# Every string below was counted in the shipped 2.7.0 page before it was written down, and the
# counts are the evidence: a must-have is present at least once, a must-not is at zero. Run it on
# the page the build is about to wrap, not on a URL.
#
#   usage: tools/assert-page-model.sh <page.html>
#   exit 0 PASS, 1 FAIL, 3 COULD-NOT-RUN (no such page)
set -u
page="${1:?usage: tools/assert-page-model.sh <page.html>}"
[ -f "$page" ] || { echo "PAGE MODEL COULD-NOT-RUN: no such page: $page" >&2; exit 3; }
python3 - "$page" <<'PY'
import sys
text = open(sys.argv[1], encoding='utf-8', errors='replace').read()

# MUST HAVE: without these the page is not this product.
present = [
    ('alhayat-server-v1', 'the one server id: every phone joins this, and nothing else'),
    ('wss://broker.hivemq.com:8884/mqtt', 'a broker the app connects to'),
    ('wss://broker.emqx.io:8084/mqtt', 'the second broker: two phones on different brokers are still one class'),
    ('id="screen-room"', 'the server screen the app opens into'),
    ('id="people"', 'the people pill'),
    ('id="editor"', 'the shared document editor'),
    ("'/doc'", 'the shared document topic'),
    ("'/m'", 'the mentor word topic'),
    ('mentorHashOf', 'the mentor word is hashed, never sent as typed'),
    ('MENTOR1|', 'the mentor hash is bound to this class'),
    ('alhayat-web-', 'the page stamp the APK version derives from'),
]

# MUST NOT: any of these back means the model regressed, whatever else still works.
absent = [
    ('id="in-code"', 'a code field: there is no code to type'),
    ('id="btn-enter"', 'an Enter button: nobody is asked to enter'),
    ('id="in-name"', 'a name field on the way in: the name is assigned, then editable in the menu'),
    ('roomSecret(', 'a per-room secret'),
    ('mintRoomSecret(', 'minting a per-room secret'),
    ('#k=', 'a fragment that joins a room'),
    ('bench1/dir', 'a publish to the public directory'),
    ('__m_revoked', 'the cancelled-link list'),
    ('renderRooms', 'the rooms list'),
    ('openNewRoom', 'creating a room'),
]

fails = []
for s, why in present:
    if s not in text:
        fails.append(f'MISSING  {s!r}  ({why})')
for s, why in absent:
    if s in text:
        fails.append(f'PRESENT  {s!r}  ({why})')

if fails:
    print('PAGE MODEL FAILED: ' + sys.argv[1])
    for f in fails:
        print('   ' + f)
    sys.exit(1)
print(f'PAGE MODEL OK {sys.argv[1]}: {len(present)} must-have present, {len(absent)} must-not absent')
PY
