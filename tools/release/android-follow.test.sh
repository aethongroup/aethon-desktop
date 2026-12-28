#!/usr/bin/env bash
# android-follow.test.sh - the fixture the rule needs before it is trusted.
#
# The case that matters is the loop main named: a desktop release that dispatches an Android build which
# then publishes a release event which looks like another desktop release. The trigger keys on the version
# and writes its marker before it dispatches, so the SAME desktop version published twice dispatches once.
# Case 4 is that proof; every other case guards a way the script could lie.
set -uo pipefail
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

pass=0; fail=0
ok() { echo "  ok   - $1"; pass=$((pass+1)); }
no() { echo "  FAIL - $1"; fail=$((fail+1)); }

# A repo-shaped tree: workflow files that exist and one that does not.
mkdir -p "$work/wf" "$work/bin"
cat > "$work/bin/gh" <<EOF
#!/usr/bin/env bash
exec bash "$here/gh-stub.sh" "\$@"
EOF
chmod +x "$work/bin/gh"
: > "$work/wf/ident-android.yml"
: > "$work/wf/eon-android-build.yml"
: > "$work/wf/hollow-android.yml"
printf 'slug\tworkflow\targs\tkind\tstate\n' > "$work/map.tsv"
printf 'ident\tident-android.yml\t-f vn_store={{version}} -f publish=true\tone\tverified\n' >> "$work/map.tsv"
printf 'eon\teon-android-build.yml\t-f version={{version}} -f publish=true\tone\tunverified\n' >> "$work/map.tsv"
printf 'ghost\tghost-android.yml\t-f version={{version}}\tone\tverified\n' >> "$work/map.tsv"
printf 'hollow\thollow-android.yml\t\tone\tverified\n' >> "$work/map.tsv"

run() { # run <state-dir> <args...>
  local st="$1"; shift
  STUB_STATE="$st" PATH="$work/bin:$PATH" \
    WORKFLOWS_DIR="$work/wf" MAP_FILE="$work/map.tsv" GITHUB_REPOSITORY="acme/repo" \
    bash "$here/android-follow.sh" --repo acme/repo "$@"
}
fresh() { mkdir -p "$1"; : > "$1/body"; : > "$1/releases"; : > "$1/dispatched"; }

echo "1. no row for the product: declares, dispatches nothing"
s="$work/s1"; fresh "$s"; printf 'desk-v1.0.1\n' > "$s/releases"
out=$(run "$s" --tag desk-v1.0.1 --slug stash --version 1.0.1); rc=$?
[ $rc -eq 0 ] && ok "exit 0" || no "exit $rc"
[ ! -s "$s/dispatched" ] && ok "nothing dispatched" || no "dispatched something"
grep -q 'android: NOT CUT' "$s/body" && ok "gap written to the note" || no "gap not written"
grep -q 'android-follow:version=1.0.1 mode=declared' "$s/body" && ok "declared marker written" || no "no marker"

echo "2. unverified row: declares rather than firing blind"
s="$work/s2"; fresh "$s"; printf 'desk-v1.0.2\n' > "$s/releases"
run "$s" --tag desk-v1.0.2 --slug eon --version 1.0.2 >/dev/null
[ ! -s "$s/dispatched" ] && ok "nothing dispatched" || no "dispatched an unproven lane"
grep -q 'NOT CUT' "$s/body" && ok "gap declared" || no "gap not declared"

echo "3. verified row, phone already at this version: nothing happens"
s="$work/s3"; fresh "$s"; printf 'desk-v1.0.3\nident-android-v1.0.3\n' > "$s/releases"
run "$s" --tag desk-v1.0.3 --slug ident --version 1.0.3 >/dev/null
[ ! -s "$s/dispatched" ] && ok "nothing dispatched" || no "dispatched although the phone is current"
[ ! -s "$s/body" ] && ok "note untouched" || no "note was edited"

echo "4. the loop: the same desktop version published twice dispatches once"
s="$work/s4"; fresh "$s"; printf 'desk-v1.0.4\n' > "$s/releases"
run "$s" --tag desk-v1.0.4 --slug ident --version 1.0.4 >/dev/null
n1=$(wc -l < "$s/dispatched")
run "$s" --tag desk-v1.0.4 --slug ident --version 1.0.4 >/dev/null
n2=$(wc -l < "$s/dispatched")
[ "$n1" = "1" ] && ok "first publish dispatched once" || no "first publish dispatched $n1 times"
[ "$n2" = "1" ] && ok "second publish dispatched nothing (total still 1)" || no "second publish dispatched again (total $n2)"
grep -q 'vn_store=1.0.4' "$s/dispatched" && ok "the version reached the dispatch" || no "version missing from dispatch args"

echo "5. a different version does dispatch again"
s="$work/s5"; fresh "$s"; printf 'desk-v1.0.5\ndesk-v1.0.6\n' > "$s/releases"
run "$s" --tag desk-v1.0.5 --slug ident --version 1.0.5 >/dev/null
run "$s" --tag desk-v1.0.6 --slug ident --version 1.0.6 >/dev/null
[ "$(wc -l < "$s/dispatched")" = "2" ] && ok "two versions, two dispatches" || no "expected 2, got $(wc -l < "$s/dispatched")"

echo "6. the marker cannot be written: nothing is dispatched"
s="$work/s6"; fresh "$s"; printf 'desk-v1.0.7\n' > "$s/releases"; : > "$s/fail_edit"
run "$s" --tag desk-v1.0.7 --slug ident --version 1.0.7 >/dev/null; rc=$?
[ $rc -eq 3 ] && ok "exit 3 (could not run)" || no "exit $rc"
[ ! -s "$s/dispatched" ] && ok "nothing dispatched without the marker" || no "dispatched with no marker"

echo "7. a mapping to a workflow that does not exist fails loudly"
s="$work/s7"; fresh "$s"; printf 'desk-v1.0.8\n' > "$s/releases"
run "$s" --tag desk-v1.0.8 --slug ghost --version 1.0.8 >/dev/null; rc=$?
[ $rc -eq 1 ] && ok "exit 1" || no "exit $rc"

echo "8. mode=off does nothing at all"
s="$work/s8"; fresh "$s"; printf 'desk-v1.0.9\n' > "$s/releases"
run "$s" --tag desk-v1.0.9 --slug ident --version 1.0.9 --mode off >/dev/null
[ ! -s "$s/dispatched" ] && ok "nothing dispatched" || no "dispatched under off"
[ ! -s "$s/body" ] && ok "note untouched" || no "note edited under off"

echo "9. a verified row whose lane needs an underivable input: declares, does not guess"
s="$work/s9"; fresh "$s"; printf 'desk-v1.1.0\n' > "$s/releases"
run "$s" --tag desk-v1.1.0 --slug hollow --version 1.1.0 >/dev/null
[ ! -s "$s/dispatched" ] && ok "nothing dispatched on a guessed input" || no "dispatched without its required input"
grep -q 'NOT CUT' "$s/body" && ok "gap declared" || no "gap not declared"

echo
echo "android-follow: $pass passed, $fail failed"
[ "$fail" -eq 0 ] || exit 1
