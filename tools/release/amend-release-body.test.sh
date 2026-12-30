#!/usr/bin/env bash
# The cases amend-release-body.sh needs, because it is the one writer here that edits a PUBLISHED release body:
# a wrong edit is outside the repository and cannot be reviewed in a diff.
#
# Every case runs the real script against a fake GitHub API on PATH, so what is measured is the script's own
# decisions, not a description of them. The non-empty case is the fourth: a body that really changes, and the
# change is read back and compared.
#
#   bash tools/release/amend-release-body.test.sh [--self-test]
# exit: 0 every case behaved, 1 a case did not
set -uo pipefail
# --self-test is accepted so tools/ci/selftest-suites.py discovers this file and a job runs it: the flag changes
# nothing, because running it IS the self-test.
[ "${1:-}" = "--self-test" ] && shift
HERE=$(cd "$(dirname "$0")" && pwd)
SCRIPT="$HERE/amend-release-body.sh"
W=$(mktemp -d) || { echo "COULD-NOT-RUN: no temp dir"; exit 3; }
trap 'rm -rf "$W"' EXIT
bad=0
check() { if [ "$2" = "$3" ]; then echo "PASS: $1"; else echo "FAIL: $1 (got $2, wanted $3)"; bad=$((bad+1)); fi; }
has() { grep -qF -- "$2" "$1" && echo yes || echo no; }

mkdir -p "$W/bin"
cat > "$W/bin/curl" <<'SHIM'
#!/usr/bin/env bash
# A fake curl: one release, one body, and an optional tamper on the read-back.
method=GET; url=''; data=''
while [ $# -gt 0 ]; do
  case "$1" in
    -X) method=$2; shift 2 ;;
    -H|-sS) shift ;;
    --data-binary) data=${2#@}; shift 2 ;;
    *) url=$1; shift ;;
  esac
done
case "$method:$url" in
  GET:*releases/tags/*) python3 -c 'import json,sys; print(json.dumps({"id":42,"body":open(sys.argv[1]).read()}))' "$FIXTURE_BODY" ;;
  PATCH:*)
    python3 -c 'import json,sys; open(sys.argv[2],"w").write(json.load(open(sys.argv[1]))["body"])' "$data" "$FIXTURE_BODY" || exit 1
    echo '{"id":42}' ;;
  GET:*releases/*)
    if [ "${FIXTURE_TAMPER:-0}" = "1" ]; then printf '%s' "$(cat "$FIXTURE_BODY")" | sed 's/$/\nTAMPERED/' > "$FIXTURE_BODY.t"; mv "$FIXTURE_BODY.t" "$FIXTURE_BODY"; fi
    python3 -c 'import json,sys; print(json.dumps({"id":42,"body":open(sys.argv[1]).read()}))' "$FIXTURE_BODY" ;;
  *) echo '{"message":"not found"}' ;;
esac
SHIM
chmod +x "$W/bin/curl"
export PATH="$W/bin:$PATH"
export GITHUB_API_URL="https://api.example.invalid"
export GH_TOKEN="test-token"
export FIXTURE_BODY="$W/body.txt"

BODY=$'Body for a cut.\n\nbuilt at commit dcfcaf2d\n\nAssets follow.\n'
reset() { printf '%s' "$BODY" > "$FIXTURE_BODY"; unset FIXTURE_TAMPER; }
run() { "$SCRIPT" --repo o/r --tag t-v1 "$@" > "$W/out" 2> "$W/err"; echo $?; }

# 1. The sentence to correct is not in the body: refused, and it says to read the body first.
reset
# NEITHER the sentence given nor its replacement is in the body: this is the case that must refuse. (With the
# replacement already present the script answers "already amended" and exits 0 - see the note at the end.)
check "a sentence that is not in the body is refused" "$(run --was 'built at commit 99999999' --now 'built at commit aaaaaaaa' --why 'wrong commit')" 4
check "and it says the sentence given is not the one there" "$(has "$W/err" 'does not appear')" yes
check "and nothing was written" "$(cmp -s "$FIXTURE_BODY" <(printf '%s' "$BODY") && echo same || echo differs)" same

# 2. The sentence appears more than once: refused, because replacing it would edit more than one sentence.
reset; printf '\nbuilt at commit dcfcaf2d again\n' >> "$FIXTURE_BODY"
check "a sentence that appears twice is refused" "$(run --was 'built at commit dcfcaf2d' --now 'built at commit b1397ef8' --why 'wrong commit')" 4
check "and it names how many times it appears" "$(has "$W/err" 'appears 2 times')" yes

# 3. The corrected sentence is already there: nothing is written, and it does not claim an edit.
reset; printf '%s' "$BODY" | sed 's/dcfcaf2d/b1397ef8/' > "$FIXTURE_BODY"; cp "$FIXTURE_BODY" "$W/before.txt"
check "a body that already reads the correction exits 0" "$(run --was 'built at commit dcfcaf2d' --now 'built at commit b1397ef8' --why 'wrong commit')" 0
check "and it says nothing was written" "$(has "$W/out" 'nothing was written')" yes
check "and the body is untouched" "$(cmp -s "$FIXTURE_BODY" "$W/before.txt" && echo same || echo differs)" same

# 4. THE NON-EMPTY CASE: the body really changes, once, and the change is read back.
reset
check "a body that carries the sentence is amended" "$(run --was 'built at commit dcfcaf2d' --now 'built at commit b1397ef8' --why 'the build-identity document says source_commit b1397ef8')" 0
check "and the corrected sentence is in the body" "$(has "$FIXTURE_BODY" 'built at commit b1397ef8')" yes
check "and the old sentence is gone" "$(has "$FIXTURE_BODY" 'built at commit dcfcaf2d')" no
check "and the correction is recorded in the body" "$(has "$FIXTURE_BODY" 'Edited ')" yes
check "and the body is not the one it started as" "$(cmp -s "$FIXTURE_BODY" <(printf '%s' "$BODY") && echo same || echo changed)" changed

# 5. --was and --now identical: nothing to do, refused before any request.
reset
check "an edit that changes nothing is refused" "$(run --was 'same text' --now 'same text' --why 'why')" 4

# 6. The API returns a body that is not the one written: the edit is NOT reported as confirmed.
reset; export FIXTURE_TAMPER=1
check "a read-back that does not match the write fails" "$(run --was 'built at commit dcfcaf2d' --now 'built at commit b1397ef8' --why 'wrong commit')" 1
check "and it says the edit is not confirmed" "$(has "$W/out" 'NOT confirmed')" yes

# A NOTE, NOT A CASE: "already amended" is decided by the replacement text being present, not by evidence that this
# tool wrote it. A body that carries the corrected sentence for any other reason - a hand edit, a different tool -
# reads as already amended and exits 0. The sentence printed says "nothing was written", so it does not claim an
# edit; it does claim the body reads the correction, which is all it can know.

echo
if [ "$bad" -eq 0 ]; then echo "amend-release-body: every case behaved (6 cases, one of them a body that really changes)"; exit 0; fi
echo "amend-release-body: $bad case(s) did not behave"; exit 1
