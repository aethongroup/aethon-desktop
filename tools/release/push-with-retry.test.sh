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
[ "$(git -C "$tmp/r" log --oneline -1 --format=%s main)" = "three" ] && ok "the remote carries our commit" || no "the remote carries our commit"  # empty-read-ok: a self-test fixture whose expected value is the literal it was written to expect, so an empty answer fails the case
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

# CASE 4: the rebase lands, and it moves the tree. The artifacts were packed before the push, so a rebase
# cannot change what is inside them - but it can change which commit they name. Main's ruling 2026-12-21:
# keep the retry, make it prove the naming. Without --built-from the script must say the naming was not
# checked rather than pass silently.
setup
cd "$tmp/w"
echo h > h; git add h; git commit -qm "the artifacts' tree"
BUILT=$(git rev-parse HEAD)
cd - >/dev/null
# another lane lands a file on the remote while this push is in flight
git clone -q "$tmp/r" "$tmp/c" 2>/dev/null
cd "$tmp/c"; git config user.email t@example.com; git config user.name t
echo g > g; git add g; git commit -qm "another lane"; git push -q origin main
cd - >/dev/null
cd "$tmp/w"
out=$(bash "$script" --branch main --attempts 3 --built-from "$BUILT" 2>&1) && rc=0 || rc=$?
[ "$rc" = 1 ] && ok "a rebase that moves the tree fails the push that would have named it" || no "a rebase that moves the tree fails (got $rc)"
printf '%s' "$out" | grep -q 'the rebase moved the tree' && ok "the message says the rebase moved the tree" || no "the message says the rebase moved the tree"
printf '%s' "$out" | grep -q 'built from' && ok "the message names the commit the artifacts were built from" || no "the message names the commit the artifacts were built from"
# control: without --built-from the same push lands, and the script says the naming was not checked
setup
cd "$tmp/w"
echo h2 > h; git add h; git commit -qm "the artifacts' tree again"
cd - >/dev/null
git clone -q "$tmp/r" "$tmp/c2" 2>/dev/null
cd "$tmp/c2"; git config user.email t@example.com; git config user.name t
echo g2 > g; git add g; git commit -qm "another lane again"; git push -q origin main
cd - >/dev/null
cd "$tmp/w"
out=$(bash "$script" --branch main --attempts 3 2>&1) && rc=0 || rc=$?
[ "$rc" = 0 ] && ok "without --built-from the retry still lands" || no "without --built-from the retry still lands (got $rc)"
printf '%s' "$out" | grep -q 'NOT checked' && ok "without --built-from the script says the naming was not checked" || no "without --built-from the script says the naming was not checked"
cd - >/dev/null


printf 'CASES RUN: %d\n' $((pass+fail))
[ "$fail" = 0 ]
