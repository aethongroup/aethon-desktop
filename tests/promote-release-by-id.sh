#!/usr/bin/env bash
# The promote publishes by ID, because the tag cannot address a draft.
#
# Measured 2026-12-19 on PRISM desktop 1.0.143 (run 50444366499): eight installers, ten assets with their
# identity documents, digests matching, and then "FAIL: the draft could not be published" about release
# 488767936 - which answered 200 by id and 404 by tag, because `gh release edit <tag>` resolves through
# GET /releases/tags/<tag> and that endpoint does not return drafts.
#
# This case runs the real script against a stub gh in a throwaway directory, with a stub version check beside
# it, and asserts what it actually did: a PATCH by id, a read-back by id, and COULD-NOT-MEASURE (exit 2) when
# no release carries the tag - never a silent success.
set -uo pipefail
here=$(cd "$(dirname "$0")/.." && pwd)
st=$(mktemp -d) || exit 1
trap 'rm -rf "$st"' EXIT
cp "$here/tools/release/promote-release.sh" "$st/"
# The version guard is not what this case is about, and it reads the network; here it always agrees.
printf '#!/usr/bin/env node\nprocess.exit(0)\n' > "$st/assert-version-forward.mjs"
mkdir -p "$st/bin"
cat > "$st/bin/gh" <<'STUB'
#!/usr/bin/env bash
echo "gh $*" >> "$GH_LOG"
case "$*" in
  *"releases?per_page=100"*) printf '%s\n' "${FAKE_ID:-4242}"; exit 0 ;;
  *"-X PATCH"*) exit 0 ;;
  *"releases/4242"*|*"releases/${FAKE_ID:-4242}"*) printf '%s\n' "${FAKE_DRAFT:-false}"; exit 0 ;;
esac
echo "stub gh: unexpected call: $*" >&2; exit 99
STUB
chmod +x "$st/bin/gh"

n=0; bad=0
t() { # <name> <want rc> <want text> [env...]
  local name=$1 want_rc=$2 want=$3; shift 3
  local out rc
  out=$(PATH="$st/bin:$PATH" GH_LOG="$st/gh.log" "$@" bash "$st/promote-release.sh" prism-desktop-v1.0.143 --repo aethongroup/aethon-desktop 2>&1) && rc=0 || rc=$?
  n=$((n+1))
  if [ "$rc" != "$want_rc" ] || ! printf '%s' "$out" | grep -qF "$want"; then
    bad=$((bad+1)); echo "FAIL $name: exit $rc (wanted $want_rc), wanted '$want'"; printf '%s\n' "$out" | sed 's/^/    /'
  else echo "ok    $name -> exit $rc, and it said why"; fi
}

: > "$st/gh.log"
t publishes-by-id 0 'PUBLISHED: prism-desktop-v1.0.143 is public (release 4242)' env
grep -q -- '-X PATCH repos/aethongroup/aethon-desktop/releases/4242' "$st/gh.log" \
  && echo "ok    the publish was a PATCH by id, not an edit by tag" \
  || { bad=$((bad+1)); echo "FAIL the publish did not go by id:"; sed 's/^/    /' "$st/gh.log"; }
grep -q 'releases/4242 --jq .draft' "$st/gh.log" \
  && echo "ok    and it read the draft state back by id" \
  || { bad=$((bad+1)); echo "FAIL it did not read the state back by id:"; sed 's/^/    /' "$st/gh.log"; }

t no-such-release-is-could-not-measure 2 'COULD-NOT-MEASURE' env FAKE_ID=null
t a-release-that-stays-a-draft-is-a-failure 1 'still reads draft=true' env FAKE_DRAFT=true

echo "$( [ "$bad" = 0 ] && echo "promote-release-by-id: PASS ($n cases, and the gh log proves the calls)" || echo "promote-release-by-id: FAIL ($bad problem(s))")"
[ "$bad" = 0 ] || exit 1
