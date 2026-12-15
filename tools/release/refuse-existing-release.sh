#!/usr/bin/env bash
# Refuse to publish a release under a tag that is already taken.
#
#   tools/release/refuse-existing-release.sh <tag> [<repo>]
#   tools/release/refuse-existing-release.sh --self-test
#
# Exit 0: neither the release nor the tag exists, so a `gh release create` may proceed.
# Exit 1: one of them exists. Nothing was written, and the message names the tag in the way.
# Exit 3: this could not be measured (no gh, no git, no origin) - never a pass.
#
# Why this is a file and not two lines in each workflow. A published release and its tag are never deleted
# and recreated to retry: the second attempt looks clean while the first attempt's evidence is gone, and a
# recreated tag can point at a different sha with nothing recording that it moved. The ten numbered manual
# PRISM workflows each carried `gh release delete <tag> --cleanup-tag -y ... || true` before their create,
# and `|| true` meant a failed delete still fell through to create. Eleven hand-written copies of the guard
# that replaced them would be the same drift in a new place, so the reads and the refusals live here and
# every caller passes its tag.
#
# The tag read is separate from the release read on purpose: a tag can exist with no release (a draft that
# was never published, or a hand-pushed tag), and creating a release on it would move the name.
set -uo pipefail

refuse() { echo "REFUSING TO PUBLISH: $*"; exit 1; }
cannot() { echo "COULD NOT MEASURE: $*"; exit 3; }

release_exists() { # tag repo -> 0 exists, 1 absent, 3 unreadable
  local out rc
  out=$(gh release view "$1" ${2:+--repo "$2"} 2>&1); rc=$?
  [ "$rc" = 0 ] && return 0
  # gh answers 404 for a release that is not there; anything else is a read that did not happen.
  case "$out" in *"release not found"*|*"Not Found"*|*"HTTP 404"*) return 1 ;; esac
  return 3
}

tag_exists() { # tag -> 0 exists, 1 absent, 3 unreadable
  local out rc
  out=$(git ls-remote --exit-code --tags origin "refs/tags/$1" 2>&1); rc=$?
  [ "$rc" = 0 ] && return 0
  [ "$rc" = 2 ] && return 1
  return 3
}

main() {
  local tag="${1:?usage: refuse-existing-release.sh <tag> [<repo>]}" repo="${2:-${GITHUB_REPOSITORY:-}}"
  command -v gh >/dev/null 2>&1 || cannot "gh is not on this machine, so whether $tag is taken cannot be read"
  command -v git >/dev/null 2>&1 || cannot "git is not on this machine, so whether the tag $tag exists cannot be read"
  local r
  release_exists "$tag" "$repo"; r=$?
  [ "$r" = 3 ] && cannot "the release $tag could not be read, so this run cannot tell whether it exists"
  if [ "$r" = 0 ]; then
    refuse "the release $tag already exists, so this run would have to delete it first. It does not. Bump the version, or remove that release deliberately by hand and re-run."
  fi
  tag_exists "$tag"; r=$?
  [ "$r" = 3 ] && cannot "the tag $tag could not be read from origin, so this run cannot tell whether it exists"
  if [ "$r" = 0 ]; then
    refuse "the tag $tag already exists without a release of that name, so publishing would move it. Bump the version, or delete that tag deliberately by hand and re-run."
  fi
  echo "tag $tag is free: no release and no tag of that name, so a create may proceed"
  return 0
}

self_test() {
  command -v git >/dev/null 2>&1 || { echo "self-test: no git, so this is unmeasured"; return 3; }
  local tmp bad=0
  tmp=$(mktemp -d); trap 'rm -rf "${tmp:-}"' EXIT
  git init -q --bare "$tmp/origin.git"
  git init -q "$tmp/work"; ( cd "$tmp/work" && git remote add origin "$tmp/origin.git" )
  mkdir -p "$tmp/gh"
  # a gh that answers one question: does the release exist?
  cat > "$tmp/gh/gh" <<'FAKE'
#!/usr/bin/env bash
case "$*" in
  "release view "*) if [ -f "$GH_SAYS/exists" ]; then echo "v9"; exit 0; else echo "release not found" >&2; exit 1; fi ;;
esac
echo "fake gh: unhandled $*" >&2; exit 3
FAKE
  chmod +x "$tmp/gh/gh"
  export GH_SAYS="$tmp/gh"

  run() { ( cd "$tmp/work" && PATH="$tmp/gh:$PATH" bash "$OLDPWD/tools/release/refuse-existing-release.sh" "$@" ); }

  # 1. a release that exists is refused, and nothing is written
  : > "$tmp/gh/exists"
  out=$(run v1.0.0 2>&1); rc=$?
  if [ "$rc" = 1 ] && printf '%s' "$out" | grep -q 'the release v1.0.0 already exists'; then echo "ok   an existing release is refused, rc=1"
  else bad=$((bad+1)); echo "FAIL existing release: rc=$rc out=$out"; fi
  rm -f "$tmp/gh/exists"

  # 2. a tag without a release is refused
  ( cd "$tmp/work" && git -c user.email=a@b -c user.name=x commit -q --allow-empty -m x && git tag v1.0.0 && git push -q origin v1.0.0 ) 2>/dev/null
  out=$(run v1.0.0 2>&1); rc=$?
  if [ "$rc" = 1 ] && printf '%s' "$out" | grep -q 'already exists without a release'; then echo "ok   a tag without a release is refused, rc=1"
  else bad=$((bad+1)); echo "FAIL tag only: rc=$rc out=$out"; fi

  # 3. the clean case still reaches create - the case that proves this did not turn publishing off
  out=$(run v2.0.0 2>&1); rc=$?
  if [ "$rc" = 0 ] && printf '%s' "$out" | grep -q 'tag v2.0.0 is free'; then echo "ok   a free tag passes, rc=0"
  else bad=$((bad+1)); echo "FAIL free tag: rc=$rc out=$out"; fi

  if [ "$bad" = 0 ]; then echo "self-test: an existing release, a tag without a release, and a free tag are told apart"; return 0; fi
  echo "SELFTEST FAIL: $bad case(s)"; return 1
}

if [ "${1:-}" = "--self-test" ]; then self_test; exit $?; fi
main "$@"
