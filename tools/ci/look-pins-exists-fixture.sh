#!/bin/sh
# PROOF THAT THE EXISTS ROWS FAIL WHEN A THING IS TAKEN OUT.
#
# A rule with no failing case has never been seen working. This takes a copy of the room's program, runs the gate's
# exists rows against it (all eight pass), then takes one thing out of the copy and runs the same command again: the
# gate has to go red and name the thing, with the last build that carried it. Nothing here writes to the tree.
#
# usage: sh tools/ci/look-pins-exists-fixture.sh
set -u
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
WORK=$(mktemp -d "${TMPDIR:-/tmp}/look-pins-exists.XXXXXX")
trap 'rm -rf "$WORK"' EXIT
BUILD="$WORK/build"
mkdir -p "$BUILD/alhayat-room/app"
for f in app.js library.js chat.js workspace.js; do
  cp "$ROOT/alhayat-room/app/$f" "$BUILD/alhayat-room/app/$f"
done
# The exists rows alone, so the exit code is about them and not about the defaults row that reads a served page.
node -e '
  const fs = require("fs");
  const doc = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
  const out = { schema: doc.schema, products: doc.products, pins: doc.pins, defaults: [], exists: doc.exists };
  fs.writeFileSync(process.argv[2], JSON.stringify(out, null, 2));
' "$ROOT/tools/release/look-pins.json" "$WORK/pins.json"

run() {
  node "$ROOT/tools/ci/look-pins.mjs" --offline --build-root "$BUILD" --pins "$WORK/pins.json" 2>&1
}

echo "== the build as it is: every exists row answers for itself"
run | grep -E '^(ok exists|FAIL|COULD-NOT-CHECK)' || true
run >/dev/null 2>&1; echo "exit=$?"

echo
echo "== the avatar taken out of the copy, and nothing else"
python3 - "$BUILD/alhayat-room/app/app.js" <<'PY'
import sys
p = sys.argv[1]
t = open(p, encoding='utf-8').read()
before = t.count('avatarHTML(')
t = t.replace('avatarHTML(', 'goneHTML(')
open(p, 'w', encoding='utf-8').write(t)
print(f'   replaced {before} occurrence(s) of avatarHTML( in {p}')
PY
run | grep -E '^(FAIL|COULD-NOT-CHECK)' || true
run >/dev/null 2>&1; echo "exit=$?"

echo
echo "== the copy restored, and one of the four composer icons taken out instead"
cp "$ROOT/alhayat-room/app/app.js" "$BUILD/alhayat-room/app/app.js"
python3 - "$BUILD/alhayat-room/app/chat.js" <<'PY'
import sys
p = sys.argv[1]
t = open(p, encoding='utf-8').read()
n = t.count('data-chat="att-voice"')
t = t.replace('data-chat="att-voice"', 'data-chat="att-gone"')
open(p, 'w', encoding='utf-8').write(t)
print(f'   replaced {n} occurrence(s) of data-chat="att-voice" in {p}')
PY
run | grep -E '^(FAIL|COULD-NOT-CHECK)' || true
run >/dev/null 2>&1; echo "exit=$?"

echo
echo "== the drawn paperclip put back as the typed glyph it replaced"
cp "$ROOT/alhayat-room/app/chat.js" "$BUILD/alhayat-room/app/chat.js"
python3 - "$BUILD/alhayat-room/app/chat.js" <<'PY'
import sys
p = sys.argv[1]
t = open(p, encoding='utf-8').read()
n = t.count('M20 11.5 12.3 19.2')
t = t.replace('M20 11.5 12.3 19.2', '&#128206;')
open(p, 'w', encoding='utf-8').write(t)
print(f'   put the typed paperclip back in place of {n} drawn path(s) in {p}')
PY
run | grep -E '^(FAIL|COULD-NOT-CHECK)' || true
run >/dev/null 2>&1; echo "exit=$?"

echo
echo "== the drawn paths kept, and the typed glyph put back beside them"
cp "$ROOT/alhayat-room/app/chat.js" "$BUILD/alhayat-room/app/chat.js"
python3 - "$BUILD/alhayat-room/app/chat.js" <<'PY'
import sys
p = sys.argv[1]
t = open(p, encoding='utf-8').read()
t = t.replace('data-chat="att-file"', 'data-chat="att-file" data-old="&#128206;"', 1)
open(p, 'w', encoding='utf-8').write(t)
print('   left every drawn path in place and added the typed paperclip back beside one of them')
PY
run | grep -E '^(FAIL|COULD-NOT-CHECK)' || true
run >/dev/null 2>&1; echo "exit=$?"
