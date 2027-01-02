#!/usr/bin/env bash
# Publish a draft release ONLY when every leg's artifact is in it and every artifact's identity file
# names the version and the build this release claims.
#
# Why this is a script and not a step inside each lane: publishing is not a step, it is a permission, and
# until now every leg held it. The first leg to finish its own wait published the release, so a release
# could go public while another platform's asset was missing or, worse, while the asset present was built
# from a different tree. LUCID 1.10.72 went public from two separate legs on 17 December; the 1.10.5 shape
# on 10 December published a release carrying dmgs only, and Windows kept serving 1.9.97 for a day.
#
# This script is the single holder of that permission. It asserts, in this order, and refuses at the first
# thing that is not true:
#   1. the tag exists and is still a draft          (a published release is not ours to touch)
#   2. every expected container has an asset        (named in the refusal, in the caller's words)
#   3. every container's build-identity file exists (no identity, no publish)
#   4. its version is this release's version
#   5. its container is the container it sits under
#   6. every container names the same build and the same source commit
# Only then does it set draft=false. Every refusal leaves the release a draft, which is the safe
# direction: a draft is invisible, a half-served release is not.
#
# Usage:
#   publish-gate.sh --tag TAG --version V --expect FILE [--apply] [--json]
# --expect is a JSON array: [{"container":"windows","asset":"LUCID.Setup.1.10.73.exe",
#                             "identity":"build-identity-win.json"}, ...]
# Without --apply it measures and prints the verdict; nothing is published. With --apply it publishes only
# on a pass. Both endings print one line per container and a final verdict line.
#
# WHICH CONTRACT THIS FILE SERVES, said here so the next person does not bend the other one. This gate is for
# the families whose lanes write build-identity-<container>.json and whose caller can name each container's
# exact asset: it asserts identity, not just presence, and it needs an expectations file written by a caller
# that runs after every leg. It is NOT the fleet's publisher. tools/release/publish-platforms.sh is, and it is
# the one to reach for first: it takes the tag positionally, reads the platforms and file suffixes the family
# declares in tools/release/products.json, checks that each platform's files carry bytes, and carries the
# version-forward guard. On 2026-12-18 CORTEX desktop was moved from here to that script: no CORTEX desk leg
# writes an identity file, and cortex-desk-publish.yml passed three positional arguments to a gate that takes
# --tag/--version/--expect, so the call exited 64 every time and that family's desktop had never been published.
# If a family has no identity files, it belongs on publish-platforms.sh, not here.
set -u
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of gh jq python3 without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted here, once,
# and its absence is could-not-run.
command -v gh >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no gh on this machine, so nothing was proved here"; exit 3; }
command -v jq >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no jq on this machine, so nothing was proved here"; exit 3; }
command -v python3 >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no python3 on this machine, so nothing was proved here"; exit 3; }
command -v node >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no node on this machine, so the sentence this gate writes about platforms was not built and nothing is published"; exit 3; }

