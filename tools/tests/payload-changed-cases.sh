#!/usr/bin/env bash
# Cases for tools/ci/payload-changed.sh, planted in a throwaway repository so each answer is produced by the
# condition it names rather than by whatever this checkout happens to contain.
set -u
S="$PWD/tools/ci/payload-changed.sh"
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
cd "$T" || exit 1
git init -q .; git config user.email t@t; git config user.name t
mkdir -p alhayat-room/app alhayat-room-android-src tools/ci .github/workflows
echo a > alhayat-room/app/chat.js; echo b > tools/ci/thing.sh; echo c > .github/workflows/w.yml
git add -A; git commit -qm one
BEFORE=$(git rev-parse HEAD)
fails=0
check() { # want, label, out
  got=$(printf '%s\n' "$3" | grep -m1 '^payload=' | cut -d= -f2)
  if [ "$got" = "$1" ]; then echo "ok   $2 -> payload=$got"; else echo "FAIL $2 -> payload=$got (wanted $1)"; fails=$((fails+1)); fi
}
# 1. a check changes, the payload does not
echo more >> tools/ci/thing.sh; git commit -qam two
out=$(bash "$S" "$BEFORE" HEAD); check false "a check-only change" "$out"
# 2. the page changes
echo more >> alhayat-room/app/chat.js; git commit -qam three
out=$(bash "$S" "$BEFORE" HEAD); check true "a change under alhayat-room/app" "$out"
# 3. the android shell changes
B2=$(git rev-parse HEAD); echo more > alhayat-room-android-src/x; git add -A; git commit -qm four
out=$(bash "$S" "$B2" HEAD); check true "a change under alhayat-room-android-src" "$out"
# 4. the workflow file alone changes - the case that started nothing before
B3=$(git rev-parse HEAD); echo more >> .github/workflows/w.yml; git commit -qam five
out=$(bash "$S" "$B3" HEAD); check false "a change to this workflow alone" "$out"
# 4b. the room's build script alone changes - it writes the page stamp, the worker cache name and the composed
#     document, so the deploy job that runs it has to run. Measured 2026-12-30: this answered false, and 50 of
#     the last 300 commits touching build.sh or deploy/ carried no app/ path.
mkdir -p alhayat-room
echo '#!/usr/bin/env bash' > alhayat-room/build.sh; git add -A; git commit -qm four-b
out=$(bash "$S" "$B3" HEAD); check true "a change to alhayat-room/build.sh alone" "$out"
# 4c. the room's Worker or its config alone changes - wrangler deploys it from this same job
B4=$(git rev-parse HEAD); mkdir -p alhayat-room/deploy/src; echo x > alhayat-room/deploy/src/room.js; git add -A; git commit -qm four-c
out=$(bash "$S" "$B4" HEAD); check true "a change under alhayat-room/deploy" "$out"
# 5. no before-commit (a dispatch): assume it moved rather than assume it did not
out=$(bash "$S" "" HEAD); check true "no before-commit" "$out"
# 6. a before-commit this clone does not hold: say so, do not guess 'no'
out=$(bash "$S" 0123456789012345678901234567890123456789 HEAD); check true "a before-commit that is not in the clone" "$out"
# 7. the sentence is printed either way - a bare true/false is not an answer a log can be read from. Its own
#    pair of commits, because every case above leaves a payload change behind it and B3..HEAD is no longer a
#    "nothing moved" range once 4b and 4c have run.
echo more >> tools/ci/thing.sh; git commit -qam seven
out=$(bash "$S" "$(git rev-parse HEAD^)" HEAD)
case "$out" in *"payload-changed: nothing under alhayat-room/app"*) echo "ok   a false answer says what it looked at";; *) echo "FAIL a false answer does not say what it looked at"; fails=$((fails+1));; esac
if [ "$fails" -eq 0 ]; then echo "payload-changed-cases: all cases ok"; exit 0; fi
echo "payload-changed-cases: $fails case(s) failed"; exit 1
