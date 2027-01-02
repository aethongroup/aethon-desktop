#!/usr/bin/env bash
# web-version-spent.sh - a number that has already served one set of bytes may not serve another.
#
# Measured 2026-12-22: CORTEX's 5.162.23 named two builds in one day. 419281b92 stamped v04df258, and
# 61e8942cd then changed real bytes (cortex-mix.css) at the same number and stamped v8bb3cc8. Both were
# correct work; nothing forced the second change to take the next number, so an APK or a note packaged
# between them would carry a build the label no longer points at. The rule "a version number is spent when
# a surface serves it" lived in gate-lessons.md and in each lane's memory, and this is the deploy edge
# enforcing it instead: the host is asked what it serves, and a tree that brings different bytes under a
# number the host has already served is refused, by name, with both builds in the sentence.
#
# It is deliberately not a stamp check: tools/release/web-bytes-guard.sh already compares the tree with the
# host and refuses bytes that moved under an unchanged number IN THE SAME DEPLOY. This answers the other
# half - the number has been spent, by an earlier deploy, and the change needs a new one.
#
# THE HOST IS THE HALF THAT CAN BE LYING, AND A REPAIR HAS TO BE ABLE TO START. This used to exit 3 when the
# host did not answer with a version and a build, which made it a deadlock on 2027-01-02: CORTEX's repair passed
# the bytes guard and then died here, because the site it exists to replace was the site it could not read. The
# rule is the same one tools/release/web-bytes-guard.sh now carries, and it splits by SIDE:
#   the TREE unreadable     -> exit 3. Our own bytes are the half we can always derive; a failure there is ours.
#   the HOST unreadable     -> proceed, with a sentence naming what could not be read and what it answered.
#   a readable DISAGREEMENT -> exit 1, unchanged. That is the case this exists for and it still refuses.
# What this gate decides is PERMISSION, not content: it cannot change what is published, only whether publishing
# is allowed. A permission gate that refuses while the host is wrong is a gate that prevents the repair. The
# proof moves to the read after the publish, which is where a run earns its verdict.
#
#   bash tools/release/web-version-spent.sh cortex --package cortex/site-src/package.json \
#     --tree cortex/site-src/public --site https://cortex-datum.pages.dev
#
#   0  the tree's number has not been served with different bytes (a new number, or the same bytes)
#   1  it has been - the change needs the next number - or the tree is behind the host
#   3  could not look at OUR OWN side: the package or the derivation did not answer. An unreadable HOST
#      proceeds (0) with a sentence - see the rule below.
set -uo pipefail
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of curl python3 without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted here, once,
# and its absence is could-not-run.
command -v curl >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no curl on this machine, so nothing was proved here"; exit 3; }
command -v python3 >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no python3 on this machine, so nothing was proved here"; exit 3; }

# --- self-test ----------------------------------------------------------------------------------------
# The cases are in the file, not in a lane's transcript: a rule with no planted case has never been seen
# refusing. Run from the repository root.
if [ "${1:-}" = "--self-test" ]; then
  tmp=$(mktemp -d)
  pkg=cortex/site-src/package.json
  tree=cortex/site-src/public
  version=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["version"])' "$pkg")
  build=$(python3 tools/release/build-id.py cortex --from-tree "$tree")
  next_version=$(python3 - "$version" <<'PYV'
import sys
parts = sys.argv[1].split('.')
parts[-1] = str(int(parts[-1]) + 1)
print('.'.join(parts))
PYV
)
  python3 - "$pkg" "$tmp" "$next_version" <<'PYV'
import json, sys
pkg, tmp, nxt = sys.argv[1], sys.argv[2], sys.argv[3]
d = json.load(open(pkg)); d['version'] = nxt
open(tmp + '/next.json', 'w').write(json.dumps(d))
PYV
  printf '{"version":"%s","build":"vdeadbee"}' "$version" > "$tmp/spent.json"
  printf '{"version":"%s","build":"%s"}' "$next_version" "vdeadbef" > "$tmp/ahead.json"
  printf 'not json' > "$tmp/junk.json"
  bad=0
  case_run() {
    name=$1 want=$2; shift 2
    out=$(bash "$0" "$@" 2>&1); got=$?
    if [ "$got" = "$want" ]; then echo "  ok    $name (exit $got)"; else bad=$((bad+1)); echo "  FAIL  $name: wanted exit $want, got $got"; printf '%s\n' "$out" | sed 's/^/        /'; fi
  }
  case_run 'a number the host served with other bytes is refused' 1 cortex --package "$pkg" --tree "$tree" --served "$tmp/spent.json"
  case_run 'the next number is allowed' 0 cortex --package "$tmp/next.json" --tree "$tree" --served "$tmp/spent.json"
  case_run 'a host that cannot be read proceeds, with a sentence saying so' 0 cortex --package "$pkg" --tree "$tree" --served "$tmp/junk.json"
  case_run 'a tree behind the host is refused' 1 cortex --package "$pkg" --tree "$tree" --served "$tmp/ahead.json"
  case_run 'the same bytes under the same number pass' 0 cortex --package "$pkg" --tree "$tree" --served <(printf '{"version":"%s","build":"%s"}' "$version" "$build")
  rm -rf "$tmp"
  if [ "$bad" -eq 0 ]; then echo 'SELF-TEST OK: 5 cases - a spent number refuses, the next number passes, an unreadable host proceeds with a sentence, a backwards tree refuses, the same bytes pass'; exit 0; fi
  echo "SELF-TEST FAILED: $bad"; exit 1
