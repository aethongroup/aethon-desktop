#!/usr/bin/env bash
# payload-provenance.sh - the version a product offers, and the payload bytes behind it, recorded once and
# checked against the release before it. One mechanism every product calls.
#
# Why this exists, measured rather than inferred. Every APK carries its own copy of the web payload, and
# Updater.java compares exactly one string - the feed's version against BuildConfig.VERSION_NAME. So two
# APKs stamped 1.0.114 are indistinguishable to the updater, and the newer payload inside the second never
# reaches an installed phone. The version number is the only thing between a user and a stale app, and it
# can move without the payload moving, or the payload move without it. Live cases on 10 Dec: PRISM's APK
# carried page vc3ca483 while the deployed web was v0f12550 at one version number; FORGE carried 1.0.27,
# 1.0.18 and 1.0.12 at once; LUCID's feed served 1.10.5 (packaged page vfb7d905) against live vce68182.
#
# It records what the payload was, not what the build intended:
#   payload_digest = sha256 over the payload's own asset lines (name + sha256, sorted), so it moves when a
#   byte of the payload moves and does not move when only the version label does.
#
#   payload-provenance.sh record --manifest <payload-manifest.json> --out payload.json
#   payload-provenance.sh fetch  --tag <payload-tag> [--manifest-name N] [--repo o/n] --out payload.json
#   payload-provenance.sh guard  --current payload.json [--previous payload.json]
#   payload-provenance.sh previous --tag <payload-tag> [--repo o/n]   # the payload release before this one
#   payload-provenance.sh stamp  --payload payload.json      # the one sentence both surfaces print
#   payload-provenance.sh --self-test
#
# guard's endings, from tools/gate/codes.json:
#   0 the payload and the version did not both stand still - a moved version is allowed, and it prints what
#     moved so nobody has to guess whether the bytes changed
#   1 the payload moved and the version did not: the named refusal this exists for, because that payload
#     would never reach an installed phone
#   3 nothing was compared: no previous release to compare against is a pass with that said out loud, but
#     a previous payload.json that cannot be read is not
set -uo pipefail
HERE=$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)
. "$HERE/../gate/verdict.sh" || { echo "COULD-NOT-RUN: the gate exit codes could not be read, so this gate does not know what to exit with"; exit 3; }

# Asserted before anything reads a value out of them, self-test included: a count read from a tool that was
# never looked for is a count whose failure is a silent zero.
command -v jq >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no jq here, so no payload record can be read or written"; exit 3; }
command -v sha256sum >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no sha256sum here, so the payload's digest cannot be taken"; exit 3; }

die_usage() { echo "usage: payload-provenance.sh record|fetch|guard|stamp ... (see the header of $0)"; exit 2; }

