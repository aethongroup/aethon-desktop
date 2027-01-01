#!/usr/bin/env bash
# replace-stale-draft.test.sh - the fixture the rule needs before it deletes anything.
#
# Case 1 is the one that matters: a tag left behind by a failed publish is removed so the next create puts the
# tag on the commit being published. Measured 2026-12-30 on nur-android-v1.0.21: the tag named cb98e139a while
# the APK said 959b29de5, and `gh release create --target` cannot move a tag that already exists.
set -uo pipefail
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
pass=0; fail=0
ok() { echo "  ok   - $1"; pass=$((pass+1)); }
no() { echo "  FAIL - $1"; fail=$((fail+1)); }

mkdir -p "$work/bin"
cat > "$work/bin/gh" <<'STUB'
#!/usr/bin/env bash
# The calls this script makes, answered from files in $STUB:
#   ref       the tag's commit (absent = 404)
#   ref_fail  present = the tag read fails with a 502
#   releases  the releases JSON
#   deleted   one line per DELETE
S="${STUB:?}"
log() { printf '%s\n' "$*" >> "$S/deleted"; }
case "$*" in
  *"git/ref/tags/"*)
    if [ -f "$S/ref_fail" ]; then echo "HTTP 502: Bad Gateway" >&2; exit 1; fi
    if [ -f "$S/ref_after" ]; then cat "$S/ref_after"; exit 0; fi
    if [ -f "$S/ref" ]; then cat "$S/ref"; exit 0; fi
    echo "gh: Not Found (HTTP 404)" >&2; exit 1 ;;
  *"releases?per_page=100"*)
    if [ -f "$S/releases" ]; then cat "$S/releases"; else echo '[]'; fi; exit 0 ;;
  *"-X DELETE"*"releases/"*) log "release ${*/releases\//}"; exit 0 ;;
  *"-X DELETE"*"git/refs/tags/"*) log "tag ${*/git\/refs\/tags\//}"; exit 0 ;;
  *"-X PATCH"*"git/refs/tags/"*) sha=$(printf '%s' "$*" | grep -o 'sha=[0-9a-f]\{40\}' | head -1 | cut -d= -f2); printf '%s\n' "$sha" > "$S/ref_after"; printf '%s\n' "moved $sha" >> "$S/moved"; exit 0 ;;
  *) echo "gh: unexpected call: $*" >&2; exit 1 ;;
esac
STUB
chmod +x "$work/bin/gh"
export PATH="$work/bin:$PATH"

run() { STUB="$work" bash "$here/replace-stale-draft.sh" nur-android-v1.0.21 --repo acme/repo --commit abc123; }

echo "1. no tag at all is not a leftover"
rm -f "$work/ref" "$work/releases" "$work/deleted"
out=$(run); rc=$?
[ "$rc" = 0 ] && printf '%s' "$out" | grep -q 'no tag' && ok "exit 0, nothing deleted" || no "rc=$rc out=$out"

echo "2. a tag that already names this commit is left alone"
printf 'abc123\n' > "$work/ref"; : > "$work/deleted"
out=$(run); rc=$?
[ "$rc" = 0 ] && [ ! -s "$work/deleted" ] && ok "exit 0 and nothing deleted" || no "rc=$rc deleted=$(cat "$work/deleted" 2>/dev/null)"

echo "3. THE CASE THAT MATTERS: a leftover tag with no release is removed"
printf 'oldsha\n' > "$work/ref"; printf '[]\n' > "$work/releases"; : > "$work/deleted"
out=$(run); rc=$?
[ "$rc" = 0 ] && grep -q 'tag .*nur-android-v1.0.21' "$work/deleted" && ok "exit 0 and the tag was deleted" \
  || no "rc=$rc deleted=$(cat "$work/deleted") out=$out"

echo "4. a draft release and its tag are both removed, the release first"
printf 'oldsha\n' > "$work/ref"
printf '[{"id":42,"tag_name":"nur-android-v1.0.21","draft":true,"assets":[{"name":"Nour.apk"}]}]\n' > "$work/releases"
: > "$work/deleted"
out=$(run); rc=$?
first=$(sed -n 1p "$work/deleted"); n=$(grep -c . "$work/deleted")
case "$first" in
  *release*) order=release-first ;;
  *) order=wrong ;;
esac
[ "$rc" = 0 ] && [ "$n" = 2 ] && [ "$order" = release-first ] && ok "exit 0, the draft first and then the tag" \
  || no "rc=$rc n=$n order=$order deleted=$(tr '\n' '|' < "$work/deleted") out=$out"

echo "5. a PUBLISHED release is never touched, and the run refuses by name"
printf 'oldsha\n' > "$work/ref"
printf '[{"id":42,"tag_name":"nur-android-v1.0.21","draft":false,"assets":[{"name":"Nour.apk"}]}]\n' > "$work/releases"
: > "$work/deleted"
out=$(run); rc=$?
[ "$rc" = 1 ] && [ ! -s "$work/deleted" ] && printf '%s' "$out" | grep -q 'PUBLISHED' \
  && ok "exit 1, nothing deleted, the sentence says published" || no "rc=$rc deleted=$(cat "$work/deleted") out=$out"

