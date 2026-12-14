#!/usr/bin/env bash
# payload-freshness.sh - what a payload is about to pack must equal what the deployment actually serves.
#
# Why: a payload packs from a copy of a web tree that lives in a repo, and that copy has no expiry. On 10 Dec
# FORGE's forge-desk-src/app said forge-v57 in its sw.js while the site served v161 - a payload built from it
# would pack a hundred-version-old page under a fresh tag, and payload-provenance would pass it, because the
# payload is internally consistent. It just describes a page nobody is served. Nur was 83 files behind its
# own deployment for the same reason. The APK build already fetches the live page at build time; the payload
# step did not.
#
# The source of truth is the deployment. A tree in a repo is a cache of it, and a cache that cannot be
# checked is a guess.
#
#   bash tools/release/payload-freshness.sh --product forge [--site URL] [--tree DIR] [--max-files N]
#   bash tools/release/payload-freshness.sh --self-test
#
# Endings, from tools/gate/codes.json:
#   0  the tree's build id and its files are what the deployment serves right now
#   1  they are not: both ids printed, and every differing file named with both hashes - a refusal
#   3  the deployment could not be read: nothing was compared, and it says which URL and why
#
# A tree that carries a recorded deployment (a .deployment-hash file at its root) is held to it as well: a
# copy that records a deployment the site no longer serves is stale by definition, and if the record is
# there but the bytes match, the record is stale and says so.
set -uo pipefail
HERE=$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)
. "$HERE/../gate/verdict.sh" || { echo "COULD-NOT-RUN: the gate exit codes could not be read, so this gate does not know what to exit with"; exit 3; }
# How Pages serves a tree lives in one place, shared with the deploy workflow: two checks of the same
# deployment disagreed on 10 Dec because each carried its own copy of these facts.
. "$HERE/pages-routes.sh" || { echo "FAIL: the route map could not be read, so this gate would compare the wrong URLs"; exit 1; }
command -v curl >/dev/null 2>&1 || gate_could_not_run "no curl here, so the deployment cannot be read and nothing was compared"
command -v jq >/dev/null 2>&1 || gate_could_not_run "no jq here, so products.json cannot be read and nothing was compared"

id_from() {  # id_from <file> <regex> : the first capture group, or empty
  local f=$1 rx=$2
  [ -r "$f" ] || { printf ''; return 0; }
  # products.json holds an EXTENDED regex ("const C = \"([^\"]+)\""), so it is read with sed -E. Reading it
  # with plain sed would make the + literal and quietly find nothing - which is how the first version of
  # this reported "<none>" for four products that all have an id.
  sed -E -n "s/.*${rx}.*/\1/p" "$f" 2>/dev/null | head -1
}

fetch() {  # fetch <url> <out> ; 0 ok, 1 not reachable. A file:// URL answers no HTTP code, so it is judged
           # by whether it produced bytes - the same distinction, one level down.
  local url=$1 out=$2 code
  if ! curl -sSL -o "$out" -w '%{http_code}' --max-time 25 "$url" > "$out.code" 2> "$out.err"; then
    echo "$(tail -1 "$out.err" 2>/dev/null)" >&2
    return 1
  fi
  code=$(cat "$out.code" 2>/dev/null)
  case "$url" in
    file://*) [ -s "$out" ] && return 0; echo "the file is not there or is empty" >&2; return 1 ;;
  esac
  case "$code" in 200|226) return 0 ;; *) echo "HTTP $code $(tail -1 "$out.err" 2>/dev/null)" >&2; return 1 ;; esac
}

