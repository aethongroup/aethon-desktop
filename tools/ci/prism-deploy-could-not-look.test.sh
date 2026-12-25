#!/usr/bin/env bash
# A RATE LIMIT AND A REFUSAL MUST NOT WEAR THE SAME COLOUR.
#
# Measured 2026-12-22 in run 50998079669: the published-release check could not read GitHub's release list
# ("(HTTP 403): API rate limit exceeded for installation"), said so in as many words - "COULD NOT LOOK ...
# was not measured" - and the deploy step then printed a FAIL sentence and exited 1. Two hours earlier the
# same step had refused honestly and named the newest published release, prism-android-v1.0.154. The two
# runs were indistinguishable in the dashboard, so a lane reading it could not tell "PRISM advertises a
# build nobody can install" from "nobody could ask GitHub anything".
#
# This fixture feeds the real gate a 403 through a stub gh and asserts the whole path: the gate answers
# COULD-NOT-LOOK (3), gate-exit.sh carries that number and the gate's own sentence into the step, and the
# step still stops. It also asserts deploy-prism.sh routes its case 3 through gate-exit.sh, because the
# defect was in that one line and nothing else would catch it coming back.
#
# Exit 0 when all of that holds, 1 when it does not, 3 when the fixture could not be built.

set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
GATE="$ROOT/tools/release/version-has-release.sh"
EXIT="$ROOT/tools/release/gate-exit.sh"
DEPLOY="$ROOT/tools/release/deploy-prism.sh"
for f in "$GATE" "$EXIT" "$DEPLOY"; do
  [ -r "$f" ] || { echo "COULD-NOT-RUN: $f is not readable"; exit 3; }
done

TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
fails=0
ok()  { echo "PASS: $*"; }
bad() { echo "FAIL: $*"; fails=$((fails+1)); }

# THE STUB GH ANSWERS LIKE A RATE-LIMITED INSTALLATION: a 403 with GitHub's own words, on stdout, exit 1.
mkdir -p "$TMP/bin"
cat > "$TMP/bin/gh" <<'GH'
#!/usr/bin/env bash
echo '{"message":"API rate limit exceeded for installation. (HTTP 403)","status":"403"}'
exit 1
GH
chmod +x "$TMP/bin/gh"

LOG="$TMP/gate.log"
PATH="$TMP/bin:$PATH" bash "$GATE" --version 1.0.155 --product prism --repo aethongroup/aethon-desktop > "$LOG" 2>&1
rc=$?
[ "$rc" = "3" ] || { bad "the gate answered $rc on an unreadable release list, and 3 is the only code that means 'could not look'"; }
grep -q 'COULD NOT LOOK' "$LOG" || bad "the gate did not say COULD NOT LOOK in its own words: $(tail -2 "$LOG" | tr '\n' ' ')"
[ "$fails" -eq 0 ] && ok "a 403 from the release list is COULD-NOT-LOOK (3), not a refusal"

# AND THE STEP CARRIES IT. gate-exit.sh must name the number and the gate's sentence, and must not pass.
out=$(bash "$EXIT" "whether PRISM 1.0.155 has anything installable behind it" 3 "$LOG" 2>&1); erc=$?
[ "$erc" != "0" ] || bad "gate-exit.sh passed a step whose gate could not look; a 3 is not a green"
printf '%s' "$out" | grep -q 'exit 3' || bad "gate-exit.sh did not print the number 3, so the reader cannot tell it from a refusal: $out"
printf '%s' "$out" | grep -q 'COULD NOT LOOK' || bad "gate-exit.sh did not carry the gate's own sentence into the step: $out"
[ "$fails" -eq 0 ] && ok "the step fails, and says exit 3 with the gate's own sentence"

# AND THE DEPLOY PATH USES IT. This is the line the defect lived in.
#
# THE ARM, NOT THE ONE LINE THAT OPENS IT. This read `awk '/^  3\)/ {print}'` and grepped that single line for
# gate-exit.sh, so an arm that opens with its own sentence and calls the gate on the next line was reported as a
# regression - measured 2026-12-25 on deploy-prism.sh, whose 3) arm says PRISM-STOP-AT-DEPLOY on line 706 and
# calls gate-exit.sh on 707. The check now reads the arm's whole body, from `3)` to its `;;`.
arm=$(awk '/^  3\)/ {inarm=1} inarm {print} inarm && /;;/ {exit}' "$DEPLOY")
if printf '%s' "$arm" | grep -q 'gate-exit.sh'; then
  ok "deploy-prism.sh routes its could-not-look arm through gate-exit.sh"
else
  bad "deploy-prism.sh turns a could-not-look into a bare FAIL again: its 3) arm does not call gate-exit.sh"
fi

# AND THE CHECK STILL REFUSES THE ARM IT IS ABOUT. A widened check that passes everything is worse than the narrow
# one it replaced, so this plants the defect: the same file with the gate-exit call cut out of that arm.
PLANTED="$TMP/deploy-prism-no-gate-exit.sh"
awk '/^  3\)/ {inarm=1} inarm && /gate-exit\.sh/ {next} {print} inarm && /;;/ {inarm=0}' "$DEPLOY" > "$PLANTED"
planted_arm=$(awk '/^  3\)/ {inarm=1} inarm {print} inarm && /;;/ {exit}' "$PLANTED")
if printf '%s' "$planted_arm" | grep -q 'gate-exit.sh'; then
  bad "the planted arm with no gate-exit call was still called covered, so this check cannot fail"
else
  ok "an arm with no gate-exit call is still refused"
fi

if [ "$fails" -gt 0 ]; then echo "FAILED: $fails case(s)"; exit 1; fi
echo "PASSED: a 403 is could-not-look (3), the step carries the number and the sentence, and the deploy path uses it"
