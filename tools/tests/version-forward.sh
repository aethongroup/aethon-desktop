#!/usr/bin/env bash
# The version-forward guard must fire on a backwards publish, stay quiet on a forward one, and the wrapper must
# parse BOTH documented call forms. Its own proof, because a guard nobody has seen refuse is a guard nobody knows
# works - and because the LUCID lane found the wrapper's --repo form broken while the guard itself was fine.
set -u
export GH_TOKEN="${GH_TOKEN:-$(cat /home/sandbox/.vault/github-pat-aethon-ci-agent-b4ca71/password 2>/dev/null || true)}"
ok=1
run() { node tools/release/assert-version-forward.mjs "$@" >/dev/null 2>&1; echo $?; }

[ "$(run cortex-desktop-v5.87.3)" = "1" ] && echo "PASS: publishing below the newest is refused" || { echo "FAIL: 5.87.3 was not refused"; ok=0; }
[ "$(run cortex-desktop-v5.87.9)" = "0" ] && echo "PASS: a version above the newest passes" || { echo "FAIL: 5.87.9 was refused"; ok=0; }
[ "$(run cortex-desktop-v5.87.4)" = "0" ] && echo "PASS: the newest published version itself passes" || { echo "FAIL: 5.87.4 was refused"; ok=0; }
[ "$(run nonsense-tag)" = "2" ] && echo "PASS: a tag with no readable version is could-not-measure, not a pass" || { echo "FAIL: an unreadable tag was not refused"; ok=0; }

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
