#!/usr/bin/env bash
# The version a site advertises must have a published build behind it.
#
# 9 December: lucid-web/version.json and the desk package moved to 1.9.99 while the only published
# Android release was lucid-android-v1.9.97. (This line used to say version.json is not part of the hashed
# tree. Under id_def 3 it is, measured on 12 December: commits differing in lucid-web by version.json alone
# derive different build ids, v12331d5 and vd13408c. A comment that stopped being true is how the next
# person builds on a false premise.) So the live
# build vfb7d905 carried both labels and the site advertised a version with no installable build
# behind it. The bytes were the same under both labels, so nobody was missing an app - the site was
# simply claiming a release that did not exist.
#
# A label may lag the app: a site that says 1.9.97 while 1.10.2 is out is old, and old is visible.
# A label may not run ahead: that is a claim about a release nobody can install, and it is invisible
# until someone looks.
#
# usage: version-has-release.sh --version 1.9.99 [--product lucid] [--repo owner/name]
# exit: 0 a published Android release at this version carries an APK / 1 nothing installable is behind the
#       version, a payload included / 3 could not look
#
# 13 December, main's ruling, and it reverses the one recorded in judge(): the Android release is required.
# A payload at the version is not enough on its own. A payload says the bytes were packed; a release says a
# person can download them, and the site is advertising a download. The payload's presence is still read,
# still printed on every run, and now it is the thing a refusal names rather than the thing that saves it.
set -u
# One line per step, with the time since the script started. Written for 2026-12-16: the PRISM deploy sat inside
# this script for the full 180s of its caller's bound and the artifact showed nothing from it, so nobody could
# say which line the time went into. A step that takes no time prints a line that takes no time; a step that
# never finishes is the last line printed.
_STEP_T0=$SECONDS
step() { printf '   [%ss] %s\n' "$((SECONDS-_STEP_T0))" "$1"; }

VERSION=""; PRODUCT="lucid"; REPO="${GITHUB_REPOSITORY:-}"
while [ $# -gt 0 ]; do
  case "$1" in
    --version) VERSION="$2"; shift 2;;
    --product) PRODUCT="$2"; shift 2;;
    --repo) REPO="$2"; shift 2;;
    --selftest) SELFTEST=yes; shift;;
    *) echo "unknown argument: $1" >&2; exit 3;;
  esac
done
step "start: version=$VERSION product=$PRODUCT repo=${REPO:-unset}"

# Assert the tools this script cannot work without, before it reads anything out of them. Without this, a
# runner that has no gh gets an empty asset list back from a call whose failure 2>/dev/null swallows, and
# an empty list reads as "no published build at this version" - a verdict about a release produced by a
# tool that was never there. A missing tool is not a fact about the release.
command -v gh >/dev/null 2>&1 || { echo "version-has-release: gh is not on PATH, so nothing about the release was measured"; exit 3; }
step "gh is on PATH ($(command -v gh))"
command -v jq >/dev/null 2>&1 || { echo "version-has-release: jq is not on PATH, so nothing about the release was measured"; exit 3; }

TAG="${PRODUCT}-android-v${VERSION}"

# The payload releases published before the version was written into the record, enumerated rather than
# counted. A count is a number that is right the day it is written and drifts upward, which is exactly how
# the 60-release bound got here: it was correct when it was chosen, and it turned a deploy into a permanent
# could-not-look when LUCID passed it. This list is the only excuse for a record that names no version, it
# only ever shrinks, and it is data about the past rather than a rule about the future.
#
# It may only ever shrink, in one direction: a tag leaves it by gaining a version in its record, and nothing
# is ever added to it. A record published by current code that names no version is a red naming its tag,
# because the publish step writes the version and a record without one means it did not. So the answer to
# "add this tag to the list" is no, and the fix is to publish that release properly. Removing a tag for
# convenience is the same mistake in the other direction: the stale-list red exists to stop it.
#
# Read on 2026-12-11 from every published payload release in aethongroup/aethon-desktop: 183 published
# payloads, 103 of them naming no version. Thirty-three LUCID ones were then backfilled from their own
# manifests, which leaves 70 here: the thirteen LUCID records whose manifest carries a build counter or no
# manifest at all, and the older records of the other products, which this change does not touch.
UNREADABLE_PAYLOADS='
lucid-android-payload-v63
lucid-android-payload-v64
lucid-android-payload-v65
lucid-android-payload-v67
lucid-android-payload-v70
lucid-android-payload-v71
lucid-android-payload-v72
lucid-payload-v62
lucid-payload-v63
lucid-payload-v64
lucid-payload-v65
lucid-payload-v67
lucid-payload-v70
lucid-payload-v71
lucid-payload-v72
lucid-payload-v72b
lucid-payload-v73
lucide-payload-v834
lucide-payload-v838
lucide-payload-v839
cortex-payload-v3162aca
cortex-payload-v49dde92
prism-payload-v100
prism-payload-v101
prism-payload-v102
prism-payload-v103
prism-payload-v104
prism-payload-v105
prism-payload-v106
prism-payload-v107
prism-payload-v108
prism-payload-v109
prism-payload-v110
prism-payload-v111
prism-payload-v112
prism-payload-v114
prism-payload-v115
prism-payload-v116
prism-payload-v117
prism-payload-v118
prism-payload-v119
prism-payload-v120
prism-payload-v121
prism-payload-v122
prism-payload-v125
prism-payload-v126
prism-payload-v127
prism-payload-v128
prism-payload-v129
prism-payload-v130
prism-payload-v133
prism-payload-v134
prism-payload-v138
prism-payload-v139
prism-payload-v140
prism-payload-v141
prism-payload-v154
prism-payload-v155
prism-payload-v156
prism-payload-v159
prism-payload-v160
prism-payload-v161
prism-payload-v89
prism-payload-v93
prism-payload-v94
prism-payload-v95
prism-payload-v96
prism-payload-v97
prism-payload-v98
prism-payload-v99
'