echo "6. a tag read that fails is could-not-run, never 'nothing there'"
printf 'oldsha\n' > "$work/ref"; touch "$work/ref_fail"; : > "$work/deleted"
out=$(run); rc=$?
rm -f "$work/ref_fail"
case "$out" in *COULD-NOT-RUN*) ;; *) rc=99 ;; esac
[ "$rc" = 3 ] && [ ! -s "$work/deleted" ] && ok "exit 3 with a named reason" || no "rc=$rc out=$out"

echo "7. the publish step calls this before it creates the release"
if grep -q 'replace-stale-draft.sh' "$here/../../.github/workflows/nur-android.yml"; then
  ok "nur-android.yml calls it"
else
  no "nur-android.yml does not call it, so tonight's leftover would happen again"
fi

echo "8. THE PUBLISHED CASE: a body that names one commit moves the tag onto it, and nothing else is touched"
BODY_OK='[{"id":42,"tag_name":"nur-android-v1.0.21","draft":false,"assets":[{"name":"Nour.apk"}],"body":"Built from aethongroup/aethon-desktop at 959b29de5696d0348ff26dfb2f297bc35e5092e8, audited before publication: nothing."}]'
printf 'cb98e139abaa\n' > "$work/ref"; printf '%s\n' "$BODY_OK" > "$work/releases"
rm -f "$work/ref_after"
: > "$work/deleted"; : > "$work/moved"
out=$(STUB="$work" bash "$here/replace-stale-draft.sh" nur-android-v1.0.21 --repo acme/repo --published-tag-only --reason "1.0.21: the tag was left by a failed publish and the body names the build" ); rc=$?
[ "$rc" = 0 ] && grep -q '959b29de5696d0348ff26dfb2f297bc35e5092e8' "$work/moved" && [ ! -s "$work/deleted" ] \
  && printf '%s' "$out" | grep -q 'MOVED: nur-android-v1.0.21 now names' \
  && ok "exit 0, the tag moved to the body's commit, nothing deleted" || no "rc=$rc moved=$(cat "$work/moved") deleted=$(cat "$work/deleted") out=$out"

echo "9. a published body that names no commit moves nothing"
printf 'cb98e139abaa\n' > "$work/ref"; rm -f "$work/ref_after"
printf '[{"id":42,"tag_name":"nur-android-v1.0.21","draft":false,"assets":[],"body":"No commit here."}]\n' > "$work/releases"
: > "$work/moved"
out=$(STUB="$work" bash "$here/replace-stale-draft.sh" nur-android-v1.0.21 --repo acme/repo --published-tag-only --reason "x" ); rc=$?
[ "$rc" = 1 ] && [ ! -s "$work/moved" ] && printf '%s' "$out" | grep -q 'names no 40-hex commit' \
  && ok "exit 1, nothing moved" || no "rc=$rc moved=$(cat "$work/moved") out=$out"

echo "10. a body that names two commits is ambiguous, and nothing moves"
printf '[{"id":42,"tag_name":"nur-android-v1.0.21","draft":false,"assets":[],"body":"Built from 1111111111111111111111111111111111111111 and from 2222222222222222222222222222222222222222."}]\n' > "$work/releases"
: > "$work/moved"
out=$(STUB="$work" bash "$here/replace-stale-draft.sh" nur-android-v1.0.21 --repo acme/repo --published-tag-only --reason "x" ); rc=$?
[ "$rc" = 1 ] && [ ! -s "$work/moved" ] && printf '%s' "$out" | grep -q 'names 2 different commits' \
  && ok "exit 1, nothing moved" || no "rc=$rc out=$out"

echo "11. a published move without a reason is refused"
printf '%s\n' "$BODY_OK" > "$work/releases"; : > "$work/moved"
out=$(STUB="$work" bash "$here/replace-stale-draft.sh" nur-android-v1.0.21 --repo acme/repo --published-tag-only ); rc=$?
[ "$rc" = 1 ] && [ ! -s "$work/moved" ] && printf '%s' "$out" | grep -q 'needs a --reason' \
  && ok "exit 1, nothing moved" || no "rc=$rc out=$out"

echo "12. a --commit that disagrees with the body is refused"
: > "$work/moved"
out=$(STUB="$work" bash "$here/replace-stale-draft.sh" nur-android-v1.0.21 --repo acme/repo --published-tag-only --commit abc123 --reason "x" ); rc=$?
[ "$rc" = 1 ] && [ ! -s "$work/moved" ] && printf '%s' "$out" | grep -q 'disagrees with the commit the release' \
  && ok "exit 1, nothing moved" || no "rc=$rc out=$out"

echo "13. the ordinary mode still refuses a published release, so the narrow mode cannot be reached by accident"
: > "$work/moved"; : > "$work/deleted"
out=$(run); rc=$?
[ "$rc" = 1 ] && [ ! -s "$work/moved" ] && [ ! -s "$work/deleted" ] && printf '%s' "$out" | grep -q 'PUBLISHED' \
  && ok "exit 1, nothing moved, nothing deleted" || no "rc=$rc out=$out"

echo
echo "replace-stale-draft: $pass passed, $fail failed"
[ "$fail" = 0 ]
