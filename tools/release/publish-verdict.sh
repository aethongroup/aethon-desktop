#!/usr/bin/env bash
# publish-verdict.sh - a run that asked to publish has to end with something published, or say plainly why not.
#
# Why: run 50226788475 built LUCID 1.10.73, verified it, attached it to the draft lucid-android-v1.10.73 and
# concluded SUCCESS. The hold was right - a release stays a draft until the control gate passes, so a build
# cannot become the file a person downloads before it has been gated. What was wrong is the conclusion: the
# release was still a draft, nothing was running that would publish it, and the only signal was a warning
# buried in the log. A green run that published nothing is worse than a red one, because it reports success
# for work it did not do.
#
# Endings, from tools/gate/codes.json:
#   0 published; or handed to a named control-gate run that will publish or fail on its own; or nothing was
#     asked to be published
#   1 publish was asked and the release is still a draft with nothing running to publish it
#   3 nothing was measured: the release's own state could not be read
#
#   bash tools/release/publish-verdict.sh --tag TAG --requested true|false --outcome held|handed-off|"" \
#        [--control-run ID] [--signin-run ID] [--asset NAME] [--sha256 SHA] [--dispatch-error TEXT] \
#        [--repo owner/repo]
#   bash tools/release/publish-verdict.sh --self-test
set -uo pipefail
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of gh without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted here, once,
# and its absence is could-not-run.
command -v gh >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no gh on this machine, so nothing was proved here"; exit 3; }
HERE=$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)
. "$HERE/../gate/verdict.sh" || { echo "COULD-NOT-RUN: the gate exit codes could not be read, so this gate does not know what to exit with"; exit 3; }

TAG=; REQUESTED=false; OUTCOME=; CONTROL_RUN=; SIGNIN_RUN=; ASSET=; SHA=; REPO=${GITHUB_REPOSITORY:-}
while [ $# -gt 0 ]; do
  case $1 in
    --tag) TAG=$2; shift 2 ;;
    --requested) REQUESTED=$2; shift 2 ;;
    --outcome) OUTCOME=$2; shift 2 ;;
    --control-run) CONTROL_RUN=$2; shift 2 ;;
    --signin-run) SIGNIN_RUN=$2; shift 2 ;;
    --asset) ASSET=$2; shift 2 ;;
    --sha256) SHA=$2; shift 2 ;;
    --dispatch-error) ERR=$2; shift 2 ;;
    --repo) REPO=$2; shift 2 ;;
    --self-test) SELF_TEST=1; shift ;;
    *) echo "unknown argument: $1"; exit 2 ;;
  esac
done

