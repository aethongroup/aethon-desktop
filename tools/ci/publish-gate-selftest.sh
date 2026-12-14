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
say "self-test: a refused read, an unreadable isDraft, an owed leg and an undescribed call all reach their own verdict"
exit 0
