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
    # THE ASSET LIST IS A DIFFERENT QUESTION FROM THE DRAFT STATE, and the cleanup asks both. A fake that
    # answered the same thing to both would let "the draft is empty" and "the draft holds two dmgs" read
    # identically, which is exactly the defect the fixture exists to catch.
    case "$*" in
      *"--json assets"*)
        case "$FAKE_GH_MODE" in
          filled) echo "2"; exit 0 ;;
          draft|published|absent-with-tag) echo "0"; exit 0 ;;
          assets-unreadable) echo "gh: HTTP 502" >&2; exit 4 ;;
          assets-not-a-number) echo "unknown"; exit 0 ;;
          *) echo "release not found" >&2; exit 1 ;;
        esac ;;
    esac
    case "$FAKE_GH_MODE" in
      published) echo '{"isDraft":false}'; exit 0 ;;
      draft|filled|assets-unreadable|assets-not-a-number) echo '{"isDraft":true}'; exit 0 ;;
      absent|absent-with-tag) echo "release not found" >&2; exit 1 ;;
      unreadable) echo "gh: To use GitHub CLI in a GitHub Actions workflow, set the GH_TOKEN environment variable." >&2; exit 4 ;;
    esac ;;
  "release delete")
    # The fake holds the assets, so "they are still there afterwards" is a fact about state and not about
    # whether a delete was attempted.
    echo "0" > "$FAKE_GH_STATE"
    exit 0 ;;
  "api repos/owner/repo/git/ref/tags/TAGX")
    # After a draft release is deleted the tag is still there, so it must be found in both cases.
    case "$FAKE_GH_MODE" in absent-with-tag|draft|filled|assets-unreadable|assets-not-a-number) exit 0 ;; *) exit 1 ;; esac ;;
  "api --method") exit 0 ;;
esac
exit 1
FAKE
chmod +x "$tmp/bin/gh"
export PATH="$tmp/bin:$PATH"
export FAKE_GH_LOG="$tmp/calls.log"
export FAKE_GH_STATE="$tmp/assets.state"

run() { # mode, extra env
  : > "$FAKE_GH_LOG"
  # The draft's asset count lives in a state file, so the fixture can assert what SURVIVED the run.
  case "$1" in filled) echo 2 > "$FAKE_GH_STATE" ;; *) echo 0 > "$FAKE_GH_STATE" ;; esac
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

echo "a draft that other legs filled is NOT deleted, and its assets are still there afterwards"
out=$(run filled tok); code=${out##*exit=}
ok "$code" 0 "exit 0"
case "$out" in *"carried 2 asset(s) from other legs, so it stays"*) ok yes yes "names how many assets it left behind" ;; *) ok no yes "names how many assets it left behind (got: $(printf '%s' "$out" | head -2 | tr '\n' ' '))" ;; esac
grep -q "release delete" "$FAKE_GH_LOG" && ok deleted something "deletes nothing" || ok nothing nothing "deletes nothing"
grep -q -- "--method DELETE" "$FAKE_GH_LOG" && ok deleted_tag deleted_tag "deletes no tag" || ok nothing nothing "deletes no tag"
ok "$(cat "$FAKE_GH_STATE")" 2 "the two assets are still on the draft afterwards"

echo "an asset list that could not be read is COULD-NOT-RUN, and deletes nothing"
out=$(run assets-unreadable tok); code=${out##*exit=}
ok "$code" 3 "exit 3"
case "$out" in *"COULD-NOT-RUN"*) ok yes yes "says it could not look" ;; *) ok no yes "says it could not look" ;; esac
grep -q "release delete" "$FAKE_GH_LOG" && ok deleted something "deletes nothing" || ok nothing nothing "deletes nothing"

echo "an asset count that is not a number is COULD-NOT-RUN, not zero"
out=$(run assets-not-a-number tok); code=${out##*exit=}
ok "$code" 3 "exit 3"
case "$out" in *"which is not a number"*) ok yes yes "says the count was not a number" ;; *) ok no yes "says the count was not a number" ;; esac
grep -q "release delete" "$FAKE_GH_LOG" && ok deleted something "deletes nothing" || ok nothing nothing "deletes nothing"

echo
echo "desk-tag-cleanup: $pass passed, $fail failed"
[ "$fail" -eq 0 ]