# judge <isDraft:true|false|unreadable> <requested> <outcome> <control-run> : prints the verdict, returns 0/1/3
judge() {
  local draft=$1 requested=$2 outcome=$3 crun=$4 srun=${5:-}
  # ORDER MATTERS: a run that never asked to publish cannot have failed to publish. The order used to read the
  # release first, so a build-only run against a tag that does not exist yet - which is every build-only run,
  # because publish=false creates no release - ended in COULD NOT MEASURE and exited 3. Measured on
  # lucid-android 1.10.80, run 50532715255: the APK was built and uploaded, the run did exactly what it was
  # asked, and the verdict step failed it. Published-but-not-asked still reports PUBLISHED, so the message does
  # not go quiet about a release that did go out.
  if [ "$requested" != "true" ]; then
    if [ "$draft" = "false" ]; then
      echo "PUBLISHED: $TAG is not a draft"
    else
      echo "BUILD ONLY: publish was not asked for, so $TAG stays a draft and that is what this run did"
    fi
    return 0
  fi
  if [ "$draft" = "unreadable" ] || [ -z "$draft" ]; then
    echo "COULD NOT MEASURE: the release's own isDraft could not be read, so whether this run published was not measured"
    return 3
  fi
  if [ "$draft" = "false" ]; then
    echo "PUBLISHED: $TAG is not a draft"
    return 0
  fi
  if [ "$outcome" = "handed-off" ] && [ -n "$crun" ]; then
    echo "HANDED OFF, NOT PUBLISHED HERE: control gate run $crun will publish $TAG or fail on its own, and its own conclusion is the verdict"
    return 0
  fi
  # A HANDOFF CAN BE TO THE SIGN-IN GATE INSTEAD, and that is a real chain rather than a missing id: when no
  # green sign-in gate exists for these bytes the build dispatches one, and the sign-in gate dispatches the
  # control gate that publishes. Until 2026-12-22 this path recorded outcome=handed-off with no run id at
  # all, so every cut that needed a sign-in gate ended red on "the handoff recorded no control-gate run id"
  # while a named run was in fact on its way - 1.10.123 and 1.10.124 both died there. The id that exists is
  # named, the chain is stated, and the verdict says which run is the one to watch.
  if [ "$outcome" = "handed-off" ] && [ -n "$srun" ]; then
    echo "HANDED OFF, NOT PUBLISHED HERE: sign-in gate run $srun is running for $TAG, and it dispatches the control gate that publishes or fails on its own. The sign-in gate's conclusion is the next thing to read."
    return 0
  fi
  if [ "$outcome" = "handed-off" ]; then
    # A HANDOFF WITH NO RUN ID IS NOT A HANDOFF: the claim is that a named run will publish this, and a
    # claim with no name cannot be checked. Distinct from "no outcome recorded", which is a wiring fault.
    echo "FAILED: publish=true was asked and $TAG is still a draft; the handoff recorded neither a control-gate run id nor a sign-in gate run id, so there is no run whose conclusion can publish it"
    return 1
  fi
  if [ "$outcome" = "held" ]; then
    echo "FAILED: publish=true was asked and $TAG is still a draft, and nothing is running that will publish it - the control gate was not dispatched because no green sign-in gate exists for these bytes. The APK is built and attached to the draft, so nothing is lost."
    if [ -n "$ASSET" ] && [ -n "$SHA" ]; then
      echo "  Run these two, in this order, and the release publishes on the second:"
      echo "    gh workflow run lucid-signin-gate.yml --repo $REPO -f tag=$TAG -f asset=$ASSET -f sha256=$SHA"
      echo "    gh workflow run lucid-control-gate.yml --repo $REPO -f tag=$TAG -f asset=$ASSET -f sha256=$SHA -f publish=true"
    else
      echo "  This run did not record the asset and sha256 it built, so it cannot name the two runs to start: read the draft's assets."
    fi
    return 1
  fi
  if [ "$outcome" = "dispatch-failed" ]; then
    # A DISPATCH THAT WAS REFUSED IS NOT A DRAFT NOBODY IS PUBLISHING. The run recorded the refusal and the
    # reason; saying "COULD-NOT-RUN on that half" here would turn a measured failure into a mystery, and on
    # 2026-12-22 that is exactly what sent a reader to the run list while the log named an HTTP 403.
    echo "FAILED: publish=true was asked and $TAG is still a draft, and the control gate could not be dispatched: $ERR"
    echo "  The APK is built and attached to the draft; nothing was published."
    return 1
  fi
  if [ "$outcome" = "dispatch-unseen" ]; then
    echo "FAILED: publish=true was asked and $TAG is still a draft; the control-gate dispatch was accepted and no run appeared within 60s, so whether anything is running to publish it is not known from here"
    echo "  The APK is built and attached to the draft; nothing was published."
    return 1
  fi
  if [ "$outcome" = "not-attempted" ]; then
    # THE STEP RAN AND RECORDED THAT IT NEVER DISPATCHED. That is a different fact from "no outcome was
    # recorded", and it is a fact about this run rather than about the world: something stopped the handoff
    # before it could dispatch. COULD-NOT-RUN, exit 3, because nothing here says the draft is unpublishable.
    echo "COULD-NOT-RUN: publish=true was asked and $TAG is still a draft; the handoff step ran and recorded that it never dispatched, so whether a gate is coming for it was never established"
    echo "  The APK is built and attached to the draft; nothing was published."
    return 3
  fi
  # NO OUTCOME AT ALL. This is a wiring fault - the step's output never reached this verdict - not a state
  # of the world, and on 2026-12-22 it read as "a draft nobody is publishing" when the handoff step had
  # actually succeeded. COULD-NOT-RUN, naming what could not be read.
  echo "COULD-NOT-RUN: publish=true was asked and $TAG is still a draft, and this run recorded no handoff outcome at all - the step's own result never reached this verdict, so whether anything is running to publish it is not known from here"
  echo "  The APK is built and attached to the draft; nothing was published."
  return 3
}