TAG=""; VERSION=""; EXPECT=""; APPLY=0; JSON=0; MAC_RUN=""
while [ $# -gt 0 ]; do
  case "$1" in
    --tag) TAG="$2"; shift 2;;
    --version) VERSION="$2"; shift 2;;
    --expect) EXPECT="$2"; shift 2;;
    --apply) APPLY=1; shift;;
    --json) JSON=1; shift;;
    # THE ONE NARROW EXCEPTION TO "EVERY LEG OR NOTHING", AND WHAT IT HAS TO BE TRUE OF.
    # a hosted macOS runner is sometimes not acquired on this public repository - measured 2026-12-23: 8 mac jobs
    # built and 5 refused in the week from 16 Dec, about one in three, intermittent. Shipping
    # Windows and Linux while mac waits behind a surface nobody can build is worth more than holding them, so a
    # mac container may be absent - but only on evidence, never on a caller's say-so:
    #   * it must be a mac container, and mac only. Windows, Linux or Android missing is a hard refusal, always;
    #   * the leg's own record must say its runner was never acquired. A leg that RAN and failed is a defect in
    #     the app or the build, and a runner that was never acquired excuses nothing about a leg that ran.
    # The run id is the cut's own run, and this reads its jobs and their annotations rather than trusting the
    # dispatch to describe itself.
    --mac-not-acquired) MAC_RUN="$2"; shift 2;;
    # THE SECOND NARROW EXCEPTION, AND WHY IT IS NARROWER THAN IT LOOKS. A mac leg that RAN and was cancelled is a
    # different fact from one that never got a runner, and --mac-not-acquired may not describe it: that flag's own
    # sentence says "a runner that was never acquired excuses nothing about a leg that ran". Measured 2026-12-27: LUCID
    # 1.10.179's mac leg started 08:32:15Z and was cancelled at 08:47:16Z, and its log endpoint answered BlobNotFound, so
    # the record could not say why. A cancellation on its own proves nothing about the app - it could be the fleet, or it
    # could be the app hanging - so this excuses it only with a second record: the same product's mac leg COMPLETING
    # successfully on a recent run, named by the caller and then verified here. Both run ids are read; neither is trusted.
    --mac-cancelled) MAC_CANCELLED="$2"; shift 2;;
    --mac-prior-success) MAC_PRIOR="$2"; shift 2;;
    *) echo "publish-gate: unknown argument $1" >&2; exit 64;;
  esac
done
[ -n "$TAG" ] && [ -n "$VERSION" ] && [ -n "$EXPECT" ] || { echo "publish-gate: --tag, --version and --expect are required" >&2; exit 64; }
[ -f "$EXPECT" ] || { echo "publish-gate: no expectations file at $EXPECT" >&2; exit 64; }

WORK=$(mktemp -d); trap 'rm -rf "$WORK"' EXIT
fail() { echo "REFUSED: $*"; echo "VERDICT: draft left as it is, nothing published"; exit 1; }
cant() { echo "COULD-NOT-RUN: $*"; echo "VERDICT: draft left as it is, nothing published"; exit 3; }

# WHETHER THESE PLATFORMS MUST SHIP TOGETHER IS DATA, NOT A WORKFLOW'S OPINION. products.json says it per tag
# family, and a family declared "together" is refused unless the assertions cover every platform that family
# declares. Without that a caller can assert two legs of a four-leg family and the gate would publish the two -
# the shape that put 1.10.66 live with mac and windows and no linux.
PRODUCTS="$(dirname "$0")/products.json"
FAMILY="${TAG%%-v*}"
MODE=""; DECLARED=""
if [ -f "$PRODUCTS" ]; then
  FAM=$(python3 "$(dirname "$0")/publish-gate-family.py" "$PRODUCTS" "$FAMILY" 2>/dev/null)
  case "$FAM" in
    ""|undeclared) cant "$FAMILY is not declared in products.json's release_platforms, so which platforms this release must carry cannot be read. A missing declaration is not a licence to guess, and it is not a broken release either." ;;
  esac
  MODE=${FAM%% *}; DECLARED=${FAM#* }
  if [ "$MODE" = "together" ] && [ -n "$DECLARED" ]; then
    HAVE=$(jq -r '.[].container' "$EXPECT" | sort -u)
    for want in $DECLARED; do
      printf '%s\n' "$HAVE" | grep -qx "$want" || fail "$FAMILY ships every platform together, and this release asserts only: $(printf '%s ' $HAVE). $want is missing from the assertions, so publishing now would serve a version of this product that does not exist on $want."
    done
    echo "family $FAMILY ships together: every declared platform ($DECLARED) is being asserted"
  else
    echo "family $FAMILY ships alone: no platform is required beside the ones asserted"
  fi
fi

# 1. the release, and whether it is still ours to publish
gh release view "$TAG" --json isDraft,assets,tagName > "$WORK/release.json" 2>"$WORK/view.err" \
  || cant "the tag $TAG could not be read: $(tr -d '\n' < "$WORK/view.err")"
# `// ""` would read a published release's false as empty and turn it into "cannot tell", so the flag is
# stringified instead of defaulted: false is a value, not an absence.
IS_DRAFT=$(jq -r '.isDraft | tostring' "$WORK/release.json" 2>/dev/null)
# An unreadable flag is not a public release. Reporting it as one would be the gate inventing the most
# comfortable reason to stop, which is the shape of every refusal that later turns out to be a measurement
# failure: the run says "already public" and nobody looks again.
case "$IS_DRAFT" in
  true) ;;
  false) fail "$TAG is already public. A published release may be in someone's hands; this gate does not touch one.";;
  *) cant "$TAG answered without an isDraft flag, so this gate cannot tell a draft from a published release.";;
