#!/usr/bin/env bash
# BEFORE A PUSH SAYS WHAT IT CARRIES. On 2026-12-23 a lane pushed `HEAD:main` from a clone that was standing on
# sixteen commits of another lane's series, and the push fast-forwarded: main gained work nobody had announced,
# the other lane's next push would be rejected, and the commit the operator meant to land was not on main at all.
# Nothing was destroyed and nothing was rewritten, and it was still wrong - the instrument was not the thing the
# operator thought it was. `HEAD` is not "my work"; it is whatever this clone happens to be standing on.
#
# So this prints both lists and refuses on the one that matters:
#   behind  commits the target has and this branch does not  - this clone's view of main is stale
#   ahead   commits this branch would add                    - anything here that is not yours is the incident
# A branch that adds more than one commit, or adds one it was not told to carry, is refused by name. `--carry`
# is how an operator says "yes, that one is mine too", and it has to be said per commit.
#
#   bash tools/release/pre-push-guard.sh --remote <url> --branch HEAD --target main
#   bash tools/release/pre-push-guard.sh --install        (writes .git/hooks/pre-push in this clone)
set -u
die() { echo "REFUSED: $*" >&2; exit 1; }
SELF=$(cd "$(dirname "$0")" && pwd)/$(basename "$0")
value() { local name="$1" prev=""; for a in "$@"; do [ "$prev" = "--$name" ] && { echo "$a"; return; }; prev="$a"; done; }
has() { for a in "$@"; do [ "$a" = "--$1" ] && return 0; done; return 1; }

if [ "${1:-}" = "--install" ]; then
  hook=$(git rev-parse --git-dir)/hooks/pre-push
  mkdir -p "$(dirname "$hook")"
  cat > "$hook" <<'HOOK'
#!/usr/bin/env bash
# Installed by tools/release/pre-push-guard.sh. Prints what this push would carry and refuses a clone that is
# standing on another lane's commits.
# THE BYPASS HAS TO SAY WHY. It used to be `DATUM_PUSH_ANYWAY=1 exit 0` - silent, so a push that skipped the guard
# left nothing behind and nobody could tell it had. On 2026-12-24 a lane chained the guard and the push with `;`,
# the guard refused, the push ran anyway, and the only record was a line in a report. Now the escape needs a reason
# and prints it on the push itself, so the bypass is visible to whoever reads the push output or a log of it:
#   DATUM_PUSH_ANYWAY="why this push skips the guard" git push ...
if [ -n "${DATUM_PUSH_ANYWAY:-}" ]; then
  case "${DATUM_PUSH_ANYWAY}" in
    1|true|yes) echo "REFUSED: DATUM_PUSH_ANYWAY must state a reason, not '$DATUM_PUSH_ANYWAY'. Name why this push skips the guard." >&2; exit 1 ;;
    *) echo "BYPASSED: the pre-push guard was skipped on purpose - $DATUM_PUSH_ANYWAY" >&2; exit 0 ;;
  esac
fi
remote_name="$1"; remote_url="$2"
while read -r local_ref local_sha remote_ref remote_sha; do
  [ "$local_sha" = "0000000000000000000000000000000000000000" ] && continue   # a delete, not a push of work
  branch=${local_sha}
  target=$(printf '%s' "$remote_ref" | sed 's|^refs/heads/||')
  bash "$(git rev-parse --show-toplevel)/tools/release/pre-push-guard.sh" --remote "$remote_url" --branch "$branch" --target "$target" || exit 1
  # AND EVERY COMMIT THAT WOULD LAND HAS TO BE LABELLED. A push that adds page bytes under a label the site already
  # serves derives a new build from an old number, and the deploy refuses it hours later. This refuses it here, at the
  # push, and names the commit, the files and the label - the same rule, one step earlier.
  node "$(git rev-parse --show-toplevel)/tools/release/check-page-label.mjs" --range "$remote_sha..$local_sha" || exit 1
done
HOOK
  chmod +x "$hook"
  echo "installed $hook"
  exit 0
fi

