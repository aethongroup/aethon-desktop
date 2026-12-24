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
# usage: lucid-web-version-guard.sh --base SHA --head SHA [--web lucid-web] [--live URL] [--selftest]
# exit:  0 the version moved with the bytes, the bytes did not move, or the bytes moved BACK to what the
#          live site already serves
#        1 the bytes moved and the version did not
#        3 the comparison could not be made (a commit that is not here, a version file that is not JSON,
#          or --live was given and the live build could not be read)
set -uo pipefail

web="lucid-web"
base=""; head=""; selftest=0; live=""
while [ $# -gt 0 ]; do
  case "$1" in
    --base) base="$2"; shift 2 ;;
    --head) head="$2"; shift 2 ;;
    --web) web="$2"; shift 2 ;;
    --live) live="${2%/}"; shift 2 ;;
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

# The build id a commit's tree derives. Extracted from the commit rather than read from the working tree,
# so the answer is about the commit this run is judging and not about whatever the checkout happens to hold.
derive_build() { # rev -> the derived id on stdout, empty when it cannot be derived
  local rev="$1" tmp id err
  tmp=$(mktemp -d) || return 1
  # A git work tree, not an archive extraction: the id is now the files git tracks, and an extracted archive
  # has no repository to ask, so the derivation refuses there. Extracting was the same copy assumption that
  # broke the stamper, and swallowing its error with 2>/dev/null made this guard answer "cannot derive" for a
  # reason nobody could see - a guard that fails silently reads as protection and is none.
  if ! git worktree add --detach -q "$tmp" "$rev" 2>/dev/null; then
    rm -rf "$tmp"; echo "lucid-web-version-guard: git could not make a work tree at $rev, so the commit's id cannot be derived" >&2; return 1
  fi
  err=$(mktemp)
  id=$( cd "$tmp" && python3 tools/release/build-id.py lucid --from-tree "$web" 2>"$err" | tail -1 )
  if [ -z "$id" ]; then
    echo "lucid-web-version-guard: the derivation for $rev answered nothing, and said:" >&2
    tail -5 "$err" >&2
    id=""
  fi
  rm -f "$err"
  git worktree remove --force "$tmp" 2>/dev/null || rm -rf "$tmp"
  [ -n "$id" ] || return 1
  printf '%s' "$id"
}

# What the live site says it is serving. A read that does not answer is not a build id.
live_build() {
  curl -s --max-time 20 "$live/version.json" 2>/dev/null | python3 -c 'import json,sys
try:
    d=json.load(sys.stdin)
except Exception:
    sys.exit(0)
print((d or {}).get("build") or "")' 2>/dev/null || true
}

# Is this commit only a stamp? Take every file it changed under the web tree, put the base commit's id
# where this commit's id appears, drop the build field from version.json, and compare. Nothing left to
# compare means the commit renamed the bytes and nothing else.
#
# Written as its own function so the branch can be planted in --selftest with ids the fixture can name:
# the fixture repo has no tools/release/build-id.py, so the derivation there answers nothing and a branch
# reachable only through a real derivation would never be seen passing or failing in the suite.
stamp_only() { # base head base_id head_id -> 0 only a stamp, 1 anything else moved
  local base="$1" head="$2" base_id="$3" head_id="$4" files
  files=$(git diff --name-only "$base" "$head" -- "$web" | grep -v -x "$web/version.json" || true)
  files="$files $(printf '%s\n' "$(git diff --name-only "$base" "$head" -- "$web/version.json" || true)")"
  python3 - "$base" "$head" "$base_id" "$head_id" $files <<'PYSTAMP'
import subprocess, sys, json
base, head, base_id, head_id, files = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5:]
if not files:
    sys.exit(1)
def show(rev, path):
    r = subprocess.run(['git', 'show', f'{rev}:{path}'], capture_output=True)
    return r.stdout if r.returncode == 0 else None
