#!/usr/bin/env bash
# Which published build does this one have to install over? Answer it, or refuse to let anything publish.
#
# WHY THIS IS A FILE AND NOT A STEP IN A WORKFLOW. The answer decides whether a release goes out, and it has
# three ways to be wrong that all look the same in a YAML block: a draft read as published, a versionCode that
# did not rise (adb install -r accepts an equal one, so the install-over proof would pass and ship an update no
# phone would offer), and a previous build signed with another key (Android refuses the install and the phone
# says "the app is not installed", which reads as a defect in the new build). Each of those is a case below.
#
# usage: previous-published.sh --family datum-tv-android-v --package com.datum.tv --new-version-code 10008 \
#                               [--new-apk FILE] [--publishing true|false] [--dir DIR] [--env-file FILE]
#                               [--cut-tag TAG]
#        previous-published.sh --self-test
#
# What it reads: the release feed, not the /dl route - the route is an edge copy and can serve an older build.
# Drafts are skipped: a draft is a build nobody can download. The tag being cut is never its own predecessor.
#
# Writes, on success, the two lines a workflow appends to $GITHUB_ENV:
#   PREVIOUS_APK=<path to the downloaded APK>
#   PREVIOUS_LABEL=<versionName> (<versionCode>) from <tag>
#
# Exit: 0 a previous published build was resolved and is the one this build installs over
#       1 refused - the publish must not happen (no previous build while publishing, a versionCode that did not
#         rise, a previous build under another key, a previous build that is not this package)
#       3 could not measure - the feed could not be read, so nothing is assumed about it
#       4 no previous published build exists and this run is not publishing: nothing to prove, nothing to stop.
#         Its line starts "NOT APPLICABLE:" because that is what it is, and tools/release/gate-exit.sh turns it
#         into a green step carrying that sentence - not the could-not-measure family, which is exit 3 and red.
set -uo pipefail
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
MANIFEST_TOOL=${MANIFEST_TOOL:-python3 $HERE/apk-manifest.py}

say() { echo "$*"; }
refuse() { echo "FAIL: $*"; exit 1; }
cannot() { echo "COULD-NOT-RUN: $*"; exit 3; }

manifest_field() {  # <apk> <field>
  $MANIFEST_TOOL "$1" 2>/dev/null | awk -v k="$2" '$1==k{print $2}'
}

# ---------------------------------------------------------------------------------------------------------
selftest() {
  local st; st=$(mktemp -d) || { echo "SELF-TEST: no temp dir, so no case was exercised"; exit 3; }
  trap 'rm -rf "$st"' EXIT
  mkdir -p "$st/bin"
  # AN EMPTY SDK, NAMED ON PURPOSE. The certificate comparison looks for apksigner under $ANDROID_HOME/build-tools
  # FIRST and only then on PATH, and that order is right: a real machine with an SDK should use the SDK's signer.
  # A GitHub runner HAS an SDK, so before this directory existed the case below found the real apksigner, handed it
  # a fixture file that is not an APK, got no digest, and failed as "this build signed by: <none printed>" - the
  # same commit green on a machine with no ANDROID_HOME and red on the runner. Measured 2026-12-27, run 52154867179.
  # The case gets a home with no build-tools in it, so the SDK search finds nothing and the stub on PATH answers.
  mkdir -p "$st/android-home"
  # A gh, a git and an apksigner that answer whatever the case says. The control file is JSON so a case can say
  # which releases exist, which are drafts, which have no asset, and which key signed what.
  cat > "$st/bin/gh" <<'STUB'
#!/usr/bin/env python3
import json, os, sys
ctl = json.load(open(os.environ["CTL"]))
a = sys.argv[1:]
if a[:2] == ["release", "view"]:
    tag = a[2]
    rel = ctl["releases"].get(tag)
    if rel is None:
        print("release not found", file=sys.stderr); sys.exit(1)
    if "--jq" in a:
        print("true" if rel.get("draft") else "false"); sys.exit(0)
    print(json.dumps(rel)); sys.exit(0)
if a[:1] == ["api"]:
    print("[]"); sys.exit(0)
if a[:2] == ["release", "download"]:
    tag = a[2]; rel = ctl["releases"][tag]
    if not rel.get("asset"):
        sys.exit(1)
    d = a[a.index("--dir") + 1]
    open(os.path.join(d, rel["asset"]), "w").write(tag)
    sys.exit(0)
sys.exit(1)
STUB
  cat > "$st/bin/git" <<'STUB'
#!/usr/bin/env python3
import json, os, sys
ctl = json.load(open(os.environ["CTL"]))
for t in ctl["tags"]:
    print("0000000000000000000000000000000000000000\trefs/tags/" + t)
STUB
  cat > "$st/bin/apksigner" <<'STUB'
#!/usr/bin/env bash
# The digest depends on the file, so a case can plant two keys on the two sides of the comparison.
case "$*" in
  *new.apk*) echo "Signer #1 certificate SHA-256 digest: ${SIG_NEW:-aaaaaaaa}" ;;
  *)         echo "Signer #1 certificate SHA-256 digest: ${SIG_OLD:-aaaaaaaa}" ;;