if [ "${1:-}" = "--self-test" ]; then
  tmp=$(mktemp -d); ok=0; total=0
  run_case() {  # <name> <want> <args...>
    local name="$1" want="$2"; shift 2
    bash "$SELF" "$@" >"$tmp/out" 2>&1; local got=$?
    total=$((total+1))
    if [ "$got" = "$want" ]; then ok=$((ok+1)); echo "PASS self-test: $name (exit $got)"
    else echo "FAIL self-test: $name: exit $got, wanted $want"; sed 's/^/    /' "$tmp/out" | head -6; fi
  }
  bare="$tmp/remote.git"; git init -q --bare "$bare"
  git init -q "$tmp/w"; cd "$tmp/w" || exit 1
  git config user.email t@example.com; git config user.name t
  echo one > a; git add a; git commit -qm "base"; git push -q "$bare" HEAD:refs/heads/main 2>/dev/null
  echo mine > b; git add b; git commit -qm "mine"
  run_case "one commit of my own on top of main" 0 --remote "$bare" --branch HEAD --target main
  # the incident: this clone is standing on a foreign series, and the push would carry all of it
  git checkout -q -b foreign; for i in 1 2 3; do echo "$i" > "f$i"; git add "f$i"; git commit -qm "someone else $i"; done
  git checkout -q main 2>/dev/null || git checkout -q master
  run_case "a clone carrying three foreign commits" 1 --remote "$bare" --branch foreign --target main
  grep -q "someone else 1" "$tmp/out" || echo "FAIL self-test: the refusal did not name the commits it would carry"
  # behind: the target has moved and this branch has not
  git push -q "$bare" HEAD:refs/heads/main 2>/dev/null
  git checkout -q -b stale "$(git rev-parse HEAD~0)"
  git checkout -q main 2>/dev/null || git checkout -q master
  echo later > z; git add z; git commit -qm "later on main"; git push -q "$bare" HEAD:refs/heads/main 2>/dev/null
  run_case "a branch whose view of main is stale" 1 --remote "$bare" --branch stale --target main
  # The escape hatch is two separate sentences, because they are two separate facts: the extra commits are mine,
  # and I know this branch is behind. Naming only one of them does not answer the other.
  run_case "the same push, saying only that the extra commits are mine" 1 --remote "$bare" --branch foreign --target main --carry-all
  run_case "the same push, saying both" 0 --remote "$bare" --branch foreign --target main --carry-all --allow-behind
  cd /; rm -rf "$tmp"
  echo "self-test: $ok/$total"
  [ "$ok" = "$total" ]
  exit $?
fi

remote=""; branch=""; target=""
prev=""; for a in "$@"; do
  case "$prev" in
    --remote) remote="$a" ;;
    --branch) branch="$a" ;;
    --target) target="$a" ;;
  esac
  prev="$a"
done
[ -n "$remote" ] || die "no --remote given, so there is nothing to compare this branch against"
[ -n "$target" ] || die "no --target given, so which branch this push lands on was not said"
[ -n "$branch" ] || branch=HEAD
git fetch -q "$remote" "$target" || die "the target '$target' could not be read from $remote, so what this push would carry was not measured"
tgt=$(git rev-parse FETCH_HEAD) || die "the target's tip could not be resolved"

behind=$(git rev-list "$branch..$tgt") || die "the comparison could not be made"
ahead=$(git rev-list "$tgt..$branch") || die "the comparison could not be made"
nb=$(printf '%s' "$behind" | grep -c . || true); na=$(printf '%s' "$ahead" | grep -c . || true)
echo "this push would carry $na commit(s) and this clone is $nb commit(s) behind $target"
[ "$na" -gt 0 ] && git log --oneline "$tgt..$branch" | sed 's/^/  would add: /'
[ "$nb" -gt 0 ] && git log --oneline "$branch..$tgt" | sed 's/^/  does not have: /'

if [ "$nb" -gt 0 ] && ! has allow-behind "$@"; then
  die "this branch does not contain $nb commit(s) the target has, so this clone is standing on an old view of $target. Fetch and rebase onto it, or say --allow-behind if you know why it is behind."
fi
if [ "$na" -gt 1 ] && ! has carry-all "$@"; then
  die "this push would add $na commits and only one of them can be yours by default. Name the ones you mean with --carry-all, or push a branch of your own: a clone that carries another lane's series is how main gained sixteen commits nobody announced on 2026-12-23."
fi
# A TABLE EVERY LANE WRITES AND NOBODY OWNS. tools/release/products.json lost 679 lines twice in one hour on
# 2026-12-23, both times because a commit carried an older branch's copy of it, and both times a person reading
# the diff caught it rather than a check. The rule lives in its own script with its own fixtures
# (products-removal-guard.py --self-test): a product key, a web block, a bump block or a version_series entry
# that the target carries and this push does not is refused by name, unless the push's own messages declare it
# a retirement and name the product.
if ! command -v python3 >/dev/null 2>&1; then
  die "python3 is not on PATH, so whether this push removes something the target's products.json carries was not measured"
fi
python3 "$(cd "$(dirname "$0")" && pwd)/products-removal-guard.py" --repo "$(git rev-parse --show-toplevel)" --before "$tgt" --after "$branch"
grc=$?
[ "$grc" = "0" ] || die "the products.json comparison refused this push (exit $grc; the lines above name what it would remove, or say why it could not be measured)"

echo "ok: $na commit(s) to add, $nb behind, and nothing in this push that was not accounted for"
exit 0
