#!/usr/bin/env bash
# THE MACOS REASON COMES FROM THE RUN, AND NEVER FROM SILENCE.
#
# Four products sat with "incomplete: mac" and no reason: cortex stopped dispatching its mac lane after
# 5.162.21, lucid's mac lane has failed since 12-07, alhayat-room has seven cuts with no dmg. mac_unrun_note is
# an input, and every caller left it empty, so the bodies said nothing. This drives the function the workflow
# uses, out of the workflow file itself, through the four states a run can be in.
#
# Exit 0 when every state produces a sentence naming its own cause, 1 when one does not, 3 when the fixture
# could not be built.

set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
WF="$ROOT/.github/workflows/desktop-release.yml"
[ -r "$WF" ] || { echo "COULD-NOT-RUN: $WF is not readable"; exit 3; }

TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
fails=0
ok()  { echo "PASS: $*"; }
bad() { echo "FAIL: $*"; fails=$((fails+1)); }

python3 - "$WF" > "$TMP/fn.sh" <<'PY'
import sys
lines = open(sys.argv[1], encoding='utf-8').read().split('\n')
start = next(i for i, l in enumerate(lines) if l.strip() == 'mac_unrun_note() {')
out = [lines[start].strip()]
for l in lines[start+1:]:
    if l.strip() == '}':
        out.append('}'); break
    out.append(l[10:] if l.startswith(' ' * 10) else l.strip())
print('\n'.join(out))
PY
[ -s "$TMP/fn.sh" ] || { echo "COULD-NOT-RUN: the note function could not be read out of $WF"; exit 3; }

# A feed that names a previous mac version, so the "last version that carried a dmg" clause is real.
mkdir -p "$TMP/bin"
cat > "$TMP/bin/curl" <<'CURL'
#!/usr/bin/env bash
echo '{"products":{"demo":{"platforms":{"mac":{"version":"2.2.86"}}}}}'
CURL
chmod +x "$TMP/bin/curl"
export PATH="$TMP/bin:$PATH" SLUG=demo FEED_BASE=http://fixture.invalid

run() { # <mac result> -> sets note
  MAC_UNRUN_NOTE=""
  out=$(MAC_RESULT="$1" bash -c '. "$1"; mac_unrun_note; printf "%s" "$MAC_UNRUN_NOTE"' _ "$TMP/fn.sh" 2>&1)
  note="$out"
}

run skipped
case "$note" in *"not dispatched for this cut"*) ok "a leg that never ran says it was not dispatched";; *) bad "skipped produced: $note";; esac
run failure
case "$note" in *"ran and failed"*) ok "a leg that ran and failed says so";; *) bad "failure produced: $note";; esac
run cancelled
case "$note" in *"ended 'cancelled'"*) ok "a cancelled leg names its own conclusion";; *) bad "cancelled produced: $note";; esac
run ""
case "$note" in *"does not say what happened"*) ok "a run that says nothing gets 'unknown', never silence";; *) bad "empty produced: $note";; esac
case "$note" in *"2.2.86"*) ok "and every case names the last version that carried a Mac download";; *) bad "the last good version is missing: $note";; esac

if [ "$fails" = "0" ]; then echo "fixture passed: 5 case(s), the workflow's own function"; exit 0; fi
echo "FIXTURE FAILED: $fails case(s)"; exit 1
