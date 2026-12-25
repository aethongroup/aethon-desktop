#!/usr/bin/env bash
# promote-release.sh must build its URL out of ONE release id, or refuse and name what it got.
#
# Measured 2026-12-25 on run 51734987261 (ORION android, v0.6.22): the release was already public and complete, and
# the closing step died with
#   parse "https://api.github.com/repos/aethongroup/aethon-desktop/releases/\n496716196": net/url: invalid control
#   character in URL
# The id came from `gh api ... --paginate --jq "[...][0].id"`, which prints one answer PER PAGE - so a tag found on
# the second page yields a blank line and then the id, and the guard that compared the whole value against ""/null
# walked straight past it. gh then refused the URL, after the work had already succeeded.
#
# The stub below answers exactly that shape, and the case asserts the URL gh was handed carries no newline. That is
# the assertion that would have failed before the fix, and it does not depend on the network.
#
#   bash tests/promote-release-relid.sh     exit 0 = one id is taken from a two-line answer, and junk is refused
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
SRC="$ROOT/tools/release/promote-release.sh"
fails=0; cases=0
pass() { echo "PASS $1"; cases=$((cases + 1)); }
fail() { echo "FAIL $1 :: $2"; fails=$((fails + 1)); cases=$((cases + 1)); }
[ -f "$SRC" ] || { echo "FAIL: $SRC is missing"; exit 1; }

tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/bin" "$tmp/tools/release"
# THE REAL SCRIPT, WITH ITS NEIGHBOURS STUBBED. promote-release.sh runs assert-version-forward.mjs and
# publish-platforms.sh before it reaches the release id; neither is what this fixture is about, so both are stubbed
# and the file under test is copied byte for byte from the tree.
cp "$SRC" "$tmp/tools/release/promote-release.sh"
printf '#!/usr/bin/env bash\nexit 0\n' > "$tmp/tools/release/publish-platforms.sh"
printf '#!/usr/bin/env bash\nexit 0\n' > "$tmp/bin/node"
printf '#!/usr/bin/env bash\nexit 0\n' > "$tmp/tools/release/api-flags.sh"
chmod +x "$tmp/tools/release/publish-platforms.sh" "$tmp/bin/node" "$tmp/tools/release/api-flags.sh"
SRC="$tmp/tools/release/promote-release.sh"
cat > "$tmp/bin/gh" <<'STUB'
#!/usr/bin/env bash
# Record the URL of every call, then answer by shape. LIST_ANSWER is what the release list returns.
printf '%s\n' "$*" >> "$GH_LOG"
case "$*" in
  *"releases?per_page=100"*) printf '%s\n' "${LIST_ANSWER:-}" ; exit 0 ;;
  *"-X PATCH"*) echo '{}'; exit 0 ;;
  *"--jq .draft"*) echo 'false'; exit 0 ;;
  *) echo '{}'; exit 0 ;;
esac
STUB
chmod +x "$tmp/bin/gh"
export PATH="$tmp/bin:$PATH"
export GH_LOG="$tmp/gh.log"

run() { GH_LOG="$tmp/gh.log" LIST_ANSWER="$1" bash "$SRC" orion-android-v0.6.22 --repo o/n > "$tmp/out.txt" 2>&1; echo $?; }

: > "$tmp/gh.log"
rc=$(run "$(printf 'null\n496716196')")
if [ "$rc" = 0 ] && ! grep -q 'releases/.*496716196' "$tmp/gh.log"; then
  : # the URL assertion below is the real one
fi
if grep -qE 'releases/(null|)'"$" "$tmp/gh.log" || grep -q 'releases/[^0-9]*$' "$tmp/gh.log"; then
  fail "two-line answer" "a URL was built without an id: $(grep -o 'releases/[^ ]*' "$tmp/gh.log" | head -1)"
elif grep -q 'releases/496716196' "$tmp/gh.log"; then
  pass "a two-line answer is reduced to the one id, and the URL carries it alone"
else
  fail "two-line answer" "no URL named the id: $(cat "$tmp/gh.log" | head -3)"
fi

: > "$tmp/gh.log"
rc=$(run "null")
if [ "$rc" = 2 ] && grep -q 'could not be found' "$tmp/out.txt"; then pass "no id at all is refused as a read failure"
else fail "no id" "exit $rc: $(tail -2 "$tmp/out.txt")"; fi

: > "$tmp/gh.log"
rc=$(run "abc-not-an-id")
if [ "$rc" = 2 ] && grep -q 'not one id' "$tmp/out.txt"; then pass "a value that is not an id is refused, and named"
else fail "junk id" "exit $rc: $(tail -2 "$tmp/out.txt")"; fi

echo "---"
[ "$fails" -eq 0 ] || { echo "$fails of $cases case(s) failed"; exit 1; }
echo "all $cases cases behaved: one id out of two lines, and two refusals that name what came back"