esac
jq -r '.assets[].name' "$WORK/release.json" | sort > "$WORK/assets.txt"

N=$(jq 'length' "$EXPECT")
# Empty unless a mac container was excused above; it is what the body note and the last line read.
MAC_MISSING=""
i=0; BAD=0; IDENT_VERSION=""; IDENT_BUILD=""; IDENT_COMMIT=""
# IS THERE A RECORD THAT THE MAC LEG WAS NEVER GIVEN A RUNNER? 0 when the run's own mac job says so, 1 when the
# record says something else, 3 when the record could not be read. The distinction matters: "not acquired" is a
# fact about the account's runner pool, and "ran and failed" is a fact about the build - only the first may be
# excused by a runner the job never got.
mac_never_acquired() {
  local run="$1" jobs why notes jid ann found=1
  jobs=$(gh api "repos/${REPO:-aethongroup/aethon-desktop}/actions/runs/$run/jobs" --paginate 2>/dev/null) || return 3
  [ -n "$jobs" ] || return 3
  # WHAT THE RECORD ACTUALLY SAYS, measured 2026-12-23 on run 51282636928: a mac job that never got a runner
  # reads conclusion "cancelled" with a started_at, because GitHub stamps started_at when the job starts WAITING
  # for a runner, not when one takes it. The first version of this function required started_at to be null and
  # refused a real never-acquired leg as "ran and did not succeed" - the gate was right to be suspicious of a
  # number it could not explain. The proof is the annotation, and the conclusion is what separates a leg that
  # never ran from one that did.
  why=$(printf '%s' "$jobs" | jq -r '.jobs[] | select(.name|test("mac";"i")) | [.name, (.conclusion // .status)] | join("|")' 2>/dev/null) || return 3
  # THE RECORD WAS READ AND CARRIES NO MAC JOB AT ALL, WHICH IS A DIFFERENT FACT FROM AN UNREADABLE RECORD. A cut
  # dispatched for windows and linux only has no mac leg to excuse, and answering 3 here made that a measurement
  # failure ("the record could not be read") when it is a decision the caller made. 2 says so, and the caller
  # refuses it in those words: a platform that was never built cannot be declared absent as though a runner had
  # been refused. Dispatched-and-no-runner is a reason; never-dispatched is a hole.
  [ -n "$why" ] || return 2
  # a mac job that FAILED is a defect in the build; one that was skipped is not evidence either way
  if printf '%s\n' "$why" | grep -q '|failure$'; then return 1; fi
  # and at least one mac job must carry the runner-acquisition annotation, which is the only thing that says why
  notes=$(gh api "repos/${REPO:-aethongroup/aethon-desktop}/actions/runs/$run/jobs" --paginate \
    --jq '.jobs[] | select(.name|test("mac";"i")) | select(.conclusion != "skipped") | .id' 2>/dev/null) || return 3
  [ -n "$notes" ] || return 3
  for jid in $notes; do
    ann=$(gh api "repos/${REPO:-aethongroup/aethon-desktop}/check-runs/$jid/annotations" --jq '.[].message' 2>/dev/null) || continue
    case "$ann" in *"not acquired by Runner"*) found=0 ;; esac
  done
  return $found
}

mac_jobs_of() {  # mac_jobs_of <run-id>; prints the run's jobs json, or exits 3 when the record cannot be read
  gh api "repos/${REPO:-aethongroup/aethon-desktop}/actions/runs/$1/jobs" --paginate 2>/dev/null
}