record_core() {  # record_core <manifest> <out>; 0 recorded, 3 nothing recorded. Prints its own reason.
  local mf=$1 out=$2 tag ver build site keys digest rb
  [ -r "$mf" ] || { echo "COULD-NOT-RUN: no readable payload manifest at $mf, so nothing about the payload was recorded"; return 3; }
  bash "$(dirname "$0")/jqbody.sh" --file "$mf" . >/dev/null 2>&1 || { echo "COULD-NOT-RUN: $mf is not JSON, so the payload's version and digests could not be read"; return 3; }
  tag=$(jq -r '.payload_tag // empty' "$mf")
  rb=$(jq -r '.rollback // empty' "$mf")
  ver=$(jq -r '.version // empty' "$mf")
  build=$(jq -r '.web_build // empty' "$mf")
  site=$(jq -r '.site_build_at_pack // empty' "$mf")
  [ -n "$ver" ] || { echo "COULD-NOT-RUN: $mf names no version, so there is no product version to record - a payload with no version cannot be compared with the one before it"; return 3; }
  keys=$(jq -r '(.assets // {}) | keys[]' "$mf" 2>/dev/null | sort)
  [ -n "$keys" ] || { echo "COULD-NOT-RUN: $mf names no assets, so there are no payload bytes to digest"; return 3; }
  # The digest is over the payload's own bytes as the manifest names them, sorted, so it is stable across
  # a re-pack that produces the same files and moves the moment one of them differs.
  digest=$(jq -r '(.assets // {}) | to_entries | sort_by(.key) | .[] | "\(.value.name) \(.value.sha256)"' "$mf" \
             | sha256sum | cut -d' ' -f1)
  jq -n --arg tag "$tag" --arg ver "$ver" --arg build "$build" --arg site "$site" \
        --arg digest "$digest" --arg from "$(basename "$mf")" --arg rb "$rb" \
        --slurpfile m "$mf" \
        '{payload_tag: $tag, version: $ver, web_build: $build, site_build_at_pack: $site,
          payload_digest: $digest, recorded_from: $from, rollback: (if $rb == "" then null else $rb end),
          assets: ($m[0].assets // {})}' > "$out" \
    || { echo "COULD-NOT-RUN: could not write $out, so the payload was not recorded"; return 3; }
  echo "recorded: $tag version $ver, web build ${build:-?}, payload sha256 $digest ($(printf '%s\n' "$keys" | tr '\n' ' '))"
  return 0
}
record() { record_core "$1" "$2"; local rc=$?; [ $rc -eq 0 ] && exit "$GATE_PASS"; exit "$GATE_COULD_NOT_RUN"; }

fetch_one() {  # fetch <tag> <manifest-name> <repo> <out>
  local tag=$1 name=$2 repo=$3 out=$4 dir
  command -v gh >/dev/null 2>&1 || gate_could_not_run "no gh here, so the release's payload manifest could not be read"
  command -v jq >/dev/null 2>&1 || gate_could_not_run "no jq here, so the payload manifest could not be read"
  [ -n "$repo" ] || { echo "FAIL: no --repo given and GITHUB_REPOSITORY is unset"; exit 2; }
  dir=$(mktemp -d) || gate_could_not_run "no temp dir, so the payload manifest could not be downloaded"
  gh release download "$tag" --repo "$repo" --pattern "$name" --dir "$dir" --clobber >"$dir/gh.log" 2>&1 \
    || { rm -rf "$dir"; gate_could_not_run "release $tag could not be read for $name: $(tail -1 "$dir/gh.log" 2>/dev/null)"; }
  [ -s "$dir/$name" ] || { rm -rf "$dir"; gate_fail "release $tag does not carry $name, so that release has no payload record to compare against"; }
  record "$dir/$name" "$out"
  rm -rf "$dir"
}

judge_guard() {  # judge_guard <current> <previous-or-empty>; 0 allowed, 1 refused, 3 nothing compared
  local cur=$1 prev=$2 cv pv cd pd
  [ -r "$cur" ] || { echo "COULD-NOT-RUN: no readable payload record at $cur, so nothing was compared"; return 3; }
  cv=$(jq -r '.version // empty' "$cur" 2>/dev/null); cd=$(jq -r '.payload_digest // empty' "$cur" 2>/dev/null)
  [ -n "$cd" ] || { echo "COULD-NOT-RUN: $cur carries no payload_digest, so there is nothing to compare"; return 3; }
  if [ -z "$prev" ]; then
    echo "PASS: no previous payload release to compare against, so $cv is the first - nothing was compared, and this says so rather than implying the payload is unchanged"
    return 0
  fi
  [ -r "$prev" ] || { echo "COULD-NOT-RUN: the previous payload record at $prev could not be read, so whether the payload moved was not measured"; return 3; }
  pv=$(jq -r '.version // empty' "$prev" 2>/dev/null); pd=$(jq -r '.payload_digest // empty' "$prev" 2>/dev/null)
  [ -n "$pd" ] || { echo "COULD-NOT-RUN: the previous payload record at $prev carries no payload_digest, so whether the payload moved was not measured"; return 3; }
  echo "previous: version $pv, payload sha256 $pd ($(jq -r '.payload_tag // "?"' "$prev"))"
  echo "this one: version $cv, payload sha256 $cd ($(jq -r '.payload_tag // "?"' "$cur"))"
  local wprev wcur
  wprev=$(jq -r '.web_build // "?"' "$prev"); wcur=$(jq -r '.web_build // "?"' "$cur")
  if [ "$cd" = "$pd" ] && [ "$cv" = "$pv" ]; then
    echo "PASS: neither the payload nor the version moved - this is a re-run of the same bytes at $cv, which is allowed and is printed so it is not mistaken for a new build"
    return 0
  fi
  if [ "$cd" != "$pd" ] && [ "$cv" = "$pv" ]; then
    echo "FAIL: the payload moved and the version did not: version $cv carries payload $cd, and the release before it at version $pv carried $pd (web build $wprev -> $wcur). An installed phone compares versions, so this payload would never reach it. Bump the version, or publish the payload under the version it belongs to."
    return 1
  fi
  if [ "$cv" != "$pv" ]; then
    # A version that moves backwards fails the same way a stuck one does: the phone compares versions,
    # sees nothing newer, and never installs it. So it is refused by default, and the only way through is
    # a rollback declared with the release - in the payload manifest, which is the release's own asset and
    # the thing a person reading the feed can see. Not a flag on this command line.
    lower=$(printf '%s\n%s\n' "$pv" "$cv" | sort -V | head -1)
    [ -n "$lower" ] || { echo "COULD-NOT-RUN: could not order $pv against $cv, so which one is newer was not measured"; return 3; }
    if [ "$lower" = "$cv" ]; then
      rb=$(jq -r '.rollback // empty' "$cur" 2>/dev/null)
      if [ -n "$rb" ]; then
        echo "PASS: the version moves backwards $pv -> $cv and the release declares a rollback ($rb). Allowed because it is declared with the release, and the stamp carries ROLLBACK so the feed reads as a rollback rather than as drift."
        return 0
      fi
      echo "FAIL: the version moves backwards $pv -> $cv (payload $pd -> $cd). An installed phone compares versions, so it will not install this either - the same failure as a stuck version wearing a different hat. If going back is intended, declare it in the payload manifest as \"rollback\": \"<reason>\" so the release says so out loud."
      return 1
    fi
    if [ "$cd" = "$pd" ]; then
      echo "PASS: the version moved $pv -> $cv and the payload did not ($pd). The release carries the same bytes under a new number - allowed, and named here so nobody reads a new version as new bytes."
    else
      echo "PASS: the version moved $pv -> $cv and the payload moved with it ($pd -> $cd, web build $wprev -> $wcur)"
    fi
    return 0
  fi
  echo "FAIL: the payload and the version disagree in a way this does not allow: version $pv -> $cv, payload $pd -> $cd"
  return 1
}
guard() { judge_guard "$1" "$2"; local rc=$?; case $rc in 0) exit "$GATE_PASS";; 3) exit "$GATE_COULD_NOT_RUN";; *) exit "$GATE_FAIL";; esac; }