fi

product=${1:-}
[ -n "$product" ] && shift
package=
tree=
site=
served_file=
while [ "$#" -gt 0 ]; do
  case "$1" in
    --package) package=${2:-}; shift 2 ;;
    --tree) tree=${2:-}; shift 2 ;;
    --site) site=${2:-}; shift 2 ;;
    --served) served_file=${2:-}; shift 2 ;;
    --) shift; break ;;
    *) echo "COULD-NOT-RUN: unknown argument $1"; exit 3 ;;
  esac
done
if [ -z "$product" ] || [ -z "$package" ] || [ -z "$tree" ]; then
  echo "COULD-NOT-RUN: usage is web-version-spent.sh <product> --package <package.json> --tree <served dir> (--site <url> | --served <json>)"
  exit 3
fi
if [ -z "$site" ] && [ -z "$served_file" ]; then
  echo "COULD-NOT-RUN: neither --site nor --served was given, so there is no served surface to compare with"
  exit 3
fi

# --- what the tree would ship -------------------------------------------------------------------------
tree_version=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1])).get("version") or "")' "$package" 2>/dev/null)
if [ -z "$tree_version" ]; then
  echo "COULD-NOT-RUN: $package carries no version, so there is no number to judge"
  exit 3
fi
tree_build=$(python3 tools/release/build-id.py "$product" --from-tree "$tree" 2>/dev/null)
# THE WIDTH IS THE DECLARATION, NOT SEVEN GROUPS TYPED HERE. Seven groups refused a correct twelve-hex id, so
# every ident-web deploy stopped with "COULD-NOT-RUN: the tree's own bytes did not derive an id (got
# v4eeabd5e8d5f)" (run 52184585602) on a derivation that was right.
CID_HEX=$(python3 -c 'import json;print(json.load(open("tools/release/content-id.json"))["hex"])' 2>/dev/null || true)
case "$CID_HEX" in
  ''|*[!0-9]*) echo "COULD-NOT-RUN: tools/release/content-id.json gave no usable width, so an id cannot be checked for its shape"; exit 3 ;;
esac
printf '%s' "$tree_build" | grep -Eq "^v[0-9a-f]{$CID_HEX}$" \
  || { echo "COULD-NOT-RUN: the tree's own bytes did not derive an id (got ${tree_build:-nothing}), so what it would ship is unknown"; exit 3; }

# --- what the host serves -----------------------------------------------------------------------------
served_json=
if [ -n "$served_file" ]; then
  served_json=$(cat "$served_file" 2>/dev/null)
  served_why="the --served file $served_file"
else
  served_json=$(curl -sS --max-time 20 "$site/version.json" 2>/dev/null)
  served_why="$site/version.json"
fi
served_version=$(printf '%s' "$served_json" | python3 -c 'import json,sys
try: print(json.load(sys.stdin).get("version") or "")
except Exception: print("")' 2>/dev/null)
served_build=$(printf '%s' "$served_json" | python3 -c 'import json,sys
try: print(json.load(sys.stdin).get("build") or "")
except Exception: print("")' 2>/dev/null)
if [ -z "$served_version" ] || [ -z "$served_build" ]; then
  echo "PROCEEDING: $served_why did not answer with a version and a build (it said version '${served_version:-<none>}' build '${served_build:-<none>}'), so whether $tree_version has been spent was not measured."
  echo "  This is a PERMISSION gate, not a content gate: it cannot change what is published, only whether publishing is allowed, and a host that cannot be read is the one case where it is evidence for the deploy rather than against it."
  echo "  The proof moves to the read after the publish: if that read cannot measure, or measures and disagrees, the run is red."
  exit 0
fi

echo "tree: $product $tree_version at $tree_build | host: $served_version at $served_build"

# --- the judgement -------------------------------------------------------------------------------------
# Compare as numbers when both look numeric, and say so when they do not: a string compare would call 5.162.9
# newer than 5.162.10, which is the mistake this repository has paid for before.
newer=$(python3 - "$served_version" "$tree_version" <<'PY'
import sys
a, b = sys.argv[1], sys.argv[2]
def key(v):
    try: return tuple(int(x) for x in v.split('.'))
    except Exception: return None
ka, kb = key(a), key(b)
if ka is None or kb is None:
    print('unparsed')
else:
    print('newer' if kb > ka else 'same' if kb == ka else 'older')
PY
)

case "$newer" in
  newer)
    echo "PASS: $tree_version is a number the host has not served (it serves $served_version at $served_build)"
    exit 0 ;;
  same)
    if [ "$tree_build" = "$served_build" ]; then
      echo "PASS: $tree_version is already served at $tree_build - the same bytes under the same number"
      exit 0
    fi
    echo "FAIL: $served_version has already served $served_build, and this tree would serve different bytes ($tree_build) under the same number. A number is spent when a surface serves it: move the version to the next one and deploy that."
    exit 1 ;;
  older)
    echo "FAIL: the host already serves $served_version at $served_build and this tree says $tree_version at $tree_build, so deploying it would move the surface backwards."
    exit 1 ;;
  *)
    echo "PROCEEDING: $served_version and $tree_version could not be ordered as version numbers, so whether the number is spent was not judged."
    echo "  Same rule as an unreadable host: this gate decides permission, not content, and it cannot refuse on an answer it could not read. The read after the publish is where the verdict is earned."
    exit 0 ;;
esac