esac
STUB
  cat > "$st/bin/manifest" <<'STUB'
#!/usr/bin/env python3
import json, os, sys
ctl = json.load(open(os.environ["CTL"]))
name = os.path.basename(sys.argv[1])
row = ctl["manifests"].get(name, {})
for k in ("package", "versionName", "versionCode"):
    if k in row:
        print(k, row[k])
STUB
  chmod +x "$st/bin/gh" "$st/bin/git" "$st/bin/apksigner" "$st/bin/manifest"

  bad=0; n=0
  run() {  # <name> <wanted-exit> <ctl-json> <extra args...>
    local name="$1" want="$2" ctl="$3"; shift 3
    n=$((n + 1))
    local dir="$st/dl-$name"; mkdir -p "$dir"
    printf '%s' "$ctl" > "$st/ctl.json"
    local out rc
    out=$(PATH="$st/bin:$PATH" ANDROID_HOME="$st/android-home" CTL="$st/ctl.json" SIG_OLD="${SIG_OLD:-aaaaaaaa}" SIG_NEW="${SIG_NEW:-aaaaaaaa}" MANIFEST_TOOL="$st/bin/manifest" \
          bash "$0" --family datum-tv-android-v --package com.datum.tv --dir "$dir" "$@" 2>&1) && rc=0 || rc=$?
    LAST_OUT="$out"
    if [ "$rc" != "$want" ]; then
      bad=$((bad + 1)); echo "SELF-TEST FAIL $name: exit $rc, wanted $want"; printf '%s\n' "$out" | sed 's/^/    /'
    else
      echo "PASS self-test: $name -> exit $rc"
      printf '%s\n' "$out" | sed 's/^/    /'
    fi
  }

  local two='{"tags":["datum-tv-android-v1.0.7","datum-tv-android-v1.0.6"],
    "releases":{"datum-tv-android-v1.0.7":{"draft":false,"asset":"datum-tv-release.apk"},
                "datum-tv-android-v1.0.6":{"draft":false,"asset":"DATUM-TV-1.0.6.apk"}},
    "manifests":{"datum-tv-release.apk":{"package":"com.datum.tv","versionName":"1.0.7","versionCode":"10007"},
                 "DATUM-TV-1.0.6.apk":{"package":"com.datum.tv","versionName":"1.0.6","versionCode":"10006"}}}'

  run "the newest published build is the one installed over" 0 "$two" --new-version-code 10008
  run "a versionCode that did not rise is refused" 1 "$two" --new-version-code 10007
  run "no previous published build, and not publishing, measures nothing" 4 \
    '{"tags":[],"releases":{},"manifests":{}}' --new-version-code 10008 --publishing false
  # THE rc-4 SENTENCE IS WHAT tools/release/gate-exit.sh TURNS INTO A GREEN STEP, and it carries the line this
  # script writes. A wording change that dropped the prefix would leave that step green with "PREVIOUS_LABEL="
  # as its reason, so the prefix is asserted here rather than left to whoever reads the log next.
  n=$((n + 1))
  case "$LAST_OUT" in
    *"NOT APPLICABLE:"*) echo "PASS self-test: the not-applicable line says what it is -> gate-exit.sh carries it" ;;
    *) bad=$((bad + 1)); echo "SELF-TEST FAIL: the not-applicable output carries no 'NOT APPLICABLE:' line, so gate-exit.sh would carry the wrong sentence"; printf '%s\n' "$LAST_OUT" | sed 's/^/    /' ;;
  esac
  run "no previous published build while publishing is refused" 1 \
    '{"tags":[],"releases":{},"manifests":{}}' --new-version-code 10008 --publishing true
  run "a draft is not a published build" 4 '{"tags":["datum-tv-android-v1.0.8"],
    "releases":{"datum-tv-android-v1.0.8":{"draft":true,"asset":"datum-tv-release.apk"}},
    "manifests":{"datum-tv-release.apk":{"package":"com.datum.tv","versionName":"1.0.8","versionCode":"10008"}}}' \
    --new-version-code 10009 --publishing false
  run "a published release with no APK asset is stepped past" 0 '{"tags":["datum-tv-android-v1.0.8","datum-tv-android-v1.0.7"],
    "releases":{"datum-tv-android-v1.0.8":{"draft":false,"asset":""},
                "datum-tv-android-v1.0.7":{"draft":false,"asset":"datum-tv-release.apk"}},
    "manifests":{"datum-tv-release.apk":{"package":"com.datum.tv","versionName":"1.0.7","versionCode":"10007"}}}' \
    --new-version-code 10009
  run "the tag being cut is never its own predecessor" 0 '{"tags":["datum-tv-android-v1.0.8","datum-tv-android-v1.0.7"],
    "releases":{"datum-tv-android-v1.0.8":{"draft":false,"asset":"datum-tv-release.apk"},
                "datum-tv-android-v1.0.7":{"draft":false,"asset":"datum-tv-release.apk"}},
    "manifests":{"datum-tv-release.apk":{"package":"com.datum.tv","versionName":"1.0.7","versionCode":"10007"}}}' \
    --new-version-code 10009 --cut-tag datum-tv-android-v1.0.8
  run "a previous build that is another package is refused" 1 '{"tags":["datum-tv-android-v1.0.7"],
    "releases":{"datum-tv-android-v1.0.7":{"draft":false,"asset":"datum-tv-release.apk"}},
    "manifests":{"datum-tv-release.apk":{"package":"com.other.tv","versionName":"1.0.7","versionCode":"10007"}}}' \
    --new-version-code 10008
  echo "the new build" > "$st/new.apk"
  SIG_NEW=bbbbbbbb run "a previous build under another key is refused" 1 "$two" --new-version-code 10008 --new-apk "$st/new.apk"
  SIG_NEW=aaaaaaaa run "both builds under one key passes" 0 "$two" --new-version-code 10008 --new-apk "$st/new.apk"

  if [ "$bad" -ne 0 ]; then
    echo "SELF-TEST FAILED: $bad of $n cases did not behave"
    exit 1
  fi
  echo "self-test: $n/$n"
  exit 0
}

