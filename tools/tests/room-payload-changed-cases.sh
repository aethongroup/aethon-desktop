#!/usr/bin/env bash
# Cases for tools/ci/room-payload-changed.py, so each answer is produced by the condition it names.
#
# WHAT THESE REPLACE. The old payload-changed-cases.sh proved a PATH list, and the path list is what failed on
# 2026-12-30: a push that changed only alhayat-room/build.sh or only alhayat-room/deploy deployed nothing. So
# the cases now pin the three questions the gate actually answers - the Worker, the shell, and the page by
# content id - plus the two ways it can fail to measure, each of which must deploy rather than skip.
set -u
S="$(cd "$(dirname "$0")/../.." && pwd)/tools/ci/room-payload-changed.py"
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
fails=0
check() { # want, label, out
  got=$(printf '%s\n' "$3" | grep -m1 '^payload=' | cut -d= -f2)
  if [ "$got" = "$1" ]; then echo "ok   $2 -> payload=$got"; else echo "FAIL $2 -> payload=$got (wanted $1)"; printf '%s\n' "$3" | sed 's/^/       /'; fails=$((fails+1)); fi
}
served() { printf '{"build": "%s", "generated": "2026-12-30T00:00:00Z"}\n' "$1" > "$T/served.json"; echo "$T/served.json"; }

# 1. a check-only change, and the site already serves this tree: nothing to publish
: > "$T/none.txt"
out=$(python3 "$S" --before a --head b --paths-file "$T/none.txt" --tree-id v1111 --served-file "$(served v1111)" --inputs-moved no)
check false "a check-only change, site serving this tree" "$out"
# 2. the same paths, but the site serves an older tree: this deploy has something to publish
out=$(python3 "$S" --before a --head b --paths-file "$T/none.txt" --tree-id v2222 --served-file "$(served v1111)" --inputs-moved no)
check true "a check-only change, site serving an older tree" "$out"
# 3. the Worker changes: it deploys by path, because its served state cannot be read without a credential
echo alhayat-room/deploy/src/room.js > "$T/worker.txt"
out=$(python3 "$S" --before a --head b --paths-file "$T/worker.txt" --tree-id v1111 --served-file "$(served v1111)" --inputs-moved no)
check true "a change under alhayat-room/deploy" "$out"
# 3b. THE CLOSURE THE ID CANNOT SEE. build.sh and content-id.json determine the served bytes without living in
#     the id's tree, so the gate asks the served document's own commit whether they moved after it. Both answers
#     are pinned here, because a closure that only ever says "moved" is not a comparison.
out=$(python3 "$S" --before a --head b --paths-file "$T/none.txt" --tree-id v1111 --served-file "$(served v1111)" --inputs-moved yes)
check true "build.sh/content-id.json moved since the served commit" "$out"
out=$(python3 "$S" --before a --head b --paths-file "$T/none.txt" --tree-id v1111 --served-file "$(served v1111)" --inputs-moved no)
check false "nothing moved since the served commit, and the id matches" "$out"
# 4. the Android shell changes: not served by this deploy, but apk-cut runs only behind it
echo alhayat-room-android-src/x > "$T/shell.txt"
out=$(python3 "$S" --before a --head b --paths-file "$T/shell.txt" --tree-id v1111 --served-file "$(served v1111)" --inputs-moved no)
check true "a change under alhayat-room-android-src" "$out"
# 5. the served document cannot be read: an unmeasured comparison deploys rather than skipping
out=$(python3 "$S" --before a --head b --paths-file "$T/none.txt" --tree-id v1111 --served-file "$T/does-not-exist.json")
check true "a served document that cannot be read" "$out"
# 6. no before-commit (a dispatch): assume it moved rather than assume it did not
out=$(python3 "$S" --before '' --head b --tree-id v1111 --served-file "$(served v1111)")
check true "no before-commit" "$out"
# 7. THE REAL DERIVATION, not the seam: the id this script computes for this checkout must equal itself, so
#    the comparison is proved against tools/release/build-id.py and not only against a value the cases typed.
real=$(python3 "$S" --before a --head b --paths-file "$T/none.txt" --served-file "$(served x)" --inputs-moved no | grep -o 'this tree is v[0-9a-f]*' | head -1 | awk '{print $4}')
if [ -z "$real" ]; then echo "FAIL the real derivation named no id"; fails=$((fails+1));
else
  out=$(python3 "$S" --before a --head b --paths-file "$T/none.txt" --served-file "$(served "$real")" --inputs-moved no)
  check false "the real content id against a document serving it" "$out"
fi
# 8. THE SERVED COMMIT IS NOT IN THE CLONE, WHICH IS THE NORMAL CASE IN CI. The checkout is shallow, and the
#    workflow fetches the BEFORE commit by name - but the commit the site says it serves is a third commit,
#    older than both. On the first run of this gate (52682928886) that made the closure unmeasured and
#    deployed on a push that changed nothing the site serves. The gate now fetches that one commit itself;
#    this case builds a real shallow clone, fetches only the before-commit the way the workflow does, and
#    requires the answer to come from the content rather than from "could not be fetched".
srcdir=$(mktemp -d)
( cd "$srcdir" && git init -q . && git config user.email t@t && git config user.name t \
  && mkdir -p alhayat-room/app && echo one > alhayat-room/app/x.js && echo '#!/usr/bin/env bash' > alhayat-room/build.sh \
  && git add -A && git commit -qm served && echo two > alhayat-room/app/x.js && git commit -qam before \
  && echo more > tools-ci-note.txt && git add -A && git commit -qm head )
C_SERVED=$(git -C "$srcdir" rev-parse HEAD~2); C_BEFORE=$(git -C "$srcdir" rev-parse HEAD^); C_HEAD=$(git -C "$srcdir" rev-parse HEAD)
shallow=$(mktemp -d)/clone
git clone -q --depth=1 "file://$srcdir" "$shallow" 2>/dev/null
git -C "$shallow" fetch -q --depth=1 origin "$C_BEFORE"
printf '{"build": "v1111", "commit": "%s", "generated": "2026-12-30T00:00:00Z"}\n' "$C_SERVED" > "$srcdir/served-old.json"
out=$(cd "$shallow" && python3 "$S" --before "$C_BEFORE" --head "$C_HEAD" --tree-id v1111 --served-file "$srcdir/served-old.json")
check false "a shallow clone whose served commit has to be fetched" "$out"
if git -C "$shallow" cat-file -e "$C_SERVED^{commit}" 2>/dev/null; then
  echo "ok   the served commit was fetched into the shallow clone"
else
  echo "FAIL the served commit was never fetched, so the answer above came from something else"; fails=$((fails+1))
fi
case "$out" in *"could not be fetched"*) echo "FAIL the answer still says the served commit could not be fetched"; fails=$((fails+1));; esac
# and a served commit that is nowhere in the remote: the answer must say so rather than skip
printf '{"build": "v1111", "commit": "0123456789abcdef0123456789abcdef01234567", "generated": "2026-12-30T00:00:00Z"}\n' > "$srcdir/served-absent.json"
out=$(cd "$shallow" && python3 "$S" --before "$C_BEFORE" --head "$C_HEAD" --tree-id v1111 --served-file "$srcdir/served-absent.json")
check true "a served commit that cannot be fetched" "$out"

if [ "$fails" -eq 0 ]; then echo "room-payload-changed-cases: all cases ok"; exit 0; fi
echo "room-payload-changed-cases: $fails case(s) failed"; exit 1