# mac_cancelled_evidenced <cancelled-run> <prior-success-run>
#   0  the cancelled run's mac leg was cancelled (not failed) AND the prior run's mac leg succeeded - declared absent
#   1  refused: the mac leg failed, or no mac leg was cancelled, or the prior run carries no successful mac leg
#   3  could not read one of the two records, so nothing was measured
mac_cancelled_evidenced() {
  cur=$(mac_jobs_of "$1") || return 3
  [ -n "$cur" ] || return 3
  printf '%s' "$cur" | jq -e '[.jobs[]|select(.name|test("mac";"i"))|select(.conclusion=="failure")]|length>0' >/dev/null 2>&1 && return 1
  printf '%s' "$cur" | jq -e '[.jobs[]|select(.name|test("mac";"i"))|select(.conclusion=="cancelled")]|length>0' >/dev/null 2>&1 || return 1
  [ -n "${2:-}" ] || return 1
  pri=$(mac_jobs_of "$2") || return 3
  [ -n "$pri" ] || return 3
  printf '%s' "$pri" | jq -e '[.jobs[]|select(.name|test("mac";"i"))|select(.conclusion=="success")]|length>0' >/dev/null 2>&1 || return 1
  return 0
}

while [ "$i" -lt "$N" ]; do
  C=$(jq -r ".[$i].container" "$EXPECT")
  A=$(jq -r ".[$i].asset" "$EXPECT")
  I=$(jq -r ".[$i].identity" "$EXPECT")
  i=$((i+1))

  # 2. the artifact itself
  if ! grep -qxF "$A" "$WORK/assets.txt"; then
    case "$C" in
      mac*)
        if [ -z "$MAC_RUN" ] && [ -n "${MAC_CANCELLED:-}" ]; then
          mac_cancelled_evidenced "$MAC_CANCELLED" "${MAC_PRIOR:-}"; _mc_rc=$?
          case "$_mc_rc" in
            0) _times=$(mac_jobs_of "$MAC_CANCELLED" | jq -r '[.jobs[]|select(.name|test("mac";"i"))|select(.conclusion=="cancelled")][0] | "started \(.started_at // "unknown") and cancelled \(.completed_at // "unknown")"' 2>/dev/null)
               echo "$C: NOT CARRIED - $TAG carries no $A. Run $MAC_CANCELLED's mac leg was cancelled ($_times), and run $MAC_PRIOR's mac leg COMPLETED successfully, so the app is proved on mac by that run and this absence is fleet-side. Declared absent, named here and in the release body."
               MAC_MISSING="$MAC_MISSING $C"; continue ;;
            1) echo "$C: NO ARTIFACT - $TAG carries no asset named $A, and the record does not excuse it: either run $MAC_CANCELLED's mac leg failed rather than being cancelled, or run ${MAC_PRIOR:-none} carries no successful mac leg. A cancellation with nothing to compare it to is not evidence that the app works on mac."
               BAD=$((BAD+1)); continue ;;
            *) echo "$C: NO ARTIFACT - $TAG carries no asset named $A, and one of the two mac records could not be read, so whether this leg is excused was not measured."
               BAD=$((BAD+1)); continue ;;
          esac
        fi
        if [ -z "$MAC_RUN" ]; then
          echo "$C: NO ARTIFACT - $TAG carries no asset named $A, and this run was not told which leg record to check. A mac container may be absent only on the record that its runner was never acquired (--mac-not-acquired RUN_ID) or on a cancellation with a successful mac leg beside it (--mac-cancelled RUN_ID --mac-prior-success RUN_ID); without one of those this is the same refusal as any other missing leg."
          BAD=$((BAD+1)); continue
        fi
        mac_never_acquired "$MAC_RUN"; _mac_rc=$?
        case "$_mac_rc" in
          0) echo "$C: NOT CARRIED - $TAG carries no $A, and run $MAC_RUN's own record says its mac leg was never given a runner (\"not acquired by Runner of type hosted\"). That is a hosted runner this run never got, not a defect in this build; the release publishes and its body says mac is not carried."
             MAC_MISSING="$MAC_MISSING $C"; continue ;;
          1) echo "$C: NO ARTIFACT - $TAG carries no asset named $A, and run $MAC_RUN's mac leg RAN and did not succeed. A leg that ran and failed is a defect in the build, and no runner limit excuses it."
             BAD=$((BAD+1)); continue ;;
          2) echo "$C: NO ARTIFACT - $TAG carries no asset named $A, and run $MAC_RUN's record carries no mac job at all: this cut was not dispatched for mac. A platform that was never built cannot be declared absent as if a runner had been refused, so the exception does not apply here. Dispatch mac, or publish a cut whose platform set never claimed it."
             BAD=$((BAD+1)); continue ;;
          *) echo "$C: NO ARTIFACT - $TAG carries no asset named $A, and run $MAC_RUN's record could not be read, so whether mac was ever given a runner is not measured."
             BAD=$((BAD+1)); continue ;;
        esac ;;
      *)
        echo "$C: NO ARTIFACT - $TAG carries no asset named $A"
        BAD=$((BAD+1)); continue ;;
    esac
  fi

  # 3. its identity file, downloaded from the release rather than read from the build that made it
  if ! grep -qxF "$I" "$WORK/assets.txt"; then
    echo "$C: NO IDENTITY - $TAG carries no $I, so $A does not say which tree it came from"
    BAD=$((BAD+1)); continue
  fi
  rm -rf "$WORK/$C"; mkdir -p "$WORK/$C"
  gh release download "$TAG" --pattern "$I" --dir "$WORK/$C" >/dev/null 2>&1 \
    || cant "$C: $I is listed on $TAG but could not be downloaded"
  F="$WORK/$C/$I"
  [ -s "$F" ] || cant "$C: $I downloaded empty"
  jq -e . "$F" >/dev/null 2>&1 || fail "$C: $I is not JSON, so the artifact carries no readable identity"

  IV=$(jq -r '.version // ""' "$F")
  IC=$(jq -r '.container // ""' "$F")
  IB=$(jq -r '.build // ""' "$F")
  IS=$(jq -r '.source_commit // ""' "$F")

  # 4. the version it names is the version this release publishes under
  [ "$IV" = "$VERSION" ] || { echo "$C: WRONG VERSION - $I says version '$IV', the release is $VERSION"; BAD=$((BAD+1)); continue; }
  # 5. the container it names is the container it sits under
  ICW=$(jq -r ".[$((i-1))].identity_container // .[$((i-1))].container" "$EXPECT")
  [ -z "$IC" ] || [ "$IC" = "$ICW" ] || { echo "$C: WRONG CONTAINER - $I says container '$IC', this leg is '$ICW'"; BAD=$((BAD+1)); continue; }
  # 6. and one build, one source commit, across every leg
  [ -n "$IB" ] || { echo "$C: NO BUILD - $I names no build"; BAD=$((BAD+1)); continue; }
  [ -n "$IS" ] || { echo "$C: NO SOURCE - $I names no source commit"; BAD=$((BAD+1)); continue; }
  if [ -z "$IDENT_BUILD" ]; then IDENT_VERSION="$IV"; IDENT_BUILD="$IB"; IDENT_COMMIT="$IS"
  else
    [ "$IB" = "$IDENT_BUILD" ] || { echo "$C: DIFFERENT BUILD - $I names $IB, another leg names $IDENT_BUILD"; BAD=$((BAD+1)); continue; }
    [ "$IS" = "$IDENT_COMMIT" ] || { echo "$C: DIFFERENT SOURCE - $I names $IS, another leg names $IDENT_COMMIT"; BAD=$((BAD+1)); continue; }
  fi
  # A web container's asset is not installable just because it is present. A zip whose tree is rooted one
  # directory down serves nothing, and on 17 December forge web published exactly that: version.json and
  # index.html both under public/, so the feed's reader found no version.json at the root, refused the
  # release, and the row stayed on the previous one. The refusal was right and the release was wrong. So a
  # web payload is opened here, before it can be made public, and asserted twice: the file the host serves
  # (index.html) and the file that says what it is (version.json) must both be at the root, and version.json
  # must name this release's product, version and build.
  # AN EXPECTATION WITH NO PAYLOAD FIELD IS NOT "NOT A WEB PAYLOAD": the empty answer skipped the web checks in
  # silence. It is named instead.
  _payload=$(jq -r ".[$((i-1))].payload // empty" "$EXPECT" 2>/dev/null || true)
  [ -n "$_payload" ] || { echo "FAIL: expectation row $i carries no payload field, so whether it is a web payload was not measured"; exit 1; }
  if [ "$_payload" = "web" ]; then
    PROD=$(jq -r ".[$((i-1))].product // empty" "$EXPECT")
    rm -rf "$WORK/$C/payload"; mkdir -p "$WORK/$C/payload"
    gh release download "$TAG" --pattern "$A" --dir "$WORK/$C/payload" >/dev/null 2>&1 \
      || cant "$C: $A is listed on $TAG but could not be downloaded"
    PV=$(python3 "$(dirname "$0")/publish-gate-payload.py" "$WORK/$C/payload/$A" "$VERSION" "$PROD" "$IB" 2>&1)
    case "$PV" in
      ok*) : ;;
      *) echo "$C: NOT SERVABLE - $A: $PV"; BAD=$((BAD+1)); continue;;
    esac
  fi
  echo "$C: ok - $A, $I names $IV $IB $IS"
