#!/usr/bin/env bash
# THE GUARD MUST FOLLOW THE RECORD, IN BOTH DIRECTIONS.
#
# tools/release/id-shape.sh is the one place a workflow asks "is this value one of this product's ids", and its
# width comes from tools/release/content-id.json. A test that only checks the width the record happens to hold
# today would pass while the record moved - the failure mode this whole family of guards was built to end. So
# case 4 EDITS the record in a temp copy and asks again: at 11 the eleven-hex value must be accepted and the
# twelve-hex one refused, which proves the guard reads the number rather than carrying its own.
#
#   bash tools/ci/id-shape.test.sh
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
GUARD="$REPO/tools/release/id-shape.sh"
RECORD="$REPO/tools/release/content-id.json"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
ran=0; bad=0
t() { ran=$((ran+1)); if [ "$1" = "0" ]; then echo "PASS: $2"; else echo "FAIL: $2"; bad=$((bad+1)); fi; }
# run the guard and keep its code, so a could-not-run cannot pass as an accept
code_of() { "$@" >/dev/null 2>&1; echo $?; }

[ -x "$GUARD" ] || { echo "FAIL: $GUARD is not executable"; exit 1; }
[ -f "$RECORD" ] || { echo "FAIL: $RECORD is missing, so there is nothing to read a width from"; exit 1; }

# 1. the real record: cortex declares 12, and the stamp the cut refused is accepted
c=$(code_of bash "$GUARD" --record "$RECORD" --kind content --product cortex --value vdbb5110ba951)
t "$c" "cortex's twelve-hex stamp is accepted (the value run 52637413912 refused)"

# 2. and a value one hex short of the declared width is refused, by name
out=$(bash "$GUARD" --record "$RECORD" --kind content --product cortex --value vdbb5110ba95 2>&1); c=$?
t "$([ "$c" = "1" ] && printf 0 || printf 1)" "a value one hex short of the declared width is refused"
t "$(printf '%s' "$out" | grep -q 'publishes 12 hex' && printf 0 || printf 1)" "the refusal names the width and the record"

# 3. a product at seven keeps seven: forge's published ids are seven and must not be widened by a guard
c=$(code_of bash "$GUARD" --record "$RECORD" --kind content --product forge --value v736e9b0)
t "$c" "forge's seven-hex id is accepted"
c=$(code_of bash "$GUARD" --record "$RECORD" --kind content --product forge --value v736e9b0a)
t "$([ "$c" = "1" ] && printf 0 || printf 1)" "forge's id at eight is refused, because its published history is seven"

# 4. THE RECORD MOVES AND THE GUARD FOLLOWS IT, both directions
node -e '
const fs=require("fs");
const d=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));
d.products.cortex=11;
fs.writeFileSync(process.argv[2], JSON.stringify(d,null,1));
' "$RECORD" "$TMP/edited.json" || { echo "FAIL: could not write the edited record"; exit 1; }
c=$(code_of bash "$GUARD" --record "$TMP/edited.json" --kind content --product cortex --value vdbb5110ba95)
t "$c" "with the record edited to 11, the eleven-hex value is accepted"
c=$(code_of bash "$GUARD" --record "$TMP/edited.json" --kind content --product cortex --value vdbb5110ba951)
t "$([ "$c" = "1" ] && printf 0 || printf 1)" "with the record edited to 11, the twelve-hex value is refused"

# 5. the label identity is its own width and is not the content width
c=$(code_of bash "$GUARD" --record "$RECORD" --kind label --value 1a2b3c4d)
t "$c" "an eight-hex label is accepted at label_hex"
c=$(code_of bash "$GUARD" --record "$RECORD" --kind label --value vdbb5110ba951)
t "$([ "$c" = "1" ] && printf 0 || printf 1)" "a twelve-hex content id is refused as a label"

# 6. a product the record does not name uses the declared default, not a hardcoded one
c=$(code_of bash "$GUARD" --record "$RECORD" --kind content --product nosuchproduct --value vdbb5110ba951)
t "$c" "a product the record does not name falls back to the declared hex width"

# 7. an unreadable record is could-not-run, never an accept
c=$(code_of bash "$GUARD" --record "$TMP/absent.json" --kind content --product cortex --value vdbb5110ba951)
t "$([ "$c" = "3" ] && printf 0 || printf 1)" "a missing record is could-not-run (3), not an accept"

# 8. --width answers with the declared number
w=$(bash "$GUARD" --record "$RECORD" --width --kind content --product cortex 2>/dev/null)
t "$([ "$w" = "12" ] && printf 0 || printf 1)" "--width prints the declared width (cortex: 12, read $w)"

echo "id-shape: $ran case(s), $bad failed"
[ "$bad" = "0" ] || exit 1