payload_prefix() {  # payload_prefix <tag> - the release prefix the tag's payload line shares
  local tag=$1
  case "$tag" in
    *-payload-*) printf '%s' "${tag%%-payload-*}-payload-" ;;
    *) printf '' ;;
  esac
}

previous_tag() {  # previous_tag <before-tag> <repo>: the newest payload release older than this one
  local before=$1 repo=$2 prefix list
  command -v gh >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no gh here, so the release before this one could not be looked up"; return 3; }
  command -v jq >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no jq here, so the release list could not be read"; return 3; }
  # The prefix comes from the tag's own product marker, not from stripping a digit counter. A tag's suffix
  # is not always digits: cortex-payload-v36eb794 and forge-payload-vab8b440-aa674720 both name a commit,
  # and `sed 's/-v[0-9]*$//'` leaves those tags untouched - so the prefix became the whole tag, no release
  # starts with it, the "no previous payload release" branch was taken and the guard PASSED having compared
  # nothing. CORTEX 48727587922 and FORGE 48727621056 both passed it that way on 2026-12-11, in exactly the
  # two lanes whose payload could then move under a version an installed phone already had.
  prefix=$(payload_prefix "$before")
  case "$prefix" in
    '') echo "COULD-NOT-RUN: $before carries no -payload- marker, so the payload line it belongs to cannot be named and no previous release can be looked up"; return 3 ;;
  esac
  gh api --paginate "repos/$repo/releases?per_page=100" > /tmp/.pp-rel.json 2>/dev/null \
    || { echo "COULD-NOT-RUN: the release list could not be read, so the previous payload is unknown"; return 3; }
  bash "$(dirname "$0")/jqbody.sh" --file /tmp/.pp-rel.json . >/dev/null 2>&1 || { echo "COULD-NOT-RUN: the release list did not come back as JSON"; return 3; }
  list=$(jq -r --arg p "$prefix" --arg b "$before" '[.[]|select(.tag_name|startswith($p))|select(.tag_name != $b)]|sort_by(.created_at)|reverse|.[0].tag_name // empty' /tmp/.pp-rel.json)
  rm -f /tmp/.pp-rel.json
  printf '%s\n' "$list"
  return 0
}

