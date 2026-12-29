#!/usr/bin/env bash
# The hub's publish step must refuse a tag that already exists, and say why.
#
# Measured 2026-12-21: this step used to run `gh release upload "$TAG" artifacts/* --clobber` when the
# release was there. A republish at 1.1.20 replaced all four hub assets, and the download page's gate then
# reported every recorded hash for hub-v1.1.20 wrong - windows was 87569589 bytes and became 87569785, and
# nothing recorded the first file. The gate catching it afterwards is worse than the upload refusing, so
# this test runs the workflow's own Publish step, extracted from the file, against a gh that answers the
# way the API would.
#
# The step's two `${{ needs.version.outputs.* }}` expressions are substituted with the values that job
# would produce; everything else runs as shipped, including the artifact glob and the notes path.
set -uo pipefail
cd "$(dirname "$0")/../.." || exit 2
WF=.github/workflows/datum-hub.yml

extract() {
  awk '
    /^      - name: Publish$/ { inp = 1; next }
    inp && /^        run: \|$/ { body = 1; next }
    body {
      if ($0 ~ /^[ ]{0,8}[^ ]/ || $0 ~ /^      - /) exit
      sub(/^          /, "")
      print
    }
  ' "$WF"
}

STEP=$(extract)
[ -n "$STEP" ] || { echo "COULD-NOT-RUN: the Publish step could not be extracted from $WF, so nothing was proved"; exit 3; }

# The expressions are hoisted into variables so no apostrophe sits inside a ${...} expansion: the lint cannot
# tell a paired pattern quote from an unpaired one, and a hoisted value keeps both the meaning and the rule.
TAG_EXPR='${{ needs.version.outputs.tag }}'
VER_EXPR='${{ needs.version.outputs.version }}'
STEP=${STEP//"$TAG_EXPR"/hub-v1.1.21}
STEP=${STEP//"$VER_EXPR"/1.1.21}

T=$(mktemp -d); F=0
mkdir -p "$T/bin" "$T/artifacts" "$T/datum-hub"
: > "$T/artifacts/DATUM-1.1.21-Setup.exe"
printf 'notes\n' > "$T/datum-hub/RELEASE-NOTES.md"
: > "$T/android-note.md"
cp /tmp/android-note.md "$T/" 2>/dev/null || true
cat > "$T/bin/gh" <<'GH'
#!/usr/bin/env bash
echo "$*" >> "$GH_LOG"
case "$1 $2" in
  "release view")
    if [ "${TAG_EXISTS:-no}" = "yes" ]; then exit 0; else echo "release not found" >&2; exit 1; fi ;;
  *) exit 0 ;;
esac
GH
chmod +x "$T/bin/gh"

run() { # <tag-exists> -> exit code, log in $T/log, output in $T/out
  : > "$T/log"
  ( cd "$T" && PATH="$T/bin:$PATH" GH_LOG="$T/log" TAG_EXISTS="$1" ANDROID_RESULT=success \
      bash -c "$STEP" ) > "$T/out" 2>&1
  echo $?
}

ok() { echo "PASS: $*"; }
bad() { echo "SELF-TEST FAIL: $*"; F=$((F+1)); }

# 1. The tag exists: refuse, name it, and upload nothing.
rc=$(run yes)
[ "$rc" = "1" ] && ok "an existing tag is refused (exit 1)" || bad "an existing tag exited $rc, wanted 1: $(tail -2 "$T/out")"
grep -q 'hub-v1.1.21 already exists' "$T/out" && ok "the refusal names the tag" || bad "the refusal does not name the tag: $(tail -2 "$T/out")"
grep -q 'new build needs a new name' "$T/out" && ok "the refusal says what to do instead" || bad "the refusal does not say what to do: $(tail -2 "$T/out")"
grep -q '^release upload' "$T/log" && bad "it uploaded to an existing tag: $(cat "$T/log")" || ok "nothing was uploaded to an existing tag"
grep -q '^release create' "$T/log" && bad "it tried to create a tag that exists: $(cat "$T/log")" || ok "no create was attempted for an existing tag"

# 2. The tag does not exist: it creates it, and it does not take the refusal branch. The step carries on
# after the create into the publish and read-back that need the repository, so the exit code is not what
# this case is about - the branch taken is, and that is what is asserted.
rc=$(run no)
grep -q '^release create hub-v1.1.21' "$T/log" && ok "it created the new tag" || bad "no create for a new tag: $(cat "$T/log")"
grep -q 'already exists' "$T/out" && bad "it took the refusal branch for a tag that does not exist" || ok "it did not refuse a tag that does not exist"
grep -q '^release upload' "$T/log" && bad "it uploaded separately for a new tag: $(cat "$T/log")" || ok "no separate upload on the create path"

rm -rf "$T"
if [ "$F" -gt 0 ]; then echo "datum-hub publish: $F failure(s)"; exit 1; fi
echo "datum-hub publish: an existing tag is refused and named, and a new one is created"
