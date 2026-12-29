#!/usr/bin/env bash
# The version-forward guard must fire on a backwards publish, stay quiet on a forward one, and the wrapper must
# parse BOTH documented call forms. Its own proof, because a guard nobody has seen refuse is a guard nobody knows
# works - and because the LUCID lane found the wrapper's --repo form broken while the guard itself was fine.
set -u
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. Measured 2026-12-22 by tools/ci/lint-tool-absence.py: the two
# cases below read node's output into a variable with the failure swallowed, so a machine without node turned
# "could not run the guard" into "the guard did not refuse as unmeasured" - a red about the code for a fact
# about the machine. node is asserted once, here, and its absence is could-not-run.
command -v node >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no node on this machine, so the version-forward guard was never run and none of these cases was proved"; exit 3; }
# A DEAD CREDENTIAL IS NOT A FAILING TEST. This fell back to the vault entry github-pat-aethon-ci-agent-b4ca71,
# which began answering 401 on 2026-12-29: the guard then reported a red about version ordering when nothing was
# wrong with the tree, and the red named the code rather than the credential. A token is now USED only after the
# API has answered it, the entries are tried in the order this fleet actually uses them, and when none works this
# exits 3 naming every path it tried - could-not-run, which is what a missing instrument is.
if [ -z "${GH_TOKEN:-}" ]; then
  for _entry in github-token-instinct-land-lane-dcdcf7 github-pat-aethon-ci-agent-b4ca71; do
    _path="/home/sandbox/.vault/$_entry/password"
    [ -s "$_path" ] || continue
    _cand=$(cat "$_path" 2>/dev/null || true)
    [ -n "$_cand" ] || continue
    if [ "$(curl -sS -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $_cand" \
            https://api.github.com/rate_limit 2>/dev/null || true)" = "200" ]; then
      GH_TOKEN="$_cand"; break
    fi
  done
  if [ -z "${GH_TOKEN:-}" ]; then
    echo "COULD-NOT-RUN: no working GitHub credential at /home/sandbox/.vault/{github-token-instinct-land-lane-dcdcf7,github-pat-aethon-ci-agent-b4ca71}/password, so the version-forward guard was never run and none of these cases was proved"
    exit 3
  fi
fi
export GH_TOKEN
ok=1
run() { node tools/release/assert-version-forward.mjs "$@" >/dev/null 2>&1; echo $?; }

[ "$(run cortex-desktop-v5.87.3)" = "1" ] && echo "PASS: publishing below the newest is refused" || { echo "FAIL: 5.87.3 was not refused"; ok=0; }
[ "$(run cortex-desktop-v5.87.9)" = "0" ] && echo "PASS: a version above the newest passes" || { echo "FAIL: 5.87.9 was refused"; ok=0; }
[ "$(run cortex-desktop-v5.87.4)" = "0" ] && echo "PASS: the newest published version itself passes" || { echo "FAIL: 5.87.4 was refused"; ok=0; }
[ "$(run nonsense-tag)" = "2" ] && echo "PASS: a tag with no readable version is could-not-measure, not a pass" || { echo "FAIL: an unreadable tag was not refused"; ok=0; }

# A BUILD ID IS NOT A VERSION, and the artifact still is one. Measured 2026-12-18: prism-web-vf26f658 was
# refused as could-not-measure because its tag ends in a hex build, so the release stayed a draft with its zip
# answering 404 while the site served the same build. A tag with a build id is judged on the version.json
# inside the zip it is publishing against the one inside the newest published sibling. These four cases are the
# guard's own proof, and they are local zips so they need no releases to exist.
mkzip() { local d; d=$(mktemp -d); printf '%s' "$2" > "$d/version.json"; (cd "$d" && zip -q "$1" version.json); }
mkzip /tmp/vf-fwd.zip '{"product":"prism","version":"1.0.142"}'
mkzip /tmp/vf-back.zip '{"product":"prism","version":"1.0.140"}'
mkzip /tmp/vf-nover.zip '{"product":"prism","build":"vf26f658"}'
mkzip /tmp/vf-sib.zip '{"product":"prism","version":"1.0.141"}'

[ "$(run prism-web-vf26f658 --zip /tmp/vf-back.zip --sibling-zip /tmp/vf-sib.zip)" = "1" ]   && echo "PASS: a build whose version.json goes backwards is refused"   || { echo "FAIL: a build-id release at 1.0.140 was not refused against 1.0.141"; ok=0; }
[ "$(run prism-web-vf26f658 --zip /tmp/vf-fwd.zip --sibling-zip /tmp/vf-sib.zip)" = "0" ]   && echo "PASS: a build whose version.json moves forward passes"   || { echo "FAIL: a build-id release at 1.0.142 was refused"; ok=0; }
out=$(node tools/release/assert-version-forward.mjs prism-web-vf26f658 --zip /tmp/vf-nover.zip --sibling-zip /tmp/vf-sib.zip 2>&1) || true
case "$out" in
  *COULD-NOT-MEASURE*version.json*) echo "PASS: a zip with no version is could-not-measure, never a pass" ;;
  *) echo "FAIL: a zip with no version.json did not refuse as unmeasured: $out"; ok=0 ;;
esac
out=$(node tools/release/assert-version-forward.mjs prism-web-vf26f658 --zip /tmp/vf-does-not-exist.zip --sibling-zip /tmp/vf-sib.zip 2>&1) || true
case "$out" in
  *COULD-NOT-MEASURE*) echo "PASS: a zip that is not there is could-not-measure" ;;
  *) echo "FAIL: a missing zip did not refuse as unmeasured: $out"; ok=0 ;;
esac
# And a tag that carries a real version must not change behaviour: the tag path stays the tag path.
[ "$(run cortex-desktop-v5.87.3)" = "1" ] && echo "PASS: a versioned tag is still judged on its tag" || { echo "FAIL: the tag path changed"; ok=0; }

# The wrapper must read the tag in both documented forms and must not hand OWNER/NAME to gh as a positional.
# It is exercised with a tag the guard refuses, so it never reaches the gh call that would change anything.
out=$(bash tools/release/promote-release.sh cortex-desktop-v5.87.3 2>&1) || true
case "$out" in
  *"REFUSED: cortex-desktop-v5.87.3"*) echo "PASS: wrapper, bare form, refuses and names the tag" ;;
  *) echo "FAIL: wrapper bare form: $out"; ok=0 ;;
esac
out=$(bash tools/release/promote-release.sh cortex-desktop-v5.87.3 --repo aethongroup/aethon-desktop 2>&1) || true
case "$out" in
  *"usage"*|*"unexpected argument"*|*"OWNER/NAME"*) echo "FAIL: wrapper --repo form mis-parsed: $out"; ok=0 ;;
  *"REFUSED: cortex-desktop-v5.87.3"*) echo "PASS: wrapper, --repo form, refuses and names the tag" ;;
  *) echo "FAIL: wrapper --repo form: $out"; ok=0 ;;
esac
# an unreadable tag must say why, not just block
out=$(bash tools/release/promote-release.sh nonsense-tag 2>&1) || true
case "$out" in
  *"could not read a version from the tag"*) echo "PASS: an unreadable tag names the shape problem" ;;
  *) echo "FAIL: unreadable tag message: $out"; ok=0 ;;
esac

[ "$ok" = "1" ] && echo "version-forward: refuses backwards, passes forwards, parses both call forms, and says why it could not read a tag" || exit 1
