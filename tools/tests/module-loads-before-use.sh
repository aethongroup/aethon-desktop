#!/usr/bin/env bash
# A PARSER CANNOT CLEAR A CHANGE THAT MOVES A VALUE.
#
# Measured 2026-12-29: collapsing a sentence into one constant in alhayat-class-room/index.js also rewrote the
# constant's own value into a reference to itself. `node --check` passed it - the file is syntactically perfect - and
# it would have thrown a ReferenceError on every request. What caught it was reading the diff, which is not an
# instrument. This is the instrument: the same loader the runtime uses, made to say no.
#
# The fixture is two-sided on purpose. A loader that refuses everything would pass the failing half for the wrong
# reason, so the good module must load and the real worker must load, and only then does the bad one's failure mean
# anything.
set -u
HERE=$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
fails=0

cat > "$TMP/good.mjs" <<'EOF'
const SENTENCE = "this class has ended";
export const say = () => SENTENCE;
EOF

# The exact shape that shipped: a constant whose value is itself.
cat > "$TMP/bad.mjs" <<'EOF'
const SENTENCE = SENTENCE;
export const say = () => SENTENCE;
EOF

# And the other shape a one-line refactor produces: a use above the declaration it now points at.
cat > "$TMP/early.mjs" <<'EOF'
export const say = () => SENTENCE;
const SENTENCE = "late";
EOF

loads() { node --input-type=module -e "await import(process.argv[1]);" "$1" >/dev/null 2>"$TMP/err"; }

if loads "$TMP/good.mjs"; then echo "ok 1 - a module that declares before it uses loads"; else echo "FAIL 1 - the good module did not load: $(head -2 "$TMP/err")"; fails=$((fails+1)); fi

if loads "$TMP/bad.mjs"; then echo "FAIL 2 - a constant that refers to itself LOADED, so this instrument cannot say no"; fails=$((fails+1)); else grep -q "ReferenceError\|before initialization" "$TMP/err" && echo "ok 2 - a constant that refers to itself fails to load, with a ReferenceError" || { echo "FAIL 2 - it failed for another reason: $(head -2 "$TMP/err")"; fails=$((fails+1)); }; fi

if loads "$TMP/early.mjs"; then echo "ok 3 - a const used inside a function above its declaration still loads (it is only read when called)"; else echo "FAIL 3 - the early-use module did not load: $(head -2 "$TMP/err")"; fails=$((fails+1)); fi

# THE REAL FILE, because a fixture that only tests fixtures protects nothing. This is the worker that shipped the bug.
WORKER="$ROOT/alhayat-class-room/index.js"
if [ -f "$WORKER" ]; then
  if node --input-type=module -e "await import(process.argv[1]);" "$WORKER" >/dev/null 2>"$TMP/werr"; then
    echo "ok 4 - alhayat-class-room/index.js evaluates as a module (no reference to a binding before it is initialised)"
  else
    echo "FAIL 4 - alhayat-class-room/index.js does not evaluate: $(head -3 "$TMP/werr")"; fails=$((fails+1))
  fi
else
  echo "FAIL 4 - $WORKER is not in this tree, so the real file was not loaded"; fails=$((fails+1))
fi

# THE FIXTURE THAT MAKES CASE 4 FAIL. A rule that has never been seen refusing is not a rule, so the real file is
# copied, the exact bug is planted in the copy, and the same load must now fail. If this passes while case 4 passes,
# the instrument is reading something other than the file it claims to read.
if [ -f "$WORKER" ]; then
  cp "$WORKER" "$TMP/worker-broken.js"
  node -e '
    const fs=require("fs"); const f=process.argv[1]; let s=fs.readFileSync(f,"utf8");
    const before=s;
    s=s.replace(/const ENDED_WHY = "[^"]*";/, "const ENDED_WHY = ENDED_WHY;");
    if (s===before) { console.log("NO-PLANT"); process.exit(2); }
    fs.writeFileSync(f,s);
  ' "$TMP/worker-broken.js"; plant=$?
  if [ "$plant" = "2" ]; then
    echo "FAIL 5 - the bug could not be planted in the copy (the constant is not there to break), so case 4 is unproven"; fails=$((fails+1))
  elif node --input-type=module -e "await import(process.argv[1]);" "$TMP/worker-broken.js" >/dev/null 2>"$TMP/berr"; then
    echo "FAIL 5 - the copy with a self-referring constant LOADED, so case 4 proves nothing"; fails=$((fails+1))
  else
    grep -q "ReferenceError\|before initialization" "$TMP/berr" && echo "ok 5 - the same file with the bug planted fails to load, so case 4 can say no" || { echo "FAIL 5 - it failed for another reason: $(head -2 "$TMP/berr")"; fails=$((fails+1)); }
  fi
fi

[ $fails -eq 0 ] && echo "module-loads-before-use: 5 case(s) ok" || { echo "module-loads-before-use: $fails case(s) failed"; exit 1; }
