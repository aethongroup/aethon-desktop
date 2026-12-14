#!/usr/bin/env bash
# publish-gate.sh's self-test: every verdict it can reach, reached against a stub gh instead of a release.
#
# The gate decides whether a CORTEX release becomes public, and its own history is the argument for this file:
# for weeks it printed NOT PUBLISHING and exited 0 on every release, and nothing noticed because the only way
# to run it was against production. A gate whose refusals have never been seen to fire is a gate whose refusals
# are a guess.
#
# Three states, and the third is the one that gets skipped: the release exists (200), it does not (404), and
# this run cannot tell (anything else - a rate limit, a refused token, a dead network). A gate that reads "cannot
# tell" as "does not exist" publishes on a guess, and one that reads it as "exists" ships a draft it never
# checked. Both are here.
set -uo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
GATE="$HERE/../release/publish-gate.sh"
STUB="$HERE/stub-gh.sh"
[ -x "$STUB" ] || chmod +x "$STUB" 2>/dev/null || { echo "COULD-NOT-RUN: $STUB is not executable and could not be made so, so no case below would exercise anything"; exit 3; }
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
fails=0
say() { printf '%s\n' "$*"; }

# run_case <name> <expected exit> <expected fragment> -- then a scenario is written by the caller into $TMP/sc
run_case() {
  local name="$1" want_rc="$2" want_text="$3"
  : > "$TMP/sc/calls.log"
  local out rc
  out=$(cd "$TMP" && PATH="$TMP/bin:$PATH" GH_STUB_DIR="$TMP/sc" GITHUB_REPOSITORY="aethongroup/aethon-desktop" \
        FEED_BASE="https://feed.invalid" bash "$GATE" "cortex-desktop-v9.9.9" "9.9.9" 2>&1)
  rc=$?
  if [ "$rc" != "$want_rc" ]; then
    say "  FAIL $name: exit $rc, wanted $want_rc"
    say "$out" | sed 's/^/      /'
    fails=$((fails + 1)); return
  fi
  if ! printf '%s' "$out" | grep -qF -- "$want_text"; then
    say "  FAIL $name: exit $rc as expected, but nothing said '$want_text'"
    say "$out" | sed 's/^/      /'
    fails=$((fails + 1)); return
  fi
  say "  ok   $name"
}

mkdir -p "$TMP/bin" "$TMP/sc"
ln -sf "$STUB" "$TMP/bin/gh"

# A curl that answers what a case asks for, so the post-flip asset readback can be exercised without a release.
# CURLCASE=noanswer is a timeout: 000 through -w and a non-zero exit, which is what a real timeout looks like.
cat > "$TMP/bin/curl" <<'CURLSTUB'
#!/usr/bin/env bash
case "${CURLCASE:-ok}" in
  noanswer) printf 000; exit 28 ;;
  404) printf 404; exit 0 ;;
  *) printf 200; exit 0 ;;
esac
CURLSTUB
chmod +x "$TMP/bin/curl"

# 1. The read is refused. Not "absent": a refused read is about the token, and the gate must say so rather than
#    conclude anything about the release.
printf 'release view\t1\terr.txt\n' > "$TMP/sc/responses"
printf 'gh: API rate limit exceeded for installation (HTTP 403)\n' > "$TMP/sc/err.txt"
run_case "a refused read is a failed read, not an absent release" 1 "That is a failed read, not proof that the release is absent."

# 2. The read answers, but not with the field the gate needs. A missing isDraft is not false.
printf 'release view\t0\tnodraft.json\n' > "$TMP/sc/responses"
printf '{"assets":[]}\n' > "$TMP/sc/nodraft.json"
run_case "an unreadable isDraft is refused, not read as false" 1 "not true or false"

# 2b. A draft whose tag_name is a placeholder. The release is associated with no ref, so publishing it gives a
#     public release whose every asset URL answers 404 - Al-Hayat desktop 2.6.20 on 2026-12-14, where the mac leg
#     never got a runner, finalize refused, and the tag ref existed while tag_name stayed untagged-.
printf 'release view\t0\tuntagged.json\n' > "$TMP/sc/responses"
printf '{"assets":[],"isDraft":true,"tagName":"untagged-e4cf8f8bc68bcfc182c5"}\n' > "$TMP/sc/untagged.json"
run_case "a draft carrying a placeholder tag_name is refused before anything is published" 1 "tag_name is the placeholder"

# 2c. A draft carrying another tag's name: a download link built from the tag would point at a different release.
printf 'release view\t0\tothertag.json\n' > "$TMP/sc/responses"
printf '{"assets":[],"isDraft":true,"tagName":"cortex-desktop-v9.9.8"}\n' > "$TMP/sc/othertag.json"
run_case "a release carrying a different tag's name is refused" 1 "would point at a different release"

# 3. A real answer: a draft with nothing on it, and no published release of this product to compare against.
#    Every platform is owed, so the verdict is WAITING and the exit is 3 - the third ending, which is neither a
#    pass nor a failure.
printf 'release view cortex-desktop-v9.9.9\t0\tdraft.json\nrelease list\t0\tnone.json\n' > "$TMP/sc/responses"
printf '{"isDraft":true,"assets":[],"tagName":"cortex-desktop-v9.9.9"}\n' > "$TMP/sc/draft.json"
printf '[]\n' > "$TMP/sc/none.json"
run_case "an owed leg is WAITING with exit 3, not a failure" 3 "WAITING:"