done

[ "$BAD" -eq 0 ] || fail "$BAD of $N containers did not hold. A release published now would serve those routes from whatever was there before."

echo "ALL $N CONTAINERS HOLD: $VERSION build $IDENT_BUILD from $IDENT_COMMIT"

# THE WORD A CUT CONCLUDES WITH, WHEN THE PRODUCT IS NOT WHOLE. A release that says "published" while two of a
# product's four declared platforms are not in it is a release with a hole, and this project spent 2027-01-02 finding
# that out three products at a time: lucid 1.10.189 on windows and linux against 1.10.188 on mac, ident 2.2.102 against
# 2.2.81 on mac and 2.2.101 on android, the room 1.5.358 on android against 1.5.354 on desktop. Each was correct family
# by family, because this gate asks about ONE family and the number that lags is the number ACROSS families.
#
# So the gate says the product's number as well as the family's. The declared set comes from platforms.policy.json (the
# product's own list) and the carried set from the containers this run is actually publishing, with anything excused
# above removed - a platform the gate has just declared absent must not be counted as carried here.
#
# THE SENTENCE IS BUILT BY release-body.mjs AND WRITTEN BY THIS GATE, because it is only true at the moment the release
# becomes public: body-write time is before the legs have uploaded, and a body that says "1 of 4" and keeps saying it is
# confidently wrong rather than merely silent. An empty answer is the right one twice over - a single-platform product
# saying "1 of 1" is noise, and a release carrying every declared platform has nothing to confess.
PRODUCT_LINE=""; PRODUCT=""; DECLARED_PLATFORMS=""; CARRIED_PLATFORMS=""
DECL=$(python3 "$(dirname "$0")/platforms-declared.py" "$(dirname "$0")/platforms.policy.json" "$FAMILY" 2>"$WORK/decl.err")
case "$?" in
  0) PRODUCT=${DECL%% *}; DECLARED_PLATFORMS=${DECL#* } ;;
  *) cant "$(tr -d '\n' < "$WORK/decl.err")" ;;