compare() {  # compare <tree> <site> <build-file> <regex> <max-files>; prints findings, returns 0/1/3
  local tree=$1 site=$2 bf=$3 rx=$4 cap=$5
  local tmp idt idl rel n=0 differ=0 missing=0 checked=0 skipped=0
  tmp=$(mktemp -d) || { echo "COULD-NOT-RUN: no temp dir"; return 3; }
  # 1. the id the tree would pack, and the id the deployment serves
  idt=$(id_from "$tree/$bf" "$rx")
  # The tree's own build id is what this comparison is about. Without it there is no pair, and the run
  # used to fall through to the version-only path and print "the tree would pack nothing" - a sentence
  # that reads as a measured state ("nothing") when the truth is that a read failed. A tree whose id
  # cannot be read is COULD-NOT-RUN naming the file and the pattern, and nothing is compared.
  if [ -z "$idt" ]; then
    rm -rf "$tmp"
    echo "COULD-NOT-RUN: the tree at $tree carries no build id this can read from $bf with the pattern products.json gives for this product ($rx), so what the tree would pack is unknown and nothing was compared"
    return 3
  fi
  if ! fetch "${site%/}/$bf" "$tmp/live.$bf"; then
    rm -rf "$tmp"
    echo "COULD-NOT-RUN: the deployment's $bf could not be read at ${site%/}/$bf, so nothing was compared"
    return 3
  fi
  idl=$(id_from "$tmp/live.$bf" "$rx")
  echo "the tree would pack $bf = ${idt:-<none>}; the deployment serves ${idl:-<none>} ($site)"
  if [ -z "$idl" ]; then
    rm -rf "$tmp"; echo "COULD-NOT-RUN: the deployment's $bf carries no build id this can read, so there was nothing to compare"; return 3
  fi
  if [ "$idt" != "$idl" ]; then
    # Freshness is directional, and only the version can carry the direction: a build id is a content hash
    # and has no order. A payload NEWER than the deployment is the pre-release window - the payload exists,
    # the site is about to say so - and refusing it deadlocks the ship or invites putting the site ahead of
    # the artifact, which is the window this whole gate exists to close. A payload OLDER than the
    # deployment is the defect: the site advertises a version whose bytes do not contain it. Same version
    # with a different build id is the third case, and it is a refusal: the bytes are not what the site
    # serves under that number.
    local vt vl
    vt=$(sed -n 's/.*"version"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$tree/version.json" 2>/dev/null | head -1)
    vl=""
    if fetch "${site%/}/version.json" "$tmp/live.version" 2>/dev/null; then
      vl=$(sed -n 's/.*"version"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$tmp/live.version" 2>/dev/null | head -1)
    fi
    if [ -z "$vt" ] || [ -z "$vl" ]; then
      unmeasured_if_pack_ahead "the tree would pack $idt and the deployment serves $idl, and the direction cannot be established (tree version ${vt:-<none>}, site version ${vl:-<none>})"; rc=$?; rm -rf "$tmp"; return $rc
      rm -rf "$tmp"; return 1
    fi
    if [ "$vt" = "$vl" ]; then
      unmeasured_if_pack_ahead "the tree would pack $vt as $idt and the deployment serves $vt as $idl - the same number over different bytes"; rc=$?; rm -rf "$tmp"; return $rc
      rm -rf "$tmp"; return 1
    fi
    # The ordering is computed first and asserted, because a comparison whose two sides are both derived
    # can be decided by an empty read: sort of nothing prints nothing, and "nothing = $vt" is true only
    # when $vt is empty too. Both versions are already known non-empty above; this makes the ordering
    # itself answerable rather than assumed.
    newest=$(printf '%s\n%s\n' "$vt" "$vl" | sort -V | tail -1)
    [ -n "$newest" ] || { echo "FAIL: the newer of tree version $vt and site version $vl could not be read, so which one is newer is unknown"; rm -rf "$tmp"; return 1; }
    if [ "$newest" = "$vt" ]; then
      echo "PRE-RELEASE: the tree packs $vt as $idt and the deployment serves $vl as $idl - a payload newer than the deployment is the window before the deploy publishes it, so it is allowed. The files were not compared: the two builds are different by definition, and the fetcher compares them after the deploy."
      rm -rf "$tmp"; return 0
    fi
    unmeasured_if_pack_ahead "the tree would pack $vt as $idt and the deployment serves $vl as $idl - the payload is OLDER than the site"; rc=$?; rm -rf "$tmp"; return $rc
    rm -rf "$tmp"; return 1
  fi
  # 2. the same id, so compare the bytes file by file - an id can agree while files differ
  while IFS= read -r rel; do
    n=$((n + 1)); [ "$n" -gt "$cap" ] && break
    case "$rel" in *..*|/*) continue ;; esac
    # A file Pages never serves as a file is a decision, not a gap: named and counted, never failed.
    if pages_is_control_file "$rel"; then
      skipped=$((skipped + 1)); echo "  $rel: build control file, never served as a file"; continue
    fi
    # version.json is written by the deploy from the desk package at deploy time, exactly like the build
    # id in sw.js - it is a label the deployment stamps, not content the tree packs. Comparing it byte for
    # byte fails every payload cut while a label is deliberately behind its bytes (the 10 Dec ordering:
    # deploy under the version that has an installable build, pack at the next one), and it says nothing
    # about whether the page a person is served is the page this payload would pack. Both values are
    # printed instead, so the difference is a stated fact rather than a silent skip.
    if [ "$rel" = "version.json" ]; then
      skipped=$((skipped + 1))
      local tv=""
      tv=$(sed -n 's/.*"version"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$tree/$rel" 2>/dev/null | head -1)
      if fetch "$(pages_url "$site" "$rel")" "$tmp/live" 2>/dev/null; then
        local lv; lv=$(sed -n 's/.*"version"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$tmp/live" 2>/dev/null | head -1)
        echo "  $rel: a deploy-written label, not compared as content (site says ${lv:-<none>}, tree says ${tv:-<none>})"
      else
        echo "  $rel: a deploy-written label, not compared as content (tree says ${tv:-<none>}, the site's copy could not be read)"
      fi
      continue
    fi
    checked=$((checked + 1))
    if ! fetch "$(pages_url "$site" "$rel")" "$tmp/live" 2>/dev/null; then
      missing=$((missing + 1)); echo "  $rel: the deployment does not serve it"; continue
    fi
    if ! cmp -s "$tree/$rel" "$tmp/live"; then
      differ=$((differ + 1))
      echo "  $rel: tree $(sha256sum "$tree/$rel" | cut -c1-16)..., served $(sha256sum "$tmp/live" | cut -c1-16)..."
    fi
  done < <(cd "$tree" && find . -type f | sed 's|^\./||' | sort)
  echo "compared $checked file(s): $differ differ, $missing not served, $skipped build control file(s) skipped"
  # 3. a recorded deployment, if the tree keeps one
  if [ -r "$tree/.deployment-hash" ]; then
    local rec; rec=$(head -1 "$tree/.deployment-hash")
    if [ "$rec" != "$idl" ]; then
      echo "FAIL: the copy records deployment $rec and the deployment serves $idl - a copy that cannot name the deployment it is current with is stale by definition"
      rm -rf "$tmp"; return 1
    fi
    echo "the copy records deployment $rec, which is what is served"
  fi
  rm -rf "$tmp"
  if [ "$differ" -gt 0 ] || [ "$missing" -gt 0 ]; then
    echo "FAIL: $differ file(s) differ and $missing are not served, under the same build id $idl"
    return 1
  fi
  # The tree is named in the PASS. "The tree packs X and every file is what the deployment serves" is a
  # sentence about a tree nobody wrote down: on a run with two trees in play - a product's and a preview's -
  # a reader cannot tell which one passed, and neither can a later log review.
  echo "PASS: the tree at $tree packs $idl and every one of its $checked file(s) is what the deployment serves ($site)"
  return 0
}

# Under payload-first ordering the site cannot serve the tree being packed yet - the deploy comes after. In
# that mode a difference between the tree and the live site is a fact to record, not a reason to refuse:
# NOT MEASURED (rc 3) with the reason, and the deploy asserts the equality afterwards. Any other product
# keeps the refusing behaviour, because for it the site still comes first.
#
# Defined here, above self_test(), and not where it used to live below it. A bash function does not exist
# until the line defining it has run, and --self-test is answered at the top of this file: the three cases
# that reach this helper were calling a command that had not been defined yet, so they died at rc=127 and
# the suite counted three failures it could never have passed. Nothing ran this self-test, so nothing
# noticed. The default is spelled out in the function rather than assigned later, because set -u would
# turn an unset PACK_AHEAD into a crash in exactly the three cases this fixes.
unmeasured_if_pack_ahead() {
  if [ "${PACK_AHEAD:-0}" = "1" ]; then
    echo "NOT MEASURED: $1"
    echo "  (this product packs ahead of the site: the payload is what the site will be deployed from, so the comparison is recorded, not asserted)"
    return 3
  fi
  echo "FAIL: $1"
  return 1
}

self_test() {
  local d fails=0 rc
  d=$(mktemp -d) || { echo "self-test: no temp dir"; return 3; }
  mkdir -p "$d/live" "$d/tree-ok" "$d/tree-stale"
  printf 'const C="forge-v161";\n' > "$d/live/sw.js"; printf '<html>live</html>\n' > "$d/live/index.html"
  cp "$d/live/sw.js" "$d/tree-ok/sw.js"; cp "$d/live/index.html" "$d/tree-ok/index.html"
  # one byte changed under an identical build id: the case a build id cannot catch
  cp "$d/live/sw.js" "$d/tree-stale/sw.js"; printf '<html>liveX</html>\n' > "$d/tree-stale/index.html"
  # a tree whose id is a hundred versions behind: the FORGE case
  mkdir -p "$d/tree-old"; printf 'const C="forge-v57";\n' > "$d/tree-old/sw.js"
  out=$(compare "$d/tree-ok" "file://$d/live" sw.js 'const C="([^"]*)"' 50); rc=$?
  [ $rc -eq 0 ] || { echo "self-test FAILED: a tree identical to the deployment was refused (rc=$rc)"; fails=$((fails+1)); }
  # The passing case names the tree it compared and how many files it read. A PASS about "the tree" is a
  # sentence with no subject: this self-test has four trees in the same run, and a reader of the log cannot
  # tell which one the sentence is about.
  printf '%s' "$out" | grep -qF "$d/tree-ok" || { echo "self-test FAILED: the passing line does not name the tree it compared: $(printf '%s' "$out" | tail -1)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q '2 file(s)' || { echo "self-test FAILED: the passing line does not say how many files it read: $(printf '%s' "$out" | tail -1)"; fails=$((fails+1)); }
  out=$(compare "$d/tree-old" "file://$d/live" sw.js 'const C="([^"]*)"' 50); rc=$?
  [ $rc -eq 1 ] || { echo "self-test FAILED: a tree a hundred versions behind was not refused (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'forge-v57' || { echo "self-test FAILED: the refusal does not print the tree's id"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'forge-v161' || { echo "self-test FAILED: the refusal does not print the served id"; fails=$((fails+1)); }
  # the planted one-byte change under an identical id: the case a build id cannot catch
  out=$(compare "$d/tree-stale" "file://$d/live" sw.js 'const C="([^"]*)"' 50); rc=$?
  [ $rc -eq 1 ] || { echo "self-test FAILED: a one-byte difference under the same id was not refused (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'index.html: tree ' || { echo "self-test FAILED: the differing file is not named with both hashes"; fails=$((fails+1)); }
  # the direction: a payload newer than the deployment is the pre-release window and must be allowed, and a
  # payload older than it must be refused naming both versions. Without these two the rule is one-sided and
  # the ship deadlocks - which is exactly what happened before it was written.
  printf '{"version":"1.0.9"}\n' > "$d/live/version.json"
  mkdir -p "$d/tree-new" "$d/tree-older"
  printf 'const C="forge-v162";\n' > "$d/tree-new/sw.js"; printf '{"version":"1.0.10"}\n' > "$d/tree-new/version.json"
  printf 'const C="forge-v160";\n' > "$d/tree-older/sw.js"; printf '{"version":"1.0.8"}\n' > "$d/tree-older/version.json"
  out=$(compare "$d/tree-new" "file://$d/live" sw.js 'const C="([^"]*)"' 50); rc=$?
  [ $rc -eq 0 ] || { echo "self-test FAILED: a payload newer than the deployment was refused (rc=$rc), which deadlocks the ship"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'PRE-RELEASE' || { echo "self-test FAILED: the pre-release window is not named in the output"; fails=$((fails+1)); }
  out=$(compare "$d/tree-older" "file://$d/live" sw.js 'const C="([^"]*)"' 50); rc=$?
  [ $rc -eq 1 ] || { echo "self-test FAILED: a payload older than the deployment was not refused (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'OLDER than the site' || { echo "self-test FAILED: the older-than-site refusal does not say which direction it found"; fails=$((fails+1)); }
  # A tree that carries Pages' build control files must not be refused for carrying them: the live
  # fixture has no _headers at all, so without the skip this tree fails - the skip is what makes it pass,
  # and the output has to say which file it skipped rather than passing it silently.
  # A tree this cannot read an id from is a could-not-run that names the file, never a comparison decided
  # by the word "nothing". Planted: the tree exists and carries the build file, with an id the pattern
  # does not match.
  mkdir -p "$d/tree-noid"; printf 'const C="";\n' > "$d/tree-noid/sw.js"
  out=$(compare "$d/tree-noid" "file://$d/live" sw.js 'const C="([^"]*)"' 50); rc=$?
  [ $rc -eq 3 ] || { echo "self-test FAILED: a tree with no readable build id was not COULD-NOT-RUN (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'COULD-NOT-RUN: the tree at .*carries no build id this can read from sw.js' || { echo "self-test FAILED: the refusal does not name the tree file and the pattern (got: $out)"; fails=$((fails+1)); }
  mkdir -p "$d/tree-ctl"; cp "$d/live/sw.js" "$d/tree-ctl/sw.js"; cp "$d/live/index.html" "$d/tree-ctl/index.html"
  printf '/*\n  X-Frame-Options: DENY\n' > "$d/tree-ctl/_headers"
  out=$(compare "$d/tree-ctl" "file://$d/live" sw.js 'const C="([^"]*)"' 50); rc=$?
  [ $rc -eq 0 ] || { echo "self-test FAILED: a tree carrying _headers was refused (rc=$rc) - the control-file skip is not working"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q '_headers: build control file' || { echo "self-test FAILED: the skipped control file is not named in the output"; fails=$((fails+1)); }
  # version.json is a label the deploy stamps, not content: a tree whose label is deliberately one version
  # behind its bytes (the 10 Dec ordering) must PASS, and both versions must be printed so the difference
  # is a stated fact. The control for it: the same tree with the label removed is not silently ignored -
  # the line says the tree's copy is <none> rather than pretending it matched.
  mkdir -p "$d/tree-label"; cp "$d/live/sw.js" "$d/tree-label/sw.js"; cp "$d/live/index.html" "$d/tree-label/index.html"
  printf '{"version":"1.10.10"}\n' > "$d/tree-label/version.json"; printf '{"version":"1.10.7"}\n' > "$d/live/version.json"
  out=$(compare "$d/tree-label" "file://$d/live" sw.js 'const C="([^"]*)"' 50); rc=$?
  [ $rc -eq 0 ] || { echo "self-test FAILED: a deploy-stamped version.json one version behind its bytes was refused (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'site says 1.10.7, tree says 1.10.10' || { echo "self-test FAILED: the version.json line does not print both versions (got: $(printf '%s' "$out" | grep version.json))"; fails=$((fails+1)); }
  rm -f "$d/live/version.json"
  out=$(compare "$d/tree-label" "file://$d/live" sw.js 'const C="([^"]*)"' 50); rc=$?
  printf '%s' "$out" | grep -q 'the site.s copy could not be read' || { echo "self-test FAILED: a version.json with no live copy is not named as unread (got: $(printf '%s' "$out" | grep version.json))"; fails=$((fails+1)); }
  out=$(compare "$d/tree-ok" "file://$d/nowhere" sw.js 'const C="([^"]*)"' 50); rc=$?
  [ $rc -eq 3 ] || { echo "self-test FAILED: an unreachable deployment was not COULD-NOT-RUN (rc=$rc)"; fails=$((fails+1)); }
  printf 'forge-v99\n' > "$d/tree-ok/.deployment-hash"
  out=$(compare "$d/tree-ok" "file://$d/live" sw.js 'const C="([^"]*)"' 50); rc=$?
  [ $rc -eq 1 ] || { echo "self-test FAILED: a copy recording a deployment that is no longer served was not refused (rc=$rc)"; fails=$((fails+1)); }
  rm -rf "$d"
  if [ $fails -gt 0 ]; then echo "self-test FAILED: $fails case(s)"; return 1; fi
  echo "self-test passed: an identical tree passes; a payload newer than the site is allowed as the pre-release window and says so; a payload older than the site is refused naming both versions; a tree a hundred versions behind is refused naming both ids; a one-byte difference under the same id is refused naming the file and both hashes; an unreachable deployment is COULD-NOT-RUN; a recorded deployment the site no longer serves is refused; a tree carrying Pages control files passes and names them"
  return 0
}

[ "${1:-}" = "--self-test" ] && { self_test; exit $?; }

PRODUCT=; SITE=; TREE=; CAP=300
while [ $# -gt 0 ]; do
  case $1 in
    --product) PRODUCT=$2; shift 2 ;;
    --site) SITE=$2; shift 2 ;;
    --tree) TREE=$2; shift 2 ;;
    --max-files) CAP=$2; shift 2 ;;
    --pack-ahead) PACK_AHEAD=1; shift ;;
    *) echo "unknown argument: $1"; exit 2 ;;
  esac
done
PACK_AHEAD=${PACK_AHEAD:-0}
[ -n "$PRODUCT" ] || { echo "usage: payload-freshness.sh --product <name> [--site URL] [--tree DIR] [--max-files N]"; exit 2; }
[ -n "$SITE" ] || SITE=$(jq -r --arg p "$PRODUCT" '.[$p].site // empty' "$HERE/products.json")
[ -n "$TREE" ] || TREE=$(jq -r --arg p "$PRODUCT" '.[$p].web.dir // empty' "$HERE/products.json")
BF=$(jq -r --arg p "$PRODUCT" '.[$p].web.build.file // empty' "$HERE/products.json")
RX=$(jq -r --arg p "$PRODUCT" '.[$p].web.build.regex // empty' "$HERE/products.json")
# An absent input is a could-not-run, never an argument error and never a pass: 2 belongs to the caller
# (a wrong flag), and a product whose site or tree this cannot name has not been measured at all.
[ -n "$SITE" ] || gate_could_not_run "products.json names no site for $PRODUCT, so there is no deployment to compare against"
[ -n "$TREE" ] || gate_could_not_run "products.json names no web tree for $PRODUCT, so this payload packs no web tree and there is nothing to compare"
[ -n "$BF" ] && [ -n "$RX" ] || { echo "COULD-NOT-RUN: products.json names no build file or regex for $PRODUCT, so the packed id cannot be read"; exit 3; }
[ -d "$TREE" ] || { echo "COULD-NOT-RUN: the web tree $TREE is not here, so nothing was compared"; exit 3; }
compare "$TREE" "$SITE" "$BF" "$RX" "$CAP"; rc=$?
case $rc in 0) exit "$GATE_PASS" ;; 3) exit "$GATE_COULD_NOT_RUN" ;; *) exit "$GATE_FAIL" ;; esac