# 4. The stub must not invent answers. A call the fixture does not describe is a finding, and the gate must not
#    read the stub's complaint as a verdict about the release.
printf 'release list\t0\tnone.json\n' > "$TMP/sc/responses"
printf '[]\n' > "$TMP/sc/none.json"
run_case "a call the fixture cannot describe is not answered" 1 "could not read"

if [ "$fails" -ne 0 ]; then
  say "SELF-TEST FAILED: $fails case(s)"
  exit 1
fi
# 4. A release that reaches the flip: every leg present, the tag name right, and the asset readback afterwards
#    giving no answer at all. A non-answer is not a broken release, so the gate must leave the public state
#    alone, exit 3 and say the state is unknown. The assertion that matters is in the calls log: no edit that
#    would hide the release.
cat > "$TMP/sc/full.json" <<'J'
{"isDraft":true,"tagName":"cortex-desktop-v9.9.9","body":"CORTEX 9.9.9\n","assets":[
{"name":"CORTEX-Linux-x86_64-9.9.9.AppImage"},{"name":"CORTEX-Linux-x86_64-9.9.9.AppImage.sha256"},
{"name":"CORTEX-Linux-x86_64-9.9.9.deb"},{"name":"CORTEX-Linux-x86_64-9.9.9.deb.sha256"},
{"name":"CORTEX-macOS-arm64.dmg"},{"name":"CORTEX-macOS-x64.dmg"},{"name":"CORTEX-9.9.9-mac.sha256"}]}
J
cat > "$TMP/sc/prev.json" <<'J'
{"isDraft":false,"tagName":"cortex-desktop-v9.9.8","assets":[
{"name":"CORTEX-Linux-x86_64-9.9.8.AppImage"},{"name":"CORTEX-Linux-x86_64-9.9.8.AppImage.sha256"},
{"name":"CORTEX-Linux-x86_64-9.9.8.deb"},{"name":"CORTEX-Linux-x86_64-9.9.8.deb.sha256"},
{"name":"CORTEX-macOS-arm64.dmg"},{"name":"CORTEX-9.9.8-mac.sha256"}]}
J
printf '{"isDraft":false,"tagName":"cortex-desktop-v9.9.8-r1","assets":[{"name":"CORTEX-Setup-9.9.8-1.exe"},{"name":"CORTEX-Setup-9.9.8-1.exe.sha256"}]}\n' > "$TMP/sc/win8.json"
cat > "$TMP/sc/win.json" <<'J'
{"isDraft":false,"tagName":"cortex-desktop-v9.9.9-r1","body":"Windows installer. This build packages live web build `v1234567`.","assets":[{"name":"CORTEX-Setup-9.9.9-1.exe"},{"name":"CORTEX-Setup-9.9.9-1.exe.sha256"}]}
J
printf '[{"tagName":"cortex-desktop-v9.9.8","isDraft":false},{"tagName":"cortex-desktop-v9.9.8-r1","isDraft":false},{"tagName":"cortex-desktop-v9.9.9-r1","isDraft":false}]\n' > "$TMP/sc/list.json"
# Every line repeats: the gate reads the same list in three steps and one release per sampled tag, and a
# scenario consumed in order would answer the later steps with the wrong payload.
{
  printf 'release view cortex-desktop-v9.9.9-r1\t0\twin.json\trepeat\n'
  printf 'release view cortex-desktop-v9.9.8-r1\t0\twin8.json\trepeat\n'
  printf 'release view cortex-desktop-v9.9.9\t0\tfull.json\trepeat\n'
  printf 'release view cortex-desktop-v9.9.8\t0\tprev.json\trepeat\n'
  printf 'release list\t0\tlist.json\trepeat\n'
  printf 'release edit\t0\t-\trepeat\n'
  printf 'release download cortex-desktop-v9.9.9-r1\t0\t-\tdownload,repeat\n'
  printf 'git/ref/tags/cortex-desktop-v9.9.9-r1\t0\tref.json\trepeat\n'
  printf 'contents/cortex/desk-src/package.json\t0\tpkg.json\trepeat\n'
  printf 'contents/cortex/site-src/public/version.json\t0\twebver.json\trepeat\n'
} > "$TMP/sc/responses"
printf '{"object":{"sha":"0123456789abcdef0123456789abcdef01234567","type":"commit"}}\n' > "$TMP/sc/ref.json"
printf '{"version":"9.9.9"}\n' > "$TMP/sc/pkg.json"
printf '{"build":"v1234567","version":"9.9.9","product":"cortex"}\n' > "$TMP/sc/webver.json"
export CURLCASE=noanswer
run_case "a readback that gave no answer is a could-not-run and leaves the release public" 3 "public state is unknown"
if grep -q 'draft=true' "$TMP/sc/calls.log"; then
  say "  FAIL a non-answer pulled the release back to draft: $(grep 'draft=true' "$TMP/sc/calls.log" | head -1)"
  fails=$((fails + 1))
else
  say "  ok   a non-answer did not touch the draft state"
fi
# 5. And the other side of it: a definite 404 is a measured failure, so the release is pulled back to draft and
#    the gate fails. Same fixture, one different answer.
export CURLCASE=404
run_case "a definite 404 pulls the release back to draft and fails" 1 "pulled back to draft"
if grep -q 'draft=true' "$TMP/sc/calls.log"; then
  say "  ok   a definite 404 flipped the release back to draft"
else
  say "  FAIL a definite 404 did not flip the release back to draft"
  fails=$((fails + 1))
fi
unset CURLCASE

say "self-test: a refused read, an unreadable isDraft, an owed leg and an undescribed call all reach their own verdict"
exit 0