esac
CARRIED_PLATFORMS=$(jq -r '.[].container' "$EXPECT" | sort -u | tr '\n' ' ')
for _excused in $MAC_MISSING; do
  CARRIED_PLATFORMS=$(printf '%s\n' $CARRIED_PLATFORMS | grep -vx "$_excused" | tr '\n' ' ')
done
PRODUCT_LINE=$(node "$(dirname "$0")/release-body.mjs" --platforms-line --product "$PRODUCT" \
  --declared "$DECLARED_PLATFORMS" --carried "$CARRIED_PLATFORMS" 2>"$WORK/pline.err") \
  || cant "the sentence about $PRODUCT's platforms could not be built ($(tr -d '\n' < "$WORK/pline.err")), so nothing is published"
if [ -n "$PRODUCT_LINE" ]; then
  echo "platforms: $PRODUCT declares ($(printf '%s' "$DECLARED_PLATFORMS" | tr -s ' ')) and this release does not carry all of them - the body will say which, in the product's own order"
else
  echo "platforms: $PRODUCT carries every platform it declares, or declares only one - the body says nothing extra"
fi

# 7. EVERY DESKTOP INSTALLER CARRIES THE UNBLOCK A PERSON RUNS. Every build here is unsigned, so on Windows,
# macOS and Linux the first thing the person meets is the operating system refusing the file - and until
# 2026-12-27 the only help was one sentence on the download page, for mac only, naming a shortcut Apple
# removed in macOS 15. The files are generated from the release's own version and asset names by
# tools/release/unblock.mjs and attached beside the installer; this refuses a release that does not carry
# them, because an unblock in a build artifact is a file nobody downloads.
if jq -r '.[].container' "$EXPECT" | grep -qE '^(win|mac|linux)'; then
  [ -f "$(dirname "$0")/unblock-gate.sh" ] || cant "tools/release/unblock-gate.sh is missing, so whether this release carries its unblock files was not measured"
  # THE TAG GOES WITH IT, because the product is the artifact's own fact: unblock-gate.sh reads it from the tag and
  # cross-checks it against the asset names, and refuses when they disagree. The expectations' product is passed too
  # and is now a cross-check rather than the only source - it was missing three times in one night and each time the
  # release did not publish.
  # THE FAMILIES ARE DECLARED, NOT STRIPPED. unblock-gate.sh drops one of these suffixes from the tag to find the
  # product; a list it invents for itself would cut "maktab-library" down to "maktab". The workflow that cuts the
  # release declares them (UNBLOCK_FAMILIES), and desktop is the family every desktop cut in this repository uses.
  bash "$(dirname "$0")/unblock-gate.sh" --expect "$EXPECT" --assets "$WORK/assets.txt" --tag "$TAG" \
    --families "${UNBLOCK_FAMILIES:-desktop}" \
    --product "$(jq -r '[.[] | .product // empty] | map(select(. != "")) | first // ""' "$EXPECT" 2>/dev/null)"
  _ub=$?
  case "$_ub" in
    0) : ;;
    1) fail "this release does not carry the unblock a person runs for one of its desktop installers. Refused before the flip, so the installer does not go out without it" ;;
    *) cant "whether this release carries its unblock files could not be measured (exit $_ub), so nothing is published" ;;
  esac