stamp() {  # stamp <payload.json> - one sentence, the same words on the release body and the feed notes
  local p=$1
  [ -r "$p" ] || { echo "COULD-NOT-RUN: no readable payload record at $p, so there is no stamp to print"; exit "$GATE_COULD_NOT_RUN"; }
  jq -r '("payload \(.payload_tag // "?") · version \(.version // "?") · web build \(.web_build // "?") · payload sha256 \(.payload_digest // "?")")
         + (if (.rollback // "") == "" then "" else " · ROLLBACK: \(.rollback)" end)' "$p"
}

self_test() {
  local d fails=0 rc
  d=$(mktemp -d) || { echo "self-test: no temp dir"; return 3; }
  mk() { jq -n --arg t "$1" --arg v "$2" --arg b "$3" --arg s "$4" --arg a "$5" \
          '{payload_tag:$t, version:$v, web_build:$b, site_build_at_pack:"x", payload_digest:$s, assets:{web:{name:"w.tar.gz",sha256:$a}}}' > "$d/$1.json"; }
  mk prev 1.0.114 v0f12550 d114 aaa
  mk same 1.0.114 v0f12550 d114 aaa          # nothing moved
  mk versonly 1.0.116 v0f12550 d114 aaa      # version moved, payload did not
  mk both 1.0.116 vf5d4a97 d116 bbb          # both moved
  mk payloadonly 1.0.114 vf5d4a97 d116 bbb   # payload moved, version did not: the refusal
  mk backwards 1.0.112 vf5d4a97 d116 bbb     # a downgrade with the payload: refused unless declared
  jq '. + {rollback:"the 1.0.116 build does not start on the 1.0.113 launcher"}' "$d/backwards.json" > "$d/backwards-declared.json"
  # The prefix, on the shapes actually in use. The third and fourth are the ones that made the guard pass
  # having compared nothing: a commit hash and a commit hash plus a second suffix are not digits.
  local pair got want
  for pair in "prism-payload-v156:prism-payload-" "lucide-payload-v889:lucide-payload-" \
              "cortex-payload-v36eb794:cortex-payload-" "forge-payload-vab8b440-aa674720:forge-payload-"; do
    got=$(payload_prefix "${pair%%:*}"); want=${pair#*:}
    [ "$got" = "$want" ] || { echo "self-test FAILED: payload_prefix ${pair%%:*} gave '$got' and the payload line is '$want'"; fails=$((fails+1)); }
  done
  # A tag with no marker cannot name its line, and saying so is the only honest answer: the old code
  # returned the whole tag as the prefix, which then matched nothing and read as "nothing to compare".
  got=$(payload_prefix "something-else-v7"); [ -z "$got" ] || { echo "self-test FAILED: a tag with no -payload- marker produced the prefix '$got'"; fails=$((fails+1)); }
  judge_guard "$d/same.json" "$d/prev.json" >/dev/null; rc=$?
  [ $rc -eq 0 ] || { echo "self-test FAILED: a re-run of the same bytes was refused (rc=$rc)"; fails=$((fails+1)); }
  judge_guard "$d/versonly.json" "$d/prev.json" >/dev/null; rc=$?
  [ $rc -eq 0 ] || { echo "self-test FAILED: a moved version with an identical payload was refused (rc=$rc)"; fails=$((fails+1)); }
  out=$(judge_guard "$d/both.json" "$d/prev.json"); rc=$?
  [ $rc -eq 0 ] || { echo "self-test FAILED: a moved version with a moved payload was refused (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'payload moved with it' || { echo "self-test FAILED: the both-moved pass does not say the payload moved"; fails=$((fails+1)); }
  out=$(judge_guard "$d/payloadonly.json" "$d/prev.json"); rc=$?
  [ $rc -eq 1 ] || { echo "self-test FAILED: a payload that moved under an unchanged version was allowed (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'the payload moved and the version did not' || { echo "self-test FAILED: the refusal does not name the reason"; fails=$((fails+1)); }
  out=$(judge_guard "$d/backwards.json" "$d/prev.json"); rc=$?
  [ $rc -eq 1 ] || { echo "self-test FAILED: a version that moved backwards was allowed without a declared rollback (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'moves backwards' || { echo "self-test FAILED: the downgrade refusal does not name the direction"; fails=$((fails+1)); }
  out=$(judge_guard "$d/backwards-declared.json" "$d/prev.json"); rc=$?
  [ $rc -eq 0 ] || { echo "self-test FAILED: a declared rollback was refused (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'declares a rollback' || { echo "self-test FAILED: the declared rollback pass does not say it is declared"; fails=$((fails+1)); }
  stamp "$d/backwards-declared.json" | grep -q 'ROLLBACK:' || { echo "self-test FAILED: the stamp of a declared rollback does not carry ROLLBACK"; fails=$((fails+1)); }
  out=$(judge_guard "$d/both.json" ""); rc=$?
  [ $rc -eq 0 ] || { echo "self-test FAILED: a first release with no previous payload was refused (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'no previous payload release' || { echo "self-test FAILED: the first-release pass does not say nothing was compared"; fails=$((fails+1)); }
  out=$(judge_guard "$d/both.json" "$d/nope.json"); rc=$?
  [ $rc -eq 3 ] || { echo "self-test FAILED: an unreadable previous record was not COULD-NOT-RUN (rc=$rc)"; fails=$((fails+1)); }
  # record: a manifest with no version cannot be recorded, and the digest must move with the bytes
  jq -n '{payload_tag:"t", web_build:"b", assets:{web:{name:"w",sha256:"aaa"}}}' > "$d/nover.json"
  record_core "$d/nover.json" "$d/x.json" >/dev/null 2>&1; rc=$?
  [ $rc -eq 3 ] || { echo "self-test FAILED: a manifest with no version was recorded instead of COULD-NOT-RUN (rc=$rc)"; fails=$((fails+1)); }
  jq -n '{payload_tag:"t", version:"1", web_build:"b", assets:{web:{name:"w",sha256:"aaa"}}}' > "$d/m1.json"
  jq -n '{payload_tag:"t", version:"1", web_build:"b", assets:{web:{name:"w",sha256:"bbb"}}}' > "$d/m2.json"
  out=$(record_core "$d/m1.json" "$d/r1.json"); rc=$?
  [ $rc -eq 0 ] || { echo "self-test FAILED: recording a valid manifest did not pass (rc=$rc)"; fails=$((fails+1)); }
  # The record it claims to write. A record_core that returned 0 and wrote nothing, or wrote a record with
  # the fields blank, would satisfy every case below it that only reads the digest back out of the same
  # file: the digest of an empty record and the digest of another empty record are equal, and equal is what
  # those cases check for.
  [ -s "$d/r1.json" ] || { echo "self-test FAILED: record_core passed and wrote no record at $d/r1.json"; fails=$((fails+1)); }
  jq -e '.version == "1" and .payload_tag == "t" and .web_build == "b" and (.assets.web.sha256 == "aaa")' "$d/r1.json" >/dev/null 2>&1 \
    || { echo "self-test FAILED: the record does not carry the manifest's own facts: $(jq -c . "$d/r1.json" 2>/dev/null | cut -c1-160)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'recorded: t version 1' || { echo "self-test FAILED: the record line does not say what was recorded: $(printf '%s' "$out" | tail -1)"; fails=$((fails+1)); }
  record_core "$d/m2.json" "$d/r2.json" >/dev/null
  d1=$(jq -r .payload_digest "$d/r1.json"); d2=$(jq -r .payload_digest "$d/r2.json")
  [ "$d1" != "$d2" ] || { echo "self-test FAILED: the payload digest did not move when a payload byte moved"; fails=$((fails+1)); }
  out=$(stamp "$d/r1.json")
  printf '%s' "$out" | grep -q 'payload sha256' || { echo "self-test FAILED: the stamp does not carry the payload digest"; fails=$((fails+1)); }
  rm -rf "$d"
  if [ $fails -gt 0 ]; then echo "self-test FAILED: $fails case(s)"; return 1; fi
  echo "self-test passed: a re-run passes; a moved version with the same payload passes and says the bytes did not move; a moved version with a moved payload passes and says they did; a payload that moved under an unchanged version is refused naming the reason; a version that moved backwards is refused naming the direction unless the release declares a rollback, and then the stamp carries ROLLBACK; a first release passes saying nothing was compared; an unreadable previous record is COULD-NOT-RUN; the digest moves when a payload byte moves"
  return 0
}

[ "${1:-}" = "--self-test" ] && { self_test; exit $?; }
cmd=${1:-}; shift || die_usage
MANIFEST=; OUT=; TAG=; NAME=; REPO=${GITHUB_REPOSITORY:-}; CUR=; PREV=; PAYLOAD=
while [ $# -gt 0 ]; do
  case $1 in
    --manifest) MANIFEST=$2; shift 2 ;;
    --out) OUT=$2; shift 2 ;;
    --tag) TAG=$2; shift 2 ;;
    --manifest-name) NAME=$2; shift 2 ;;
    --repo) REPO=$2; shift 2 ;;
    --current) CUR=$2; shift 2 ;;
    --previous) PREV=$2; shift 2 ;;
    --payload) PAYLOAD=$2; shift 2 ;;
    *) echo "unknown argument: $1"; exit 2 ;;
  esac
done
case $cmd in
  record) [ -n "$MANIFEST" ] && [ -n "$OUT" ] || die_usage; record "$MANIFEST" "$OUT" ;;
  fetch)  [ -n "$TAG" ] && [ -n "$OUT" ] || die_usage
          if [ -z "$NAME" ]; then
            prod=${TAG%%-payload-*}
            NAME=$(jq -r --arg p "$prod" '.[$p].manifest // empty' "$HERE/products.json" 2>/dev/null)
            [ -n "$NAME" ] || { echo "FAIL: no manifest name for $prod in products.json and none was given"; exit 2; }
          fi
          fetch_one "$TAG" "$NAME" "$REPO" "$OUT" ;;
  guard)  [ -n "$CUR" ] || die_usage; guard "$CUR" "$PREV" ;;
  previous) [ -n "$TAG" ] || die_usage; previous_tag "$TAG" "$REPO" ;;
  stamp)  [ -n "$PAYLOAD" ] || die_usage; stamp "$PAYLOAD" ;;
  *) die_usage ;;
esac
