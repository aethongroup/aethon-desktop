#!/usr/bin/env bash
# desk-tag-cleanup.test.sh - the four outcomes, each with a fake gh that answers one way.
#
# A fixture that only ever says yes proves nothing: the defect this replaced was a step that reported success in
# every case. So each case here plants a different answer and asserts the exit code AND the sentence, because the
# sentence is what the next person reads at 2am.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
SCRIPT="$HERE/desk-tag-cleanup.sh"
pass=0; fail=0
ok() { if [ "$1" = "$2" ]; then pass=$((pass+1)); echo "  ok   $3"; else fail=$((fail+1)); echo "  FAIL $3 (got $1, wanted $2)"; fi; }

tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/bin"

# A fake gh that behaves according to FAKE_GH_MODE and records every call.
cat > "$tmp/bin/gh" <<'FAKE'
#!/usr/bin/env bash
echo "$*" >> "$FAKE_GH_LOG"
case "$1 $2" in
  "release view")
    case "$FAKE_GH_MODE" in
      published) echo '{"isDraft":false}'; exit 0 ;;
      draft) echo '{"isDraft":true}'; exit 0 ;;
      absent|absent-with-tag) echo "release not found" >&2; exit 1 ;;
      unreadable) echo "gh: To use GitHub CLI in a GitHub Actions workflow, set the GH_TOKEN environment variable." >&2; exit 4 ;;
    esac ;;
  "release delete") exit 0 ;;
  "api repos/owner/repo/git/ref/tags/TAGX")
    # After a draft release is deleted the tag is still there, so it must be found in both cases.
    case "$FAKE_GH_MODE" in absent-with-tag|draft) exit 0 ;; *) exit 1 ;; esac ;;
  "api --method") exit 0 ;;
esac
exit 1
FAKE
chmod +x "$tmp/bin/gh"
export PATH="$tmp/bin:$PATH"
export FAKE_GH_LOG="$tmp/calls.log"

run() { # mode, extra env
  : > "$FAKE_GH_LOG"
  FAKE_GH_MODE="$1" GH_TOKEN="${2-x}" bash "$SCRIPT" TAGX --repo owner/repo 2>&1
  echo "exit=$?"
}

echo "a published release keeps its tag"
out=$(run published tok); code=${out##*exit=}
ok "$code" 0 "exit 0"
case "$out" in *"is published, so its tag stays"*) ok yes yes "says the tag stays" ;; *) ok no yes "says the tag stays" ;; esac
grep -q "release delete" "$FAKE_GH_LOG" && ok deleted nothing "deletes nothing" || ok nothing nothing "deletes nothing"

echo "a draft release is deleted, and so is its tag"
out=$(run draft tok); code=${out##*exit=}
ok "$code" 0 "exit 0"
case "$out" in *"deleted the draft release"*) ok yes yes "says the draft was deleted" ;; *) ok no yes "says the draft was deleted" ;; esac
grep -q "release delete TAGX" "$FAKE_GH_LOG" && ok yes yes "called gh release delete" || ok no yes "called gh release delete"
grep -q -- "--method DELETE" "$FAKE_GH_LOG" && ok yes yes "deleted the tag" || ok no yes "deleted the tag"

echo "no release at all: the tag still goes"
out=$(run absent-with-tag tok); code=${out##*exit=}
ok "$code" 0 "exit 0"
case "$out" in *"no release named"*) ok yes yes "says there is no release" ;; *) ok no yes "says there is no release" ;; esac
grep -q -- "--method DELETE" "$FAKE_GH_LOG" && ok yes yes "deleted the orphan tag" || ok no yes "deleted the orphan tag"

echo "a read that failed is COULD-NOT-RUN, not 'nothing to delete'"
out=$(run unreadable tok); code=${out##*exit=}
ok "$code" 3 "exit 3"
case "$out" in *"COULD-NOT-RUN"*) ok yes yes "says it could not look" ;; *) ok no yes "says it could not look" ;; esac
grep -q -- "--method DELETE" "$FAKE_GH_LOG" && ok deleted nothing "deletes nothing it could not see" || ok nothing nothing "deletes nothing it could not see"

echo "no token is COULD-NOT-RUN before it calls gh at all"
: > "$FAKE_GH_LOG"
out=$(FAKE_GH_MODE=published env -u GH_TOKEN bash "$SCRIPT" TAGX --repo owner/repo 2>&1); code=$?
ok "$code" 3 "exit 3"
case "$out" in *"no GH_TOKEN"*) ok yes yes "names the missing token" ;; *) ok no yes "names the missing token" ;; esac
ok "$(wc -l < "$FAKE_GH_LOG")" 0 "called gh zero times"

echo
echo "desk-tag-cleanup: $pass passed, $fail failed"
[ "$fail" -eq 0 ]