else
  echo "no desktop container in this release, so there is no unblock to require"
fi

# THE PLATFORM SET IS DERIVED HERE, BY THE ONE PARTY THAT HAS SEEN EVERY LEG. It is written after the assertions
# rather than before them, so it cannot describe a release that does not exist.
if [ "$APPLY" -eq 1 ]; then
  # THE BLOCK ON THE PAGE IS WRITTEN BY THE SCRIPT THAT DERIVES IT FROM THE ASSETS, NOT BY THIS ONE.
  # Until 2026-12-23 this wrote a prose line through publish-gate-body.py: "Platforms in this release: ... Missing:
  # none. All at V." Nothing reads that line. The platform-set check in publish-platforms.sh looks for
  # <!-- platform-set:start --> ... <!-- platform-set:end -->, so on run 51287929153 the gate wrote its sentence,
  # promote-release.sh asked publish-platforms.sh, that answered "its body carries no platform set at all", and
  # the release stayed a draft. The prose was also false: it said "Missing: none" on a release whose mac is not
  # carried, because it was written from the assertions rather than from the assets. annotate-platforms.sh reads
  # the assets, and it is the same reader publish-platforms.sh uses - one rule, one writer.
  bash "$(dirname "$0")/annotate-platforms.sh" "$TAG" ${GITHUB_REPOSITORY:+--repo "$GITHUB_REPOSITORY"} \
    || cant "the platform set could not be written onto $TAG, so nothing was published"
  echo "the platform set on $TAG is now written from the release's own assets"
  # AND THE BODY SAYS WHAT IS NOT IN IT, IN THE SENTENCE A READER LOOKS FOR. A release that publishes with a
  # platform absent and does not say so is the "looks like it works" page this project keeps paying for.
  if [ -n "$MAC_MISSING" ]; then
    gh release view "$TAG" --json body -q .body > "$WORK/body.txt" 2>/dev/null || : > "$WORK/body.txt"
    {
      echo ""
      # ONE LINE A READER CAN GREP, AND IT NAMES BOTH FACTS: THE REASON AND THE RUN IT HAPPENED ON. "mac is not
      # carried" alone is the sentence this project keeps paying for - true, and useless to whoever has to explain
      # the release later. The reason is quoted from the run's own annotation rather than asserted here.
      echo "**macOS: not built - no runner was available for this cut (run $MAC_RUN: \"The job was not acquired by Runner of type hosted even after multiple attempts\").** That is the hosted macOS runner not being acquired for this run, not a defect in this build. Windows and Linux are on this release; mac will follow when a runner can be acquired."
    } >> "$WORK/body.txt"
    gh release edit "$TAG" --notes-file "$WORK/body.txt" >/dev/null \
      || cant "$TAG's body could not be written with the mac note, so nothing was published"
    echo "the body now says mac is not carried, and why"
  fi
  # AND THE PRODUCT'S OWN NUMBER, WHEN IT IS NOT THE WHOLE PRODUCT. Written here rather than at body-write time because
  # this is the only moment it is true: every leg that is coming has come.
  if [ -n "$PRODUCT_LINE" ]; then
    gh release view "$TAG" --json body -q .body > "$WORK/body2.txt" 2>/dev/null || : > "$WORK/body2.txt"
    { echo ""; echo "$PRODUCT_LINE"; } >> "$WORK/body2.txt"
    gh release edit "$TAG" --notes-file "$WORK/body2.txt" >/dev/null \
      || cant "$TAG's body could not be written with the platforms sentence, so nothing was published"
    echo "the body now says which of $PRODUCT's declared platforms this release does not carry"
  fi
