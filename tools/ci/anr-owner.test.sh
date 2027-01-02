#!/usr/bin/env bash
# THE RULE, NOT THE STRINGS: a log naming another process must not read as the app, and a log naming the app
# must still read as the app. Written after run 53288580799, where a "Pixel Launcher isn't responding" dialog
# was reported as LUCID failing to respond and the control build failed 35 checks on an image defect.
set -uo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.." || exit 3
OWNER=gate-common/anr-owner.sh
PKG=com.aethon.lucid
LABEL=LUCID
bad=0
ok(){ printf '%s %s\n' "$( [ "$1" = 0 ] && echo ok || echo FAIL )" "$2"; [ "$1" = 0 ] || bad=$((bad+1)); }
[ -f "$OWNER" ] || { ok 1 "there is an owner check to call ($OWNER is missing)"; echo; echo "$bad case(s) failed"; exit 1; }

# 1. THE CASE THIS WAS WRITTEN FOR: the launcher's dialog is not the app's.
OUT=$(bash "$OWNER" "Pixel Launcher isn't responding|Close app|Wait" "$PKG" "$LABEL")
ok $([ "$OUT" = "foreign:Pixel Launcher" ] && echo 0 || echo 1) "the launcher's ANR is foreign (got: $OUT)"

# 2. The app's own dialog still reads as ours - by label and by package.
OUT=$(bash "$OWNER" "LUCID isn't responding|Close app|Wait" "$PKG" "$LABEL")
ok $([ "$OUT" = "ours" ] && echo 0 || echo 1) "the app's own ANR, by label, is ours (got: $OUT)"
OUT=$(bash "$OWNER" "com.aethon.lucid is not responding|Close app|Wait" "$PKG" "$LABEL")
ok $([ "$OUT" = "ours" ] && echo 0 || echo 1) "the app's own ANR, by package, is ours (got: $OUT)"

# 3. A DIALOG THAT NAMES NOBODY IS UNKNOWN, NOT OURS. Guessing "ours" is how the original defect happened.
OUT=$(bash "$OWNER" "Not responding|Close app|Wait" "$PKG" "$LABEL")
ok $([ "$OUT" = "unknown" ] && echo 0 || echo 1) "a nameless dialog is unknown, not ours (got: $OUT)"

# 4. EMPTY IS UNKNOWN, NOT OURS.
OUT=$(bash "$OWNER" "" "$PKG" "$LABEL")
ok $([ "$OUT" = "unknown" ] && echo 0 || echo 1) "an empty read is unknown (got: $OUT)"

# 5. DISCRIMINATION: the launcher's dialog must not become ours just because our label appears in the same
#    dump elsewhere - the name before the verb is what decides.
OUT=$(bash "$OWNER" "Pixel Launcher isn't responding|Close app|Wait|LUCID" "$PKG" "$LABEL")
ok $([ "$OUT" = "foreign:Pixel Launcher" ] && echo 0 || echo 1) "another process's dialog is not ours even when our label is in the dump (got: $OUT)"

if [ "$bad" -eq 0 ]; then echo; echo "all cases pass"; else echo; echo "$bad case(s) failed"; fi
exit $([ "$bad" -eq 0 ] && echo 0 || echo 1)