self_test() {
  local fails=0 want got out
  t() {  # t <name> <draft> <requested> <outcome> <crun> <want-rc> <want-text> [srun]
    out=$(judge "$2" "$3" "$4" "$5" "${8:-}" 2>&1); got=$?
    if [ "$got" != "$6" ] || ! printf '%s' "$out" | grep -q "$7"; then
      echo "SELF-TEST FAIL: $1 -> exit $got (wanted $6) saying '$(printf '%s' "$out" | head -1)' (wanted /$7/)"; fails=$((fails+1))
    else echo "PASS self-test: $1"; fi
  }
  TAG=t
  t "a published release passes" false true held "" 0 "PUBLISHED"
  t "a build-only run passes and says so" true false "" "" 0 "BUILD ONLY"
  t "a handoff to a named control run passes" true true handed-off 999 0 "HANDED OFF, NOT PUBLISHED HERE"
  t "a handoff to a named sign-in gate passes and names the chain" true true handed-off "" 0 "sign-in gate run 4242" 4242
  t "a handoff with no run id is not a handoff" true true handed-off "" 1 "neither a control-gate run id nor a sign-in gate run id"
  t "a held draft fails" true true held "" 1 "nothing is running that will publish it"
  t "an unrecorded outcome on a draft is could-not-run, not a verdict" true true "" "" 3 "no handoff outcome at all"
  t "a handoff that never dispatched says so" true true not-attempted "" 3 "never dispatched"
  ERR="HTTP 403: Resource not accessible by integration"
  t "a refused dispatch names the refusal, not a mystery" true true dispatch-failed "" 1 "could not be dispatched"
  t "an accepted dispatch that produced no run says what it does not know" true true dispatch-unseen "" 1 "no run appeared within 60s"
  t "an unreadable release is could-not-measure" unreadable true held "" 3 "COULD NOT MEASURE"
  # The production shape: publish=false creates no release, so there is nothing to read, and the run still did
  # exactly what it was asked. This case is the one that failed on run 50532715255 and is why judge() reads
  # requested first.
  t "a build-only run with no release to read still passes" unreadable false "" "" 0 "BUILD ONLY"
  ASSET=LUCID-1.10.73-release.apk; SHA=d53a72f7; REPO=o/n
  out=$(judge true true held "" 2>&1)
  printf '%s' "$out" | grep -q "lucid-signin-gate.yml" && printf '%s' "$out" | grep -q "lucid-control-gate.yml" \
    && echo "PASS self-test: a held draft names both runs to start" || { echo "SELF-TEST FAIL: a held draft did not name both runs"; fails=$((fails+1)); }
  ASSET=; SHA=
  rm -rf "${T:-}"
  if [ $fails -gt 0 ]; then echo "SELF-TEST FAIL: $fails case(s)"; return 1; fi
  echo "selftest: 10/10 case(s) behaved"
  return 0
}
if [ "${SELF_TEST:-0}" = "1" ]; then self_test; exit $?; fi

[ -n "$TAG" ] || { echo "COULD NOT MEASURE: no --tag, so there is no release to judge"; exit 3; }
DRAFT=$(gh release view "$TAG" --repo "${REPO:-.}" --json isDraft --jq .isDraft 2>/dev/null || true)
judge "${DRAFT:-unreadable}" "$REQUESTED" "$OUTCOME" "$CONTROL_RUN" "$SIGNIN_RUN"
exit $?