fi
if [ "$APPLY" -eq 0 ]; then echo "VERDICT: every check passed, nothing published (no --apply)"; exit 0; fi
# The flip goes through the version-forward guard rather than around it: publishing a tag older than the
# newest public release of its product stalls the downloads deploy, which is what cortex v5.87.3 did on
# 2026-12-18. A refusal leaves the release a draft, which is the safe side of every check in this file.
# THE DECLARATION GOES WITH IT. publish-platforms.sh publishes a release with a platform absent only when the
# caller names exactly that platform, and this gate is the caller's caller: it established on the record that
# mac was never given a runner, so it is the party that declares mac missing. Without this the platform-set
# check refuses the very gap the gate just measured and excused, which is what "WAITING: ... missing mac" was.
ALLOW=""
[ -n "$MAC_MISSING" ] && ALLOW="mac"
bash "$(dirname "$0")/promote-release.sh" "$TAG" ${ALLOW:+--allow-missing "$ALLOW"} || fail "the version-forward guard refused $TAG, or the release edit failed; $TAG is still a draft"
# Read the field with jq rather than gh's own --jq so the readback does not depend on the flag: this is
# the one check that decides whether the gate says PUBLISHED, and it must read the same way everywhere.
NOW=$(gh release view "$TAG" --json isDraft 2>/dev/null | jq -r '.isDraft | tostring' 2>/dev/null || echo unknown)
[ "$NOW" = "false" ] || fail "the edit returned but $TAG still reads isDraft=$NOW"
if [ -n "$MAC_MISSING" ]; then echo "PUBLISHED: $TAG is public with $((N)) containers asserted and mac NOT CARRIED (runner never acquired on run $MAC_RUN)"; else echo "PUBLISHED: $TAG is public with all $N containers asserted"; fi
# THE LAST LINE IS THE ONE PEOPLE QUOTE, so it carries the product's number as well as the family's when they differ.
if [ -n "$PRODUCT_LINE" ]; then echo "PLATFORMS: $PRODUCT is public on $(printf '%s' "$CARRIED_PLATFORMS" | tr -s ' ') of $(printf '%s' "$DECLARED_PLATFORMS" | tr -s ' ') - the body names the rest"; fi
