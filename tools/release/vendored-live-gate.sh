#!/usr/bin/env bash
# Does the vendored copy of the site inside this product still equal the site?
#
# A vendored tree is a copy of a thing that keeps moving. CORTEX's desk-src/app was 123 files of 152
# stale against the live site - app.js and app.css among them - and nothing in the build compared it to
# anything, so the desktop package shipped a mirror of the site as it stood weeks ago under the right
# name and the right version. A copy that is never compared is not a copy, it is a different app.
#
# This does not write into the tree. It mirrors the live site into a temporary directory with
# tools/release/mirror-live.mjs (which verifies every served byte against the hash the site publishes
# for it), then compares that against the tree the build is about to package. Any file the site serves
# that the tree lacks, or that differs by one byte, fails the build and is named.
#
# One crawl of the site per build: that is the whole point of the check and it is the only request this
# makes to production.
#
# usage: bash tools/release/vendored-live-gate.sh --base https://cortex-datum.pages.dev --into cortex/desk-src/app
set -uo pipefail
# The comparison is a function so the self-test can run it against two directories it built itself: the
# crawl is the expensive part and the network is not what is being proved here.
compare_tree() { # <mirror dir> <vendored dir>
  _mirror="$1"; _into="$2"
  N=0; MISSING=0; STALE=0
  while IFS= read -r f; do
    rel="${f#"$_mirror"/}"
    N=$((N+1))
    if [ ! -f "$_into/$rel" ]; then
      echo "MISSING: $rel - the site serves it and the vendored tree does not have it"
      MISSING=$((MISSING+1))
      continue
    fi
    if ! cmp -s "$f" "$_into/$rel"; then
      echo "STALE: $rel - the site's bytes differ from the vendored copy"
      STALE=$((STALE+1))
    fi
  done < <(find "$_mirror" -type f | sort)
}

# A copy that is never compared is not a copy, and a comparison nobody has seen fail is not a comparison.
# Four planted trees: identical passes; one byte different is stale; a file the site serves and the tree
# lacks is missing; and a file the tree has and the site does not is NOT a finding - the vendored tree is
# allowed to carry things the site does not serve, and failing on those would refuse every real tree.
if [ "${1:-}" = "--self-test" ]; then
  st=$(mktemp -d) || { echo "SELF-TEST: no temp dir"; exit 3; }
  trap 'rm -rf "$st"' EXIT
  mkdir -p "$st/mirror/a" "$st/same/a" "$st/byte/a" "$st/missing/a" "$st/extra/a"
  printf 'index\n' > "$st/mirror/index.html"; printf 'app\n' > "$st/mirror/a/app.js"
  cp -r "$st/mirror/." "$st/same/"; cp -r "$st/mirror/." "$st/byte/"; cp -r "$st/mirror/." "$st/missing/"
  printf 'app2\n' > "$st/byte/a/app.js"
  rm -f "$st/missing/a/app.js"
  cp -r "$st/mirror/." "$st/extra/"; printf 'only in the tree\n' > "$st/extra/local.txt"
  bad=0
  ck() { # name want-missing want-stale dir
    out=$(compare_tree "$st/mirror" "$4" 2>&1); 
  # no-fail: grep -c exits 1 when it counts zero, and zero is the count this line wants - the number is read on the next line, so a swallow here hides nothing
  got_m=$(printf '%s' "$out" | grep -c '^MISSING:' || true); got_s=$(printf '%s' "$out" | grep -c '^STALE:' || true)
    if [ "$got_m" = "$2" ] && [ "$got_s" = "$3" ]; then
      echo "PASS self-test: $1 -> $got_m missing, $got_s stale"
    else
      bad=$((bad+1)); echo "SELF-TEST FAIL: $1 -> $got_m missing and $got_s stale, wanted $2 and $3"
      printf '%s\n' "$out" | sed 's/^/    /'
    fi
  }
  ck "byte for byte" 0 0 "$st/same"
  ck "one byte different" 0 1 "$st/byte"
  ck "a file the site serves and the tree lacks" 1 0 "$st/missing"
  ck "a file only the tree has" 0 0 "$st/extra"
  if [ "$bad" -ne 0 ]; then echo "SELF-TEST FAILED: $bad case(s) did not behave"; exit 1; fi
  echo "SELF-TEST PASS: identical trees agree, one changed byte is stale, a served file the tree lacks is missing, and a file only the tree carries is not a finding"
  exit 0
fi

BASE=""; INTO=""
while [ $# -gt 0 ]; do
  case "$1" in
    --base) BASE="${2:?--base needs a URL}"; shift 2 ;;
    --into) INTO="${2:?--into needs a directory}"; shift 2 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done
[ -n "$BASE" ] && [ -n "$INTO" ] || { echo "usage: $0 --base URL --into DIR" >&2; exit 2; }
[ -d "$INTO" ] || { echo "FAIL: there is no vendored tree at $INTO, so this build has nothing to compare and nothing to package"; exit 1; }

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
echo "== mirroring $BASE into a temporary directory, not into the tree"
# mirror-live.mjs writes web-taken.txt into the current directory, and a build guard has no business
# overwriting the one the build itself will read. It also must not land inside the folder this script
# compares: on 9 Dec it did, so the gate demanded that the build tree carry the mirror's own stamp and
# went red on a file the site does not serve at all (GET /web-taken.txt is 404). The mirror now runs
# from a sibling directory and packages into $TMP/tree, so what is compared is what the site serves.
REPO=$(pwd)
mkdir -p "$TMP/stamp" "$TMP/tree"
( cd "$TMP/stamp" && node "$REPO/tools/release/mirror-live.mjs" --base "$BASE" --into "$TMP/tree" ) 2>&1 | sed 's/^/  /'
MIRROR_RC=${PIPESTATUS[0]}
if [ "$MIRROR_RC" -ne 0 ]; then
  echo "FAIL: the mirror of $BASE did not complete cleanly (exit $MIRROR_RC), so there is nothing trustworthy to compare the vendored tree against"
  exit 1
fi

echo "== comparing the live site against $INTO"
compare_tree "$TMP/tree" "$INTO"

echo "== $N file(s) compared against the live site"
if [ "$MISSING" -gt 0 ] || [ "$STALE" -gt 0 ]; then
  echo "FAIL: $INTO disagrees with $BASE - $MISSING missing, $STALE stale of $N compared."
  echo "A package built from this tree would carry the site as it stood when the tree was last mirrored, under today's version number."
  exit 1
fi
echo "PASS: every file the site serves is in $INTO, byte for byte ($N files)"
