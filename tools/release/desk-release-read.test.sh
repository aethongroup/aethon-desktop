#!/usr/bin/env bash
# FOUR ANSWERS, FOUR SENTENCES. A fake gh on PATH plays each state and the script under test must say the
# right one. The two 404 states are the reason this exists: GitHub answers 404 for an absent release and for
# a release the token cannot see, so the check reads the repository first and never reports one as the other.
set -uo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
sut="$here/desk-release-read.sh"
work="$(mktemp -d)"; trap 'rm -rf "$work"' EXIT
fake="$work/bin"; mkdir -p "$fake"
pass=0; fail=0

# plant <release-view-body> <release-view-code> <repo-api-code>
plant() {
  cat > "$fake/gh" <<FAKE
#!/usr/bin/env bash
if [ "\$1" = "release" ] && [ "\$2" = "view" ]; then
  echo "${1:-}" >&2
  exit $2
fi
if [ "\$1" = "api" ]; then
  if [ "$3" = "0" ]; then echo "owner/repo"; exit 0; fi
  echo "HTTP 404: Not Found (https://api.github.com/repos/owner/repo)" >&2; exit 1
fi
echo "unexpected gh call: \$*" >&2; exit 99
FAKE
  chmod +x "$fake/gh"
}

check() { # name expected-code expected-substring
  local name="$1" want="$2" want_text="$3" got out
  out="$(PATH="$fake:$PATH" bash "$sut" cortex-desktop-v5.162.45 --repo owner/repo 2>&1)"; got=$?
  if [ "$got" = "$want" ] && printf '%s' "$out" | grep -qF "$want_text"; then
    echo "  ok   $name (exit $got)"; pass=$((pass+1))
  else
    echo "  FAIL $name: wanted exit $want containing '$want_text', got exit $got: $out"; fail=$((fail+1))
  fi
}

plant "" 0 0;                       check "release readable"                  0 "PASS: the token read"
plant "HTTP 404: Not Found" 1 0;    check "absent-or-invisible, repo reads"   3 "answers 404 on owner/repo while the repository itself reads back"
plant "HTTP 404: Not Found" 1 1;    check "repo invisible to the token"       1 "cannot see owner/repo at all"
plant "HTTP 403: Forbidden" 1 0;    check "token not allowed to read"         4 "is not allowed to read"

# THE FIXTURE MUST BE ABLE TO SAY NO. Plant the two faults this check exists to catch and watch it go red.
cp "$sut" "$work/good.sh"
echo "-- planted fault 1: a 404 read as a pass"
sed -i 's|^  404)$|  404)\n    echo "PASS: the token read $tag"; exit 0|' "$sut"
plant "HTTP 404: Not Found" 1 0
out="$(PATH="$fake:$PATH" bash "$sut" t --repo owner/repo 2>&1)"; rc=$?
if [ "$rc" = "3" ]; then echo "  FAIL fault 1 not caught (a 404 still passed)"; fail=$((fail+1)); else echo "  ok   fault 1 caught (exit $rc, not 3)"; pass=$((pass+1)); fi
cp "$work/good.sh" "$sut"
echo "-- planted fault 2: the repository never read, so both 404s look the same"
sed -i 's|^    if gh api "repos/$repo" --jq .full_name >/dev/null 2>&1; then|    if true; then|' "$sut"
plant "HTTP 404: Not Found" 1 1
out="$(PATH="$fake:$PATH" bash "$sut" t --repo owner/repo 2>&1)"; rc=$?
if [ "$rc" = "1" ]; then echo "  FAIL fault 2 not caught (an invisible repo still passed as could-not-run)"; fail=$((fail+1)); else echo "  ok   fault 2 caught (exit $rc, not 1)"; pass=$((pass+1)); fi
cp "$work/good.sh" "$sut"; chmod +x "$sut"

echo "$pass passed, $fail failed"
[ "$fail" = 0 ]
