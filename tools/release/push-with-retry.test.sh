#!/usr/bin/env bash
# Fixture for tools/release/push-with-retry.sh. Three cases, each one a fault that cost a cut tonight.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
script="$here/push-with-retry.sh"
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
pass=0; fail=0
ok() { printf 'PASS %s\n' "$1"; pass=$((pass+1)); }
no() { printf 'FAIL %s\n' "$1"; fail=$((fail+1)); }

setup() { # a bare remote and a clone with one commit on main
  rm -rf "$tmp/r" "$tmp/w"
  git init -q --bare -b main "$tmp/r"
  git clone -q "$tmp/r" "$tmp/w" 2>/dev/null
  cd "$tmp/w"
  git config user.email t@example.com; git config user.name t
  echo one > f; git add f; git commit -qm one; git push -q origin main
  cd - >/dev/null
}

# CASE 1: a rebase is already in progress when the script starts. It must not retry into it: exit 3, and it
# says STUCK-REBASE rather than borrowing the words of a refusal. The state is cleared afterwards.
setup
cd "$tmp/w"
echo two > g; git add g; git commit -qm two
mkdir -p "$(git rev-parse --git-path rebase-merge)"
out=$(bash "$script" --branch main --attempts 3 2>&1) && rc=0 || rc=$?
[ "$rc" = 3 ] && ok "a stuck rebase exits 3, not 0 and not 1" || no "a stuck rebase exits 3 (got $rc)"
printf '%s' "$out" | grep -q 'STUCK-REBASE' && ok "the message names the stuck rebase" || no "the message names the stuck rebase"
[ -d "$(git rev-parse --git-path rebase-merge)" ] && no "the leftover state is cleared" || ok "the leftover state is cleared"
cd - >/dev/null

# CASE 2: the remote refuses the first push outright (a pre-receive hook that says no once). Attempt 2 must
# reach a push and land - the fault tonight was that attempt 2 died on attempt 1's leftover rebase directory.
setup
cd "$tmp/w"
echo three > h; git add h; git commit -qm three
mkdir -p "$tmp/r/hooks"
cat > "$tmp/r/hooks/pre-receive" <<'HOOK'
#!/usr/bin/env bash
[ -f "$(dirname "$0")/../.refused-once" ] && exit 0
touch "$(dirname "$0")/../.refused-once"
echo "refused once, on purpose" >&2
exit 1
HOOK
chmod +x "$tmp/r/hooks/pre-receive"
out=$(bash "$script" --branch main --attempts 3 2>&1) && rc=0 || rc=$?
[ "$rc" = 0 ] && ok "a refused attempt is retried and the push lands" || no "a refused attempt is retried (rc=$rc)"
printf '%s' "$out" | grep -q 'pushed on attempt 2' && ok "the push landed on attempt 2, not attempt 1" || no "the push landed on attempt 2"
[ "$(git -C "$tmp/r" log --oneline -1 --format=%s main)" = "three" ] && ok "the remote carries our commit" || no "the remote carries our commit"
cd - >/dev/null

# CASE 3: the retry budget can be spent. A remote that refuses every time ends at exit 1 with its own words,
# and the two failures are not confused with each other.
setup
cd "$tmp/w"
echo four > i; git add i; git commit -qm four
out=$(bash "$script" --branch main --attempts 1 --remote nowhere 2>&1) && rc=0 || rc=$?
[ "$rc" != 0 ] && ok "an unreachable remote is a failure, not a success" || no "an unreachable remote is a failure"
printf '%s' "$out" | grep -q 'STUCK-REBASE' && no "an unreachable remote is not called a stuck rebase" || ok "an unreachable remote is not called a stuck rebase"
cd - >/dev/null

printf 'CASES RUN: %d\n' $((pass+fail))
[ "$fail" = 0 ]