# Which platforms carry a build at this version. Three separate facts, printed on every run whether the
# verdict is pass or refuse: a version with a payload and no APK is a real state, and the 9 December
# failure was a state nobody could see rather than a state nobody had.
#
# The ruling this function used to carry, and why it is gone: on 10 December a payload at the version was
# taken to satisfy "the site must not advertise a version nobody can install", on the reasoning that the
# same bytes install on desktop, web and android. That made the check an OR wearing the clothes of a
# requirement - a published payload alone passed it, so the site could advertise an Android version with
# no Android release behind it, which is the exact state this check exists to prevent. 13 December: the
# Android release is required, and a payload at the version is a refusal that names the payload.
judge() { # version tag repo product
  local version="$1" tag="$2" repo="$3" product="$4" list
  if [ -z "$version" ]; then
    echo "COULD NOT LOOK: no version was given, so nothing was compared"
    return 3
  fi
  # ONE REQUEST WHEN ONE REQUEST IS ENOUGH. This asked the whole release list - a page per hundred releases -
  # to answer a question about a single tag, and on 2026-12-22 that walk is what put the installation's API
  # budget under water: the PRISM deploy's own read came back "(HTTP 403): API rate limit exceeded for
  # installation", so the deploy could not judge itself. The tag is readable directly, and when it is
  # published with an APK that one answer IS the verdict - the pass condition below is exactly that. The list
  # walk stays, unchanged, for the refusal path, which genuinely needs the newest published build and every
  # payload record in order to say what is wrong.
  local _direct="" _drc=0
  step "asking for $tag directly (one request)"
  _direct=$(timeout -k 10 60 gh api "repos/$repo/releases/tags/$tag" 2>/dev/null) || _drc=$?
  if [ "$_drc" = "0" ] && printf '%s' "$_direct" | bash "$(dirname "$0")/jqbody.sh" . >/dev/null 2>&1; then
    local _draft _apk
    _draft=$(printf '%s' "$_direct" | jq -r '.draft // false' 2>/dev/null)
    _apk=$(printf '%s' "$_direct" | jq -r '[.assets[]?.name | select(endswith(".apk"))] | length' 2>/dev/null)
    if [ "$_draft" = "false" ] && [ "${_apk:-0}" -gt 0 ]; then
      # Named, not omitted: what this one request did not read is said out loud, so the line cannot be
      # mistaken for a full comparison.
      echo "version $version: payload not read, android yes, windows not read (read directly by tag)"
      echo "PASS: $tag is published with an APK, so the version $version has a build behind it"
      return 0
    fi
  fi
  # gh release list has no --json field for assets, and whether an APK is attached is half the fact:
  # a published release with no asset is a tag, not a build. The API returns both in one page.
  # Bounded. On 2026-12-16 the PRISM deploy hung here for twenty minutes and died on the step's own outer
  # bound with the last line being this section's heading: --paginate walks every page of a repository with
  # hundreds of releases, and a slow or throttled API turns that into an unbounded wait. A read that cannot
  # finish is a could-not-look, not a verdict, and it says which it was.
  _vhr_rc=0
  # -k 10 so a gh that ignores TERM still dies, and 90 rather than 120 so this reports its own could-not-look
  # before the caller's group bound at 180 fires. Both exist because a bound that signals one process is not a
  # bound when that process has children holding the pipe: measured 2026-12-16, the caller sat here for the
  # step's full twenty minutes with its artifact ending on the heading above.
  step "asking for the release list (paginated, 90s bound)"
  list=$(timeout -k 10 90 gh api --paginate "repos/$repo/releases?per_page=100" 2>&1) || _vhr_rc=$?
  step "release list answered (rc=$_vhr_rc, ${#list} bytes)"
  if [ "$_vhr_rc" = "124" ]; then
    echo "COULD NOT LOOK: the release list did not come back within 90s (the paginated read was still running), so whether $tag is published was not measured"
    return 3
  fi
  if [ "$_vhr_rc" != "0" ]; then
    # Say what came back, not one character of it. gh writes an error body to stdout as pretty JSON, so
    # head -1 printed "{" and the next reader had to run the job again to learn why: a rate limit, a
    # permissions error and a truncated response all looked identical. The message now carries the HTTP
    # status gh reports and the error's own message line, and falls back to the first line of whatever
    # came back when there is no JSON message in it.
    _why=$(printf '%s' "$list" | jq -r '.message // empty' 2>/dev/null | head -1)
    [ -n "$_why" ] || _why=$(printf '%s' "$list" | head -1)
    _http=$(printf '%s' "$list" | grep -oE '\(HTTP [0-9]+\)' | head -1)
    echo "COULD NOT LOOK: the release list could not be read (${_http:-no HTTP status reported}: ${_why:-empty response}), so whether $tag is published was not measured"
    return 3
  fi
  if ! printf '%s' "$list" | bash "$(dirname "$0")/jqbody.sh" . >/dev/null 2>&1; then
    _http=$(printf '%s' "$list" | grep -oE '\(HTTP [0-9]+\)' | head -1)
    echo "COULD NOT LOOK: the release list did not come back as JSON (${_http:-no HTTP status reported}: $(printf '%s' "$list" | head -1 | cut -c1-120)), so whether $tag is published was not measured"
    return 3
  fi
  step "list is JSON; reading the tag, the newest published build and the payloads"
  local published draft latest
  published=$(printf '%s' "$list" | jq -r --arg t "$tag" '[.[]|select(.tag_name==$t)|select(.draft==false)|select([.assets[].name]|map(select(endswith(".apk")))|length>0)]|length')
  draft=$(printf '%s' "$list" | jq -r --arg t "$tag" '[.[]|select(.tag_name==$t)]|length')
  # Scoped to this product, and version-sorted: 1.10.2 is newer than 1.9.97 and a plain sort says otherwise.
  # The product's release tags are spelled two ways in this repository - lucid-payload-v883 and
  # lucide-payload-v883 both exist, because the payload lane's tag prefix drifted at v880 and nothing read
  # the tags back. A pattern that accepts one spelling silently measures only the releases it can see: on
  # 11 December this check refused a web deploy because a payload at 1.10.10 was invisible to it, while
  # lucide-payload-v883 sat published with a manifest naming 1.10.10. Both spellings are read, and the
  # selftest carries a fixture for each so a pattern that can only see one of them goes red.
  latest=$(printf '%s' "$list" | jq -r --arg p "^${product}e?-android-v[0-9]" '[.[]|select(.draft==false)|select(.tag_name|test($p))|.tag_name]|.[]' | sort -V | tail -1); latest=${latest:-none}

  # Windows: the desktop release for this version, if one is published.
  local win
  win=$(printf '%s' "$list" | jq -r --arg t "${product}-desktop-v${version}" '[.[]|select(.tag_name==$t)|select(.draft==false)]|length')

  # Payload: read the version out of the release record, which the publish step already writes. The body's
  # first line is "Payload for lucid 1.10.15, packed from lucid-web in this repo." and the provenance stamp
  # carries "version 1.10.15" as well. This used to download a manifest per payload, bounded at 60 so a
  # repository with a hundred payloads did not cost a hundred downloads; on 11 December LUCID passed 60
  # published payloads and every call became COULD NOT LOOK, so the LUCID web deploy could not answer its
  # own question. The version is in the record, so one list call answers it and there is no bound left to
  # outgrow.
  local pl_ver="" pl_rows pl_total pl_in_set=0 pl_outside="" pl_stale="" pl_tag pl_v
  pl_rows=$(printf '%s' "$list" | jq -r --arg p "^${product}e?-payload-v" '
    [ .[] | select(.draft==false) | select(.tag_name|test($p))
      | [ .tag_name, ( (.body // "")
          | ( (try (capture("version (?<v>[0-9]+\\.[0-9]+\\.[0-9]+)").v) catch null)
              // (try (capture("Payload for [A-Za-z]+ (?<v>[0-9]+\\.[0-9]+\\.[0-9]+)").v) catch null)
              // "unknown" ) ) ] | @tsv ] | .[]')
  # no-fail: grep -c exits 1 when the count is zero, and zero payload rows is the measurement, not a failure.
  pl_total=$(printf '%s' "$pl_rows" | grep -c . || true)
  while IFS=$'\t' read -r pl_tag pl_v; do
    [ -n "${pl_tag:-}" ] || continue
    if printf '%s\n' "$UNREADABLE_PAYLOADS" | grep -qx -- "$pl_tag"; then in_set=yes; else in_set=no; fi
    if [ "$pl_v" = "unknown" ]; then
      if [ "$in_set" = yes ]; then pl_in_set=$((pl_in_set+1)); else pl_outside="$pl_outside $pl_tag"; fi
    else
      [ "$in_set" = yes ] && pl_stale="$pl_stale $pl_tag"
      [ "$pl_v" = "$version" ] && pl_ver="$version"
    fi
  done <<PAYLOAD_ROWS
$pl_rows
PAYLOAD_ROWS
  # A record outside the set that names no version was published by current code, which writes one: that is
  # a defect in the publish step, not an excuse to widen the set.
  if [ -n "$pl_outside" ]; then
    echo "FAIL: published $product payload releases name no version in their record and are not among the ones that predate the convention:$pl_outside. The publish step writes the version into the release body; a record without one means it did not, so fix the record rather than adding it to the list."
    return 1
  fi
  # A set member that now names a version means the list is stale, and a stale excuse is one somebody will
  # trust for a record that is no longer in the state it describes.
  if [ -n "$pl_stale" ]; then
    echo "FAIL: the list of payload releases that predate the version convention is stale: these now name a version and must come out of it:$pl_stale"
    return 1
  fi
  # A record that names no version is a gap in what can be measured, not a reason to stop the deploy. The
  # old behaviour returned 3 here, which read as a permanent blocker: the web deploy could not run at all
  # while thirteen legacy payloads stayed unreadable, and a deploy that cannot run is a release process that
  # has stopped rather than one that is cautious. So the gap is named, and the decision is made from what
  # COULD be measured - the Android release, the desktop release and every payload that does name a version.
  if [ -z "$pl_ver" ] && [ "${pl_in_set:-0}" -gt 0 ]; then
    echo "NOT MEASURED: ${pl_in_set} published $product payload releases predate the version being written into the record, so whether one of them carries $version cannot be read from their records. Deciding from what can be read: the Android release, the desktop release, and the $((pl_total - pl_in_set)) payload(s) that do name a version."
  fi

  local pl_word and_word win_word
  pl_word=$([ -n "$pl_ver" ] && echo yes || echo no)
  and_word=$([ "$published" -gt 0 ] && echo yes || echo no)
  win_word=$([ "${win:-0}" -gt 0 ] && echo yes || echo no)
  echo "version $version: payload $pl_word, android $and_word, windows $win_word"

  if [ "$published" -gt 0 ]; then
    echo "PASS: $tag is published with an APK, so the version $version has a build behind it"
    return 0
  fi
  # Past this line there is no Android release with an APK at this version, and that alone decides the
  # verdict. A payload at the version is reported as what it is - the bytes were packed - and not as
  # something a person can download.
  if [ -n "$pl_ver" ]; then
    echo "FAIL: a payload is published carrying version $version, but there is no $tag with an APK, so $version is advertised with nothing installable on Android behind it. A payload says the bytes were packed; a release says a person can download them, and the site is offering a download. Publish the Android build at $version, or move the label back to a version that has one. The newest published Android release is $latest."
    return 1
  fi
  if [ "$draft" -gt 0 ]; then
    echo "FAIL: $tag exists only as a draft, so $version is advertised with nothing installable behind it. The newest published Android release is $latest. Publish a build at $version, or move the label back to a version that has one."
  else
    echo "FAIL: there is no $tag and no published payload carries version $version, so $version is advertised with nothing installable behind it. The newest published Android release is $latest. Publish a build at $version, or move the label back to a version that has one."
  fi
  return 1
}

if [ "${SELFTEST:-no}" = yes ]; then
  failed=0
  STUB=$(mktemp -d)
  # The stub answers three different questions, and the check now asks all three: the release list, the
  # assets of one release, and the bytes of a manifest. A stub that answered one JSON to everything would
  # have made the payload path look empty and passed for the wrong reason.
  mkstub() { # list-json manifest-json assets-json
    printf '%s' "$1" > "$STUB/list.json"
    printf '%s' "$2" > "$STUB/manifest.json"
    printf '%s' "$3" > "$STUB/assets.json"
    cat > "$STUB/gh" <<EOF
#!/usr/bin/env bash
case "\$*" in
  *releases/tags/*) cat "$STUB/assets.json" ;;
  *octet-stream*) cat "$STUB/manifest.json" ;;
  *) cat "$STUB/list.json" ;;
esac
EOF
  chmod +x "$STUB/gh"; }
  run() { PATH="$STUB:$PATH" judge "$1" "$2" "$3" lucid >/tmp/vhr.out 2>&1; echo $?; }
  runp() { PATH="$STUB:$PATH" judge "$1" "$2" "$3" "$4" >/tmp/vhr.out 2>&1; echo $?; }

  mkstub '[{"tag_name":"lucid-android-v1.9.97","draft":false,"assets":[{"name":"LUCID-1.9.97-release.apk"}]},{"tag_name":"lucid-android-v1.9.99","draft":true,"assets":[{"name":"LUCID-1.9.99-release.apk"}]}]' '' ''
  rc=$(run 1.9.97 lucid-android-v1.9.97 x/y); [ "$rc" = 0 ] || { echo "FAIL a published release with an APK is a pass -> $rc $(cat /tmp/vhr.out)"; failed=$((failed+1)); }
  rc=$(run 1.9.99 lucid-android-v1.9.99 x/y); [ "$rc" = 1 ] || { echo "FAIL a draft-only release is not a pass -> $rc $(cat /tmp/vhr.out)"; failed=$((failed+1)); }
  grep -q 'newest published Android release is lucid-android-v1.9.97' /tmp/vhr.out || { echo "FAIL the refusal names the newest published release"; failed=$((failed+1)); }
  rc=$(run 1.8.1 lucid-android-v1.8.1 x/y); [ "$rc" = 1 ] || { echo "FAIL a version with no release at all is a refusal -> $rc"; failed=$((failed+1)); }
  mkstub '[{"tag_name":"lucid-android-v1.9.97","draft":false,"assets":[{"name":"LUCID-1.9.97-release.apk"}]},{"tag_name":"lucid-android-v1.10.2","draft":false,"assets":[{"name":"LUCID-1.10.2-release.apk"}]},{"tag_name":"stash-android-v9.9.9","draft":false,"assets":[{"name":"stash.apk"}]}]' '' ''
  rc=$(run 1.9.99 lucid-android-v1.9.99 x/y); [ "$rc" = 1 ] || { echo "FAIL the draft-only case still refuses with more releases present -> $rc"; failed=$((failed+1)); }
  grep -q 'newest published Android release is lucid-android-v1.10.2\.' /tmp/vhr.out || { echo "FAIL the newest published release is scoped to lucid and version-sorted (got: $(tail -1 /tmp/vhr.out))"; failed=$((failed+1)); }
  mkstub '[{"tag_name":"lucid-android-v1.9.97","draft":false,"assets":[{"name":"LUCID-1.9.97-release.apk.sha256"}]}]' '' ''
  rc=$(run 1.9.97 lucid-android-v1.9.97 x/y); [ "$rc" = 1 ] || { echo "FAIL a published release with no APK asset is a refusal -> $rc"; failed=$((failed+1)); }
  printf '#!/usr/bin/env bash\necho "gh: not authenticated" >&2\nexit 4\n' > "$STUB/gh"; chmod +x "$STUB/gh"
  rc=$(run 1.9.97 lucid-android-v1.9.97 x/y); [ "$rc" = 3 ] || { echo "FAIL an unreadable release list is COULD-NOT-LOOK -> $rc"; failed=$((failed+1)); }
  # The COULD NOT LOOK refusals and the payload-record refusals, each fired rather than described. They
  # arrived with the payload work on 13 December and had no case naming them, so the lint read them as rules
  # nobody had seen work - which is exactly what they were. st_case keeps one assertion per line so the
  # coverage lint can count them, and a failure names what was expected rather than a bare number.
  st_case() { # name expected_rc actual_rc [pattern the output must carry]
    local name=$1 want=$2 got=$3 pat=${4:-}
    if [ "$got" = "$want" ] && { [ -z "$pat" ] || grep -q -- "$pat" /tmp/vhr.out; }; then return 0; fi
    echo "FAIL $name -> exit $got, wanted $want"
    failed=$((failed+1))
  }
  # A PUBLISHED TAG IS ONE REQUEST, NOT A WALK. This case is the economy fix and its proof: the list is
  # empty, so before the direct read the check refused ("there is no tag and no published payload carries
  # version ...") on a release that is published; after it, one request answers and it passes.
  mkstub '[]' '' '{"draft":false,"assets":[{"name":"lucid-android-v1.10.2-release.apk"}]}'
  rc=$(PATH="$STUB:$PATH" judge "1.10.2" "lucid-android-v1.10.2" "x/y" lucid >/tmp/vhr.out 2>&1; echo $?)
  [ "$rc" = "0" ] || { echo "selftest FAILED: a published tag read directly did not pass (rc=$rc): $(tail -2 /tmp/vhr.out | tr '\n' ' ')"; failed=$((failed+1)); }
  rc=$(PATH="$STUB:$PATH" judge "" lucid-android-v1.9.97 x/y lucid >/tmp/vhr.out 2>&1; echo $?)
  st_case "a run with no version is COULD NOT LOOK" 3 "$rc" 'no version was given, so nothing was compared'
  printf '#!/usr/bin/env bash\necho "not json at all"\n' > "$STUB/gh"; chmod +x "$STUB/gh"
  rc=$(PATH="$STUB:$PATH" judge 1.9.97 lucid-android-v1.9.97 x/y lucid >/tmp/vhr.out 2>&1; echo $?)
  st_case "a release list that is not JSON is COULD NOT LOOK" 3 "$rc" 'did not come back as JSON'
  mkstub '[{"tag_name":"lucid-android-v1.9.97","draft":false,"assets":[{"name":"LUCID-1.9.97-release.apk"}]},{"tag_name":"lucid-payload-v999","draft":false,"body":"Payload for LUCID without a version line","assets":[]}]' '' ''
  rc=$(run 1.9.97 lucid-android-v1.9.97 x/y)
  st_case "a payload record with no version outside the set refuses" 1 "$rc" 'name no version in their record and are not among the ones that predate the convention'
  mkstub '[{"tag_name":"lucid-android-v1.9.97","draft":false,"assets":[{"name":"LUCID-1.9.97-release.apk"}]},{"tag_name":"lucid-payload-v62","draft":false,"body":"Payload for LUCID 1.9.97","assets":[]}]' '' ''
  rc=$(run 1.9.97 lucid-android-v1.9.97 x/y)
  st_case "a set member that now names a version is a stale list" 1 "$rc" 'the list of payload releases that predate the version convention is stale'
  mkstub '[{"tag_name":"lucid-android-v1.9.97","draft":false,"assets":[{"name":"LUCID-1.9.97-release.apk"}]},{"tag_name":"lucid-android-v1.9.99","draft":true,"assets":[{"name":"LUCID-1.9.99-release.apk"}]}]' '' ''
  rc=$(run 1.9.99 lucid-android-v1.9.99 x/y)
  st_case "a draft-only release refuses and says it is a draft" 1 "$rc" 'exists only as a draft, so'
  rc=$(run 1.8.1 lucid-android-v1.8.1 x/y)
  st_case "a version with no release and no payload names both halves" 1 "$rc" 'and no published payload carries version'
  st_case "a published release with an APK passes" 0 "$(run 1.9.97 lucid-android-v1.9.97 x/y)" 'PASS'

  # 10 December: a payload at the version is a published build at that version (main's ruling), and the
  # per-platform line is printed either way so the missing APK is a stated fact rather than silence.
  # The fixture is the tag this repository actually publishes, not the tag the pattern happens to expect.
  # It was written as lucid-payload-v883 - a spelling that no longer exists - so the check was proven
  # against a release list it could never see, and it refused a deploy on 11 December while
  # lucide-payload-v883 sat published with 1.10.10 in its manifest. Both spellings are cases now.
  mkstub '[{"tag_name":"lucide-payload-v883","draft":false,"body":"Payload for lucid 1.10.10, packed from lucid-web in this repo.","assets":[{"name":"lucid-payload-manifest.json","url":"https://api/x"},{"name":"lucide-payload-v883-desktop.tar.gz"}]},{"tag_name":"lucid-android-v1.10.7","draft":false,"assets":[{"name":"LUCID-1.10.7-release.apk"}]}]' '{"version":"1.10.10","product":"lucid"}' '[{"name":"lucid-payload-manifest.json","url":"https://api/x"}]'
  rc=$(run 1.10.10 lucid-android-v1.10.10 x/y); [ "$rc" = 1 ] || { echo "FAIL a payload with no Android release behind it must refuse -> $rc $(cat /tmp/vhr.out)"; failed=$((failed+1)); }
  grep -q 'a payload is published carrying version 1.10.10, but there is no lucid-android-v1.10.10 with an APK' /tmp/vhr.out || { echo "FAIL the refusal names the payload it found and the release it could not (got: $(tail -1 /tmp/vhr.out))"; failed=$((failed+1)); }
  # and the older spelling still reads, so fixing the drift did not trade one blind spot for another
  mkstub '[{"tag_name":"lucid-payload-v883","draft":false,"body":"Payload for lucid 1.10.10, packed from lucid-web in this repo.","assets":[{"name":"lucid-payload-manifest.json","url":"https://api/x"}]}]' '{"version":"1.10.10","product":"lucid"}' '[{"name":"lucid-payload-manifest.json","url":"https://api/x"}]'
  rc=$(run 1.10.10 lucid-android-v1.10.10 x/y); [ "$rc" = 1 ] || { echo "FAIL the older spelling case must still refuse for want of an Android release -> $rc $(cat /tmp/vhr.out)"; failed=$((failed+1)); }
  grep -q 'version 1.10.10: payload yes, android no' /tmp/vhr.out || { echo "FAIL the older lucid-payload-v tag spelling is still read (got: $(grep '^version' /tmp/vhr.out))"; failed=$((failed+1)); }
  # Both families in one list, with the newer build under the newer spelling: a version sort over the tag
  # text reads the old family last and misses it. The publish time decides.
  mkstub '[{"tag_name":"lucid-payload-v789","draft":false,"published_at":"2026-12-09T10:00:00Z","body":"Payload for lucid 1.10.9, packed from lucid-web in this repo.","assets":[{"name":"lucid-payload-manifest.json","url":"https://api/x"}]},{"tag_name":"lucide-payload-v883","draft":false,"published_at":"2026-12-10T16:00:00Z","body":"Payload for lucid 1.10.10, packed from lucid-web in this repo.","assets":[{"name":"lucid-payload-manifest.json","url":"https://api/x"}]}]' '{"version":"1.10.10","product":"lucid"}' '[{"name":"lucid-payload-manifest.json","url":"https://api/x"}]'
  rc=$(run 1.10.10 lucid-android-v1.10.10 x/y); [ "$rc" = 1 ] || { echo "FAIL with both tag families present and no Android release the answer is a refusal -> $rc $(cat /tmp/vhr.out)"; failed=$((failed+1)); }
  grep -q 'version 1.10.10: payload yes, android no, windows no' /tmp/vhr.out || { echo "FAIL the pass names which platforms have a build and which do not (got: $(grep '^version' /tmp/vhr.out))"; failed=$((failed+1)); }
  # A payload tag whose suffix is a commit, not a counter. The pattern used to require a digit straight
  # after the v, so forge-payload-vab8b440-aa674720 was invisible to it and a version FORGE had shipped
  # read as having no build behind it at all.
  mkstub '[{"tag_name":"forge-payload-vab8b440-aa674720","draft":false,"body":"Payload for forge 1.0.27, packed from forge-web in this repo.","assets":[{"name":"forge-payload-manifest.json","url":"https://api/x"}]}]' '{"version":"1.0.27","product":"forge"}' '[{"name":"forge-payload-manifest.json","url":"https://api/x"}]'
  rc=$(runp 1.0.27 forge-desktop-v1.0.27 x/y forge); [ "$rc" = 1 ] || { echo "FAIL a payload tag with a commit suffix refuses for want of an Android release -> $rc $(cat /tmp/vhr.out)"; failed=$((failed+1)); }
  grep -q 'version 1.0.27: payload yes, android no' /tmp/vhr.out || { echo "FAIL a payload tag with a commit suffix is still read (got: $(grep '^version' /tmp/vhr.out))"; failed=$((failed+1)); }
  # Order is not part of the question, and neither is age: seven published payloads, the one carrying the
  # version oldest by publish time, and the answer comes from the records rather than from a walk that
  # could stop early.
  mkstub '[{"tag_name":"lucid-payload-v100","draft":false,"published_at":"2026-12-01T00:00:00Z","body":"Payload for lucid 1.10.10, packed from lucid-web in this repo."},{"tag_name":"lucid-payload-v101","draft":false,"published_at":"2026-12-02T00:00:00Z","body":"Payload for lucid 1.10.11, packed from lucid-web in this repo."},{"tag_name":"lucid-payload-v102","draft":false,"published_at":"2026-12-03T00:00:00Z","body":"Payload for lucid 1.10.12, packed from lucid-web in this repo."},{"tag_name":"lucid-payload-v103","draft":false,"published_at":"2026-12-04T00:00:00Z","body":"Payload for lucid 1.10.13, packed from lucid-web in this repo."},{"tag_name":"lucid-payload-v104","draft":false,"published_at":"2026-12-05T00:00:00Z","body":"Payload for lucid 1.10.14, packed from lucid-web in this repo."},{"tag_name":"lucid-payload-v105","draft":false,"published_at":"2026-12-06T00:00:00Z","body":"Payload for lucid 1.10.15, packed from lucid-web in this repo."},{"tag_name":"lucid-payload-v106","draft":false,"published_at":"2026-12-07T00:00:00Z","body":"Payload for lucid 1.10.16, packed from lucid-web in this repo."}]' '' '' ''
  rc=$(run 1.10.10 lucid-android-v1.10.10 x/y); [ "$rc" = 1 ] || { echo "FAIL a payload carrying the version is found however old it is, and alone it refuses -> $rc $(cat /tmp/vhr.out)"; failed=$((failed+1)); }
  grep -q 'version 1.10.10: payload yes, android no' /tmp/vhr.out || { echo "FAIL the payload carrying the version is found however old it is (got: $(grep '^version' /tmp/vhr.out))"; failed=$((failed+1)); }
  mkstub '[{"tag_name":"lucid-payload-v882","draft":false,"body":"Payload for lucid 1.10.9, packed from lucid-web in this repo.","assets":[{"name":"lucid-payload-manifest.json","url":"https://api/x"}]}]' '{"version":"1.10.9","product":"lucid"}' '[{"name":"lucid-payload-manifest.json","url":"https://api/x"}]'
  rc=$(run 1.10.10 lucid-android-v1.10.10 x/y); [ "$rc" = 1 ] || { echo "FAIL a payload at a different version is not a pass -> $rc"; failed=$((failed+1)); }
  grep -q 'version 1.10.10: payload no, android no, windows no' /tmp/vhr.out || { echo "FAIL the refusal names all three platforms as absent (got: $(grep '^version' /tmp/vhr.out))"; failed=$((failed+1)); }
  # Three outcomes for a record that names no version, and the list is the only excuse. lucide-payload-v839
  # is in the list; lucid-payload-v880 is not.
  mkstub '[{"tag_name":"lucide-payload-v839","draft":false,"body":"Payload for lucid, packed from lucid-web in this repo."}]' '' ''
  # A record that names no version is a gap, not a stop. With nothing else measurable the answer is a
  # measured refusal that names the gap - not exit 3, which used to stop every web deploy dead while the
  # thirteen legacy records stayed unreadable.
  rc=$(run 1.10.10 lucid-android-v1.10.10 x/y); [ "$rc" = 1 ] || { echo "FAIL a listed record that names no version must not block, and with nothing else measurable it refuses -> $rc $(cat /tmp/vhr.out)"; failed=$((failed+1)); }
  grep -q 'NOT MEASURED: 1 published lucid payload releases predate the version' /tmp/vhr.out || { echo "FAIL the gap is named with its count (got: $(tail -1 /tmp/vhr.out))"; failed=$((failed+1)); }
  [ $failed -eq 0 ] && echo "PASS self-test: a listed record with no version is a measured refusal that names the gap"
  # And the case that matters: the same gap, with a measurable build behind the version, must PASS.
  mkstub '[{"tag_name":"lucide-payload-v839","draft":false,"body":"Payload for lucid, packed from lucid-web in this repo."},{"tag_name":"lucid-android-v1.10.10","draft":false,"assets":[{"name":"Lucid-1.10.10.apk"}]}]' '' ''
  rc=$(run 1.10.10 lucid-android-v1.10.10 x/y); [ "$rc" = 0 ] || { echo "FAIL a payload plus a published Android release must pass -> $rc $(cat /tmp/vhr.out)"; failed=$((failed+1)); }
  grep -q 'NOT MEASURED: 1 published lucid payload releases' /tmp/vhr.out || { echo "FAIL the pass still says what it could not measure (got: $(tail -1 /tmp/vhr.out))"; failed=$((failed+1)); }
  [ $failed -eq 0 ] && echo "PASS self-test: the same gap with a published Android build behind the version passes and still says what it could not measure"
  mkstub '[{"tag_name":"lucid-payload-v880","draft":false,"body":"Payload for lucid, packed from lucid-web in this repo."}]' '' ''
  rc=$(run 1.10.10 lucid-android-v1.10.10 x/y); [ "$rc" = 1 ] || { echo "FAIL a record outside the list that names no version is a red -> $rc $(cat /tmp/vhr.out)"; failed=$((failed+1)); }
  grep -q 'not among the ones that predate the convention: lucid-payload-v880' /tmp/vhr.out || { echo "FAIL the red names the tag that should have carried a version (got: $(tail -1 /tmp/vhr.out))"; failed=$((failed+1)); }
  mkstub '[{"tag_name":"lucide-payload-v839","draft":false,"body":"Payload for lucid 1.10.10, packed from lucid-web in this repo."}]' '' ''
  rc=$(run 1.10.10 lucid-android-v1.10.10 x/y); [ "$rc" = 1 ] || { echo "FAIL a listed record that now names a version is a stale-list red -> $rc $(cat /tmp/vhr.out)"; failed=$((failed+1)); }
  grep -q 'stale: these now name a version' /tmp/vhr.out || { echo "FAIL the stale red says the list must shrink (got: $(tail -1 /tmp/vhr.out))"; failed=$((failed+1)); }
  mkstub '[{"tag_name":"lucid-desktop-v1.10.10","draft":false,"assets":[{"name":"LUCID-Setup-1.10.10.exe"}]}]' '' ''
  rc=$(run 1.10.10 lucid-android-v1.10.10 x/y); [ "$rc" = 1 ] || { echo "FAIL a windows release alone is not a pass -> $rc"; failed=$((failed+1)); }
  grep -q 'version 1.10.10: payload no, android no, windows yes' /tmp/vhr.out || { echo "FAIL the line reports windows separately (got: $(grep '^version' /tmp/vhr.out))"; failed=$((failed+1)); }
  rm -rf "$STUB"
  if [ $failed -gt 0 ]; then echo "selftest FAILED: $failed case(s)"; exit 1; fi
  echo "selftest passed: a published Android release passes, a payload without one refuses and names both halves, a commit-suffixed payload tag is read, the version is read from the release record however old the payload is, a listed record with no version is named and does not block, an unlisted one is a red naming its tag, a listed record that now names a version is a stale-list red, draft-only and absent refuse and name the newest published release, an unreadable list is COULD-NOT-LOOK, and a published tag is answered by one request instead of a walk of the whole list"
  exit 0
fi

judge "$VERSION" "$TAG" "$REPO" "$PRODUCT"