if [ "${1:-}" = "--self-test" ]; then selftest; fi

FAMILY=""; PACKAGE=""; NEW_CODE=""; NEW_APK=""; PUBLISHING="false"; DIR=""; ENVFILE=""; CUT_TAG=""
while [ $# -gt 0 ]; do
  case "$1" in
    --family) FAMILY="$2"; shift 2 ;;
    --package) PACKAGE="$2"; shift 2 ;;
    --new-version-code) NEW_CODE="$2"; shift 2 ;;
    --new-apk) NEW_APK="$2"; shift 2 ;;
    --publishing) PUBLISHING="$2"; shift 2 ;;
    --cut-tag) CUT_TAG="$2"; shift 2 ;;
    --dir) DIR="$2"; shift 2 ;;
    --env-file) ENVFILE="$2"; shift 2 ;;
    *) cannot "unknown argument: $1" ;;
  esac
done
[ -n "$FAMILY" ] || cannot "no --family given, so which tag family is the predecessor is unknown"
[ -n "$PACKAGE" ] || cannot "no --package given, so what the previous build must be is unknown"
[ -n "$NEW_CODE" ] || cannot "no --new-version-code given, so whether this build is above the published one is unknown"
DIR=${DIR:-$(mktemp -d)}
mkdir -p "$DIR"

emit() {  # <apk> <label>
  if [ -n "$ENVFILE" ]; then
    printf 'PREVIOUS_APK=%s\nPREVIOUS_LABEL=%s\n' "$1" "$2" >> "$ENVFILE"
  fi
  printf 'PREVIOUS_APK=%s\nPREVIOUS_LABEL=%s\n' "$1" "$2"
}

none() {  # <why>
  if [ "$PUBLISHING" = "true" ]; then
    refuse "there is no published ${FAMILY}* release to install over ($1), so the update case cannot be proven and nothing publishes. The rule is that every APK is test-installed over the build a person already has."
  fi
  say "NOT APPLICABLE: there is no published ${FAMILY}* release to install over ($1), so there is nothing to install over in this run and nothing publishes from it (publishing=$PUBLISHING). This is not a could-not-measure: nothing was there to measure."
  emit "" ""
  exit 4
}

TAGS=$(git ls-remote --tags --refs origin "refs/tags/${FAMILY}*" 2>/dev/null | sed 's#.*refs/tags/##' | sort -V -r) \
  || cannot "the tag list for ${FAMILY}* could not be read, so which build is published is unknown"
[ -n "$TAGS" ] || none "no ${FAMILY}* tag exists"