for path in files:
    b, h = show(base, path), show(head, path)
    if b is None or h is None:
        print('a file is not in both commits: ' + path); sys.exit(1)
    try:
        bs, hs = b.decode(), h.decode()
    except UnicodeDecodeError:
        print('a changed file is not text: ' + path); sys.exit(1)
    hs = hs.replace(head_id, base_id)
    if path.endswith('version.json'):
        try:
            bj, hj = json.loads(bs), json.loads(hs)
        except Exception:
            print('version.json did not read as JSON'); sys.exit(1)
        for d in (bj, hj):
            if isinstance(d, dict):
                d.pop('build', None)
        if bj != hj:
            print('version.json changed in more than its build field'); sys.exit(1)
        continue
    if bs != hs:
        print('the content of ' + path + ' changed, not only the id it carries'); sys.exit(1)
sys.exit(0)
PYSTAMP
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
  # The comparison above is between two commits, so it cannot tell a move from a restore: a commit that
  # puts back the bytes the live site already serves changes files under $web/ and leaves the version
  # alone, and refusing it would make a revert impossible without bumping a version for bytes that never
  # moved. So when the guard is told where the live site is, the head's own derived build id is compared
  # with the build the site reports. Equal means a person loading the site gets the same bytes before and
  # after this commit, and the commit passes with that sentence. Unequal still fails, below.
  if [ -n "$live" ]; then
    local head_build live_id
    head_build=$(derive_build "$head" || true)
    live_id=$(live_build || true)
    if [ -z "$head_build" ] || [ -z "$live_id" ]; then
      echo "COULD NOT MEASURE: the live site ($live) was given but the comparison could not be made - head derives '${head_build:-nothing}' and the site reports '${live_id:-nothing}', so whether these bytes move is unknown"
      return 3
    fi
    if [ "$head_build" = "$live_id" ]; then
      echo "PASS: $web/ changed and the version did not, but the tree at $head derives $head_build, which is the build the live site already reports - this commit restores the bytes a person is loading, so nothing moves under the version"
      return 0
    fi
  fi
  # A STAMP IS NOT A MOVE - see stamp_only() above check(). The ids are derived here, and the question is
  # asked only when both commits derive one and they differ.
  if [ -n "$live" ]; then
    local base_id head_id
    base_id=$(derive_build "$base" || true)
    head_id=$(derive_build "$head" || true)
    # THE SAME ID MEANS THE SAME PAYLOAD. The derivation is content-addressed: if the tree derives the same
    # id before and after the commit, the bytes that id names have not moved, whatever text the carriers now
    # hold. That is the ordinary stamp, measured on b9b9a487 (1.10.146): 170000a0 and b9b9a487 both derive
    # v1b311ba, and the guard still redded it because it only had the "the id changed and the files match
    # under it" case below - which is the rarer shape.
    if [ -n "$base_id" ] && [ -n "$head_id" ] && [ "$base_id" = "$head_id" ]; then
      echo "PASS: $web/ changed and the version did not, but the tree derives $head_id before and after this commit - the id names the content, so the payload has not moved and only the carriers' text has. A stamp, not a payload move"
      return 0
    fi
    if [ -n "$base_id" ] && [ -n "$head_id" ] && [ "$base_id" != "$head_id" ] && stamp_only "$base" "$head" "$base_id" "$head_id"; then
      echo "PASS: $web/ changed and the version did not, and the only thing that moved is the build id ($base_id -> $head_id): every changed file is identical once this commit's id is read as the base's, so these are the same bytes under a new name - a stamp, not a payload move"
      return 0
    fi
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

  # 1b. THE STAMP SHAPE, planted with ids the fixture can name: the commit changes index.html and sw.js
  # only by carrying a new id, and version.json only in its build field. That is the second half of every
  # cut here, and until 2026-12-24 the guard redded it on every release.
  git -C "$d" checkout -q "$c1" -- .
  printf 'v2\n' > "$d/$web/index.html"
  printf 'cache v1111111\n' > "$d/$web/sw.js"
  git -C "$d" add -A && git -C "$d" commit -qm "before the stamp"
  cb=$(git -C "$d" rev-parse HEAD)
  printf 'v2\n' > "$d/$web/index.html"
  printf '{"product":"lucid","version":"1.10.18","build":"v2222222"}\n' > "$d/$web/version.json"
  printf 'cache v2222222\n' > "$d/$web/sw.js"
  git -C "$d" add -A && git -C "$d" commit -qm "stamp v2222222"
  cs=$(git -C "$d" rev-parse HEAD)
  if (cd "$d" && stamp_only "$cb" "$cs" "v1111111" "v2222222" >/dev/null 2>&1); then echo "selftest ok: a stamp - the same bytes under a new id - is recognised, so it is not called a payload move"; else echo "selftest FAIL: a stamp commit was not recognised as a stamp"; st=1; fi
  # and one character of real content hiding behind the new id is not a stamp
  printf 'v2 changed\n' > "$d/$web/index.html"
  git -C "$d" add -A && git -C "$d" commit -qm "content plus id"
  cc=$(git -C "$d" rev-parse HEAD)
  if (cd "$d" && stamp_only "$cb" "$cc" "v1111111" "v2222222" >/dev/null 2>&1); then echo "selftest FAIL: a content change hiding behind a new id was accepted as a stamp"; st=1; else echo "selftest ok: one changed character behind the new id is still refused, so the stamp rule cannot be used to smuggle content"; fi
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

  # The restore case needs the head tree to derive a build id, so the fixture repo gets a stand-in for
  # tools/release/build-id.py that answers from a file, and the live site is a directory curl can read.
  # Everything else in the path is the shipped code: git archive, the derivation, the curl, the JSON read.
  mkdir -p "$d/tools/release" "$d/live"
  printf 'print(open("lucid-web/.build-id").read().strip())\n' > "$d/tools/release/build-id.py"
  printf 'vLIVE\n' > "$d/$web/.build-id"
  printf '{"product":"lucid","version":"1.10.20","build":"vLIVE"}\n' > "$d/live/version.json"
  git -C "$d" add -A && git -C "$d" commit -qm "the id the live site is built from" || true
  c4=$(git -C "$d" rev-parse HEAD)

  # 5. a commit that puts the served bytes back, version unchanged, passes and says it is a restore
  printf 'v1\n' > "$d/$web/index.html"
  git -C "$d" add -A && git -C "$d" commit -qm "restore the served page"
  c5=$(git -C "$d" rev-parse HEAD)
  out=$(cd "$d" && live="file://$d/live" && check "$c4" "$c5"); rc=$?
  [ "$rc" = "0" ] || { echo "selftest FAIL: a restore to the live build exited $rc, wanted 0: $out"; st=1; }
  printf '%s' "$out" | grep -q 'restores the bytes a person is loading' || { echo "selftest FAIL: the restore pass did not say what it was: $out"; st=1; }

  # 6. the same shape, but the tree derives something the live site is not serving: still refused
  printf 'v9\n' > "$d/$web/index.html"
  printf 'vOTHER\n' > "$d/$web/.build-id"
  git -C "$d" add -A && git -C "$d" commit -qm "a real move under the same version"
  c6=$(git -C "$d" rev-parse HEAD)
  out=$(cd "$d" && live="file://$d/live" && check "$c5" "$c6"); rc=$?
  [ "$rc" = "1" ] || { echo "selftest FAIL: a real move with a live site given exited $rc, wanted 1: $out"; st=1; }
  printf '%s' "$out" | grep -q 'the payload may not move under a version that did not' || { echo "selftest FAIL: the real move did not use the payload rule's sentence: $out"; st=1; }

  # 7. the live site cannot be read: could-not-measure, never a pass
  out=$(cd "$d" && live="file://$d/not-a-site" && check "$c5" "$c6"); rc=$?
  [ "$rc" = "3" ] || { echo "selftest FAIL: an unreadable live site exited $rc, wanted 3: $out"; st=1; }

  rm -rf "$d"
  [ "$st" = "0" ] && echo "selftest: a content change with no version bump is refused with the payload rule's sentence; a content change with a bump passes; a version-only change passes; a base that is not here is could-not-measure; a restore to the live build passes and says so; the same shape deriving a build the live site is not serving is still refused; an unreadable live site is could-not-measure"
  exit "$st"
fi

[ -n "$base" ] || { echo "FAIL: nothing was compared: no --base was given"; exit 1; }
[ -n "$head" ] || { echo "FAIL: nothing was compared: no --head was given"; exit 1; }
check "$base" "$head"
