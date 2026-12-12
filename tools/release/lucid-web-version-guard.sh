#!/usr/bin/env bash
# A change to the bytes the site serves moves the version, or it does not ship.
#
# 12 December, 06:40: commit 4b936288 changed lucid-web under version 1.10.18 - "Follow the phone" became a
# declared key instead of a language test - and the site deployed it. The Android chain then could not close
# its drift and was right not to: a payload may not move under a version that did not (release-payload.yml's
# own rule), so no payload could carry the site's new bytes at 1.10.18, and no APK could package them.
#
# The payload rule was not too strict. An installed phone compares versions, so content that ships inside an
# APK under a version that did not move never reaches it: the phone asks "is there anything newer than me",
# the answer is no, and the fix sits on the server forever. That is why the version is the thing that has to
# move when the bytes move, and why this check refuses the commit rather than the pack.
#
# usage: lucid-web-version-guard.sh --base SHA --head SHA [--web lucid-web] [--selftest]
# exit:  0 the version moved with the bytes, or the bytes did not move
#        1 the bytes moved and the version did not
#        3 the comparison could not be made (a commit that is not here, a version file that is not JSON)
set -uo pipefail

web="lucid-web"
base=""; head=""; selftest=0
while [ $# -gt 0 ]; do
  case "$1" in
    --base) base="$2"; shift 2 ;;
    --head) head="$2"; shift 2 ;;
    --web) web="$2"; shift 2 ;;
    --selftest) selftest=1; shift ;;
    *) echo "FAIL: unknown argument $1" >&2; exit 1 ;;
  esac
done

version_of() { # rev -> the version in that commit's version.json, empty when it cannot be read
  git show "$1:$web/version.json" 2>/dev/null | python3 -c 'import json,sys
try:
    d=json.load(sys.stdin)
except Exception:
    sys.exit(0)
print(((d or {}).get("version") or "") if isinstance(d,dict) else "")' 2>/dev/null || true
}

check() { # base head -> 0 | 1 | 3
  local base="$1" head="$2"
  git cat-file -e "$base^{commit}" 2>/dev/null || { echo "COULD NOT MEASURE: $base is not in this clone, so what this push changed cannot be read"; return 3; }
  git cat-file -e "$head^{commit}" 2>/dev/null || { echo "COULD NOT MEASURE: $head is not in this clone"; return 3; }
  local changed
  changed=$(git diff --name-only "$base" "$head" -- "$web" | grep -v -x "$web/version.json" || true)
  if [ -z "$changed" ]; then
    echo "PASS: nothing under $web/ changed except version.json, so the site's bytes are the same and the version may stand"
    return 0
  fi
  local before after
  before=$(version_of "$base"); after=$(version_of "$head")
  if [ -z "$before" ] || [ -z "$after" ]; then
    echo "COULD NOT MEASURE: $web/version.json did not read as JSON with a version in $base ('$before') or $head ('$after'), so nothing was compared"
    return 3
  fi
  if [ "$before" != "$after" ]; then
    echo "PASS: $web/ changed and the version moved with it, $before -> $after"
    echo "      the files: $(printf '%s' "$changed" | head -5 | tr '\n' ' ')"
    return 0
  fi
  echo "FAIL: the payload may not move under a version that did not."
  echo "      $web/ changed at version $after, and version.json still says $after:"
  printf '%s\n' "$changed" | head -10 | sed 's/^/        /'
  echo "      An installed phone compares versions, so content that ships inside an APK under a version"
  echo "      that did not move never reaches it - the phone asks whether anything is newer, and the answer"
  echo "      is no. And no payload can be packed for these bytes at $after: a payload may not move under a"
  echo "      version that did not (release-payload.yml). Bump $web/version.json in the same commit."
  return 1
}

if [ "$selftest" = 1 ]; then
  # Every case planted in a throwaway repo, because a guard whose green was never shown to be able to go red
  # is the shape this project keeps getting bitten by. Case 1 is 4b936288 itself: content changed, version
  # not.
  st=0
  d=$(mktemp -d) || { echo "selftest FAIL: no temp dir"; exit 1; }
  (
    cd "$d" || exit 1
    git init -q . && git config user.email t@t && git config user.name t
    mkdir -p "$web"
    printf '{"product":"lucid","version":"1.10.18"}\n' > "$web/version.json"
    printf 'v1\n' > "$web/index.html"
    git add -A && git commit -qm base
  ) || { echo "selftest FAIL: could not build the fixture repo"; exit 1; }
  c0=$(git -C "$d" rev-parse HEAD)

  # 1. the 4b936288 shape: served bytes move, version does not
  printf 'v2\n' > "$d/$web/index.html"
  git -C "$d" add -A && git -C "$d" commit -qm "content only"
  c1=$(git -C "$d" rev-parse HEAD)
  out=$(cd "$d" && check "$c0" "$c1"); rc=$?
  [ "$rc" = "1" ] || { echo "selftest FAIL: a content change with no version bump exited $rc, wanted 1"; st=1; }
  printf '%s' "$out" | grep -q 'the payload may not move under a version that did not' || { echo "selftest FAIL: the refusal did not use the payload rule's sentence"; st=1; }

  # 2. content moves and the version moves with it
  printf 'v3\n' > "$d/$web/index.html"
  printf '{"product":"lucid","version":"1.10.19"}\n' > "$d/$web/version.json"
  git -C "$d" add -A && git -C "$d" commit -qm "content and version"
  c2=$(git -C "$d" rev-parse HEAD)
  out=$(cd "$d" && check "$c1" "$c2"); rc=$?
  [ "$rc" = "0" ] || { echo "selftest FAIL: a content change with a version bump exited $rc, wanted 0: $out"; st=1; }

  # 3. a version bump on its own is allowed - the version is moving ahead of the bytes it will carry
  printf '{"product":"lucid","version":"1.10.20"}\n' > "$d/$web/version.json"
  git -C "$d" add -A && git -C "$d" commit -qm "version only"
  c3=$(git -C "$d" rev-parse HEAD)
  out=$(cd "$d" && check "$c2" "$c3"); rc=$?
  [ "$rc" = "0" ] || { echo "selftest FAIL: a version-only change exited $rc, wanted 0: $out"; st=1; }

  # 4. a base that is not here is could-not-measure, not a pass
  out=$(cd "$d" && check 0000000000000000000000000000000000000000 "$c3"); rc=$?
  [ "$rc" = "3" ] || { echo "selftest FAIL: a missing base exited $rc, wanted 3: $out"; st=1; }

  rm -rf "$d"
  [ "$st" = "0" ] && echo "selftest: a content change with no version bump is refused with the payload rule's sentence, a content change with a bump passes, a version-only change passes, and a base that is not here is could-not-measure"
  exit "$st"
fi

[ -n "$base" ] || { echo "FAIL: nothing was compared: no --base was given"; exit 1; }
[ -n "$head" ] || { echo "FAIL: nothing was compared: no --head was given"; exit 1; }
check "$base" "$head"