PREV=""; PREV_TAG=""; SAW_ONLY_DRAFTS=0
for T in $TAGS; do
  # The tag this cut is about to create is never its own predecessor. Its name comes from the caller (--cut-tag),
  # because this script does not know how a tag spells a version and must not learn it here.
  if [ -n "$CUT_TAG" ] && [ "$T" = "$CUT_TAG" ]; then continue; fi
  rc=0; bash "$HERE/release-exists.sh" "$T" >/dev/null 2>&1 || rc=$?
  if [ "$rc" = 4 ]; then continue; fi
  if [ "$rc" != 0 ]; then
    cannot "the release lookup for $T answered $rc, so whether it is published is unknown and nothing is assumed about it"
  fi
  # A DRAFT IS NOT PUBLISHED: a draft left by an earlier failed run would otherwise be handed to the device as
  # "the build a person has", and it is a build nobody can download.
  if ! DRAFT=$(gh release view "$T" --json isDraft --jq .isDraft 2>/dev/null); then
    cannot "the release $T could not be read, so whether it is published is unknown"
  fi
  if [ "$DRAFT" != "false" ]; then say "  $T: a draft (isDraft=$DRAFT), skipped"; SAW_ONLY_DRAFTS=1; continue; fi
  rm -f "$DIR"/*.apk 2>/dev/null
  if gh release download "$T" --pattern '*.apk' --dir "$DIR" --clobber >/dev/null 2>&1; then
    PREV=$(ls "$DIR"/*.apk 2>/dev/null | head -1)
    if [ -n "$PREV" ]; then PREV_TAG="$T"; break; fi
  fi
  say "  $T: published with no APK asset, skipped"
done

if [ -z "$PREV" ]; then
  if [ "$SAW_ONLY_DRAFTS" = 1 ]; then none "the only release carrying a ${FAMILY}* tag is a draft"; fi
  none "every ${FAMILY}* release has no APK asset"
fi

PKG=$(manifest_field "$PREV" package)
PVC=$(manifest_field "$PREV" versionCode)
PVN=$(manifest_field "$PREV" versionName)
say "previous published: $PREV_TAG -> $(basename "$PREV"), package ${PKG:-<none>}, ${PVN:-<none>} (versionCode ${PVC:-none}), $(stat -c%s "$PREV" 2>/dev/null || echo '?') bytes, sha256 $(sha256sum "$PREV" | cut -d' ' -f1)"

[ "$PKG" = "$PACKAGE" ] || refuse "the previous published build carries package ${PKG:-<none>}, not $PACKAGE, so installing this build over it would prove nothing"

# THE NUMBER HAS TO MOVE. adb install -r accepts an equal versionCode, so a cut that did not rise would install
# over the previous build, pass the proof, and ship an update no phone would offer.
if [ -z "$PVC" ] || [ "$NEW_CODE" -le "$PVC" ]; then
  refuse "this build's versionCode is $NEW_CODE and the published build $PREV_TAG carries ${PVC:-none}: an update must be above the build it replaces"
fi

# ONE KEY ON BOTH SIDES, OR THE PROOF PROVES NOTHING. Compared as digests between the two files this run holds,
# so no fingerprint is typed here: the new build has already been held to the recorded one by its own lane.
if [ -n "$NEW_APK" ] && [ -s "$NEW_APK" ]; then
  APKSIGNER=$(find "${ANDROID_HOME:-/nonexistent}/build-tools" -name apksigner 2>/dev/null | sort -V | tail -1)
  [ -n "$APKSIGNER" ] || APKSIGNER=$(command -v apksigner || true)
  if [ -n "$APKSIGNER" ]; then
    OLD_SIG=$("$APKSIGNER" verify --print-certs "$PREV" 2>/dev/null | grep -oE 'certificate SHA-256 digest: [0-9a-fA-F:]+' | head -1 | sed 's/.*digest: //' | tr -d ':' | tr 'A-F' 'a-f')
    NEW_SIG=$("$APKSIGNER" verify --print-certs "$NEW_APK" 2>/dev/null | grep -oE 'certificate SHA-256 digest: [0-9a-fA-F:]+' | head -1 | sed 's/.*digest: //' | tr -d ':' | tr 'A-F' 'a-f')
    say "previous signed by:   ${OLD_SIG:-<none printed>}"
    say "this build signed by: ${NEW_SIG:-<none printed>}"
    if [ -n "$OLD_SIG" ] && [ -n "$NEW_SIG" ] && [ "$OLD_SIG" != "$NEW_SIG" ]; then
      refuse "$PREV_TAG is signed by $OLD_SIG and this build by $NEW_SIG. Android refuses an install across two keys, so the update case cannot be proven and nothing publishes. datum-tv/LANE.md records which builds carry which key."
    fi
  else
    say "COULD-NOT-RUN: no apksigner on this machine, so whether both builds carry one key was not measured"
  fi
fi

emit "$PREV" "$PVN ($PVC) from $PREV_TAG"
say "the device will install this build over $PREV_TAG, $PVN (versionCode $PVC)"
exit 0
