#!/usr/bin/env bash
# provenance-step.sh - run the release-provenance check from a publish job, and decide what its answer means.
#
# tools/release/verify-release-exact.sh answers three ways, and they are not the same kind of news:
#   0  the tag's commit, the asset's bytes and the build identity inside the asset agree - say nothing
#   1  they disagree - a release nobody should install: fail the job, naming both values
#   3  the run could not measure it (no digest beside the asset, no build identity inside it, release
#      unreadable) - FAIL, after one retry. It used to publish with a warning, on the reasoning that an
#      instrument outage must not become an outage of its own; that produced a check that could not look and
#      reported success, which is the fault this whole file exists to prevent. The only way to pass is to have
#      made the comparison.
#   5  THE RELEASE OBJECT PREDATES THIS RUN - something other than this run created it, and this run would
#      publish into it. That is a provenance hole, not a fact to record: the object's author is whatever
#      credential made it, and nobody can say what else that credential can do. Measured 2026-12-28:
#      alhayat-room-android-v1.5.322's object was created 05:45:42Z, five seconds before the push-triggered
#      runs started and seven minutes before the run that filled it, by the shared PAT every lane holds. The
#      row was printed and the job carried on, so the only reason anyone knows is that a human read the log.
#      A re-run that legitimately publishes into an existing object says so with PROVENANCE_REUSE_OBJECT=1,
#      and the row still prints - a declared reuse is a decision, an undeclared one is a hole.
#   4  the check does not apply to this release at all (it carries no APK, and the check reads APK bytes) -
#      publish, and say NOT APPLICABLE in the log. This is not a measurement that failed: a desktop release
#      was never a thing this check could read, and calling that "unproven" put a false accusation on a
#      public page for every desktop build in the fleet.
#
# That third case is the whole point of this wrapper. A publish job that fails on "we cannot measure this
# yet" does not protect anybody: it blocks a product from shipping on the strength of an instrument that is
# not yet pointed at it, which turns a legitimate release into an outage. And a publish job that passes
# quietly on it is the green tick over nothing this fleet has been burned by all week. So: red where the
# release is wrong, a loud annotation where the measurement is missing, silence where it is right.
#
#   bash tools/release/provenance-step.sh <tag> [--repo o/n] [--asset NAME] [--sidecar NAME] [--identity NAME]
#
# THE RULE THIS FILE IS THE LAST STEP OF, and the one a new publish workflow inherits by calling it:
#
#   NOTHING BECOMES PUBLIC UNTIL EVERY ASSET IT WILL CARRY IS ON IT AND HAS BEEN READ BACK.
#
# A step that flips a draft public and then discovers it cannot check what it published has its two steps
# the wrong way round: for the length of that step a package nothing verified is downloadable, and the red
# that follows describes a release that is already out. Measured 2026-12-31 on datum-tv-android-v1.0.10 -
# created with the APK alone, flipped public, and then asked for a digest that was never on it:
# "COULD NOT LOOK: the release carries no DATUM-TV-1.0.10.apk.sha256, so the asset has nothing to be
# checked against". Write every asset the release will carry (the binary, its .sha256, its identity
# document) onto the draft, read the asset list back, and only then edit --draft=false. This check runs
# before the flip in every workflow that calls it here, and a workflow that calls it after its own flip
# has the order this paragraph exists to forbid.
#   bash tools/release/provenance-step.sh --self-test
set -uo pipefail
HERE=$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)
VERIFY=${PROVENANCE_VERIFY:-$HERE/verify-release-exact.sh}

# A TIMESTAMP PARSER THAT ONLY WORKS ON ONE PLATFORM IS NOT A PARSER. This was `date -u -d`, which is GNU:
# macOS ships BSD date, where -d means something else and fails, and the two legs that run on macOS and
# Windows could never satisfy the freshness test - so the guard refused every object they were given and
# called it "predates this run". Measured 2026-12-29 on lucid-desktop-v1.10.183: the mac leg refused an
# object created at the same second its own commit landed (exit 5), the win leg answered "could not look",
# and only linux, the one leg on a GNU userland, passed. The arithmetic is done here instead, so the three
# platforms answer the same question the same way.
epoch_iso() {
  case "${1:-}" in
    [0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:[0-9][0-9]:[0-9][0-9]*) ;;
    *) return 1 ;;
  esac
  printf '%s' "$1" | awk '{
    y = substr($0,1,4)+0; mo = substr($0,6,2)+0; d = substr($0,9,2)+0
    h = substr($0,12,2)+0; mi = substr($0,15,2)+0; s = substr($0,18,2)+0
    yy = (mo <= 2) ? y - 1 : y
    era = int((yy >= 0 ? yy : yy - 399) / 400)
    yoe = yy - era * 400
    doy = int((153 * ((mo + 9) % 12) + 2) / 5) + d - 1
    doe = yoe * 365 + int(yoe / 4) - int(yoe / 100) + doy
    printf "%d", (era * 146097 + doe - 719468) * 86400 + h * 3600 + mi * 60 + s
  }'
}

map_rc() {  # map_rc <code> <reason> ; prints the annotation the job needs and returns the job's code
  local rc=$1 reason=$2
  case $rc in
    0) return 0 ;;
    1) echo "::error::the release's provenance is wrong: $reason"
       return 1 ;;
    3) # COULD NOT LOOK IS NOT A SHADE OF GREEN, AND THIS ENDING USED TO BE ONE. Until 2026-12-28 it published
       # with a warning: the reasoning was that an instrument outage must not become an outage of its own. That
       # reasoning produced a check that could not look and reported success - the same fault as a pointer read
       # in two hosts and a baseline nobody reads, except silent by design. Measured 2026-12-28: a rate limit,
       # which is an ordinary Tuesday rather than an exotic condition, turned a real disagreement into a green.
       # The only way to pass is to have made the comparison, so this ending fails, and the caller does not
       # publish. The retry in the main flow below absorbs a blip before it gets here.
       # IT FAILS AS A COULD-NOT-RUN, WHICH IS ITS OWN VERDICT. Measured 2026-12-29: the win leg answered this
       # ending and exited 1, so a summary counting reds read an unmeasured release as a broken one. Exit 3
       # with the words COULD-NOT-RUN is the fleet's code for "this check did not look", and it still fails the
       # step: nothing about the release is measured, so nothing publishes on the strength of it.
       echo "COULD-NOT-RUN: $reason"
       echo "::error::COULD-NOT-RUN: the provenance check could not look, so nothing about this release was measured - and a check that could not look has not passed. Nothing was published on the strength of it."
       return 3 ;;
    4) # The check has nothing to read here, and it is not this build's fault. One line, no annotation, and
       # nothing about the release is called unproven: a desktop release carries no APK by design.
       echo "NOT APPLICABLE: $reason"
       return 0 ;;
    *) # AN ENDING NOBODY WROTE IS NOT A PASS EITHER. Measured 2026-12-28 while proving a lane conversion: the
       # verifier was missing from the tree, bash answered 127, and this branch reported a warning and returned 0
       # - a green tick over a check that never ran. The only way to pass is to have made the comparison, so an
       # unknown ending fails like the could-not-look one and says which code it was.
       echo "::error::the provenance check answered $rc, which is not one of its endings, so nothing about this release was established: $reason"
       echo "COULD NOT LOOK: the check exited $rc"
       return 1 ;;
  esac
}

GH_BIN=${PROVENANCE_GH:-gh}

# THE RELEASE OBJECT AND THE RUN THAT FILLED IT ARE NOT THE SAME AGE, AND THE DIFFERENCE IS NEWS A READER
# CANNOT SEE. Measured 2026-12-27: prism-android-v1.0.157's release object was created 22:00:56Z, the run
# that published into it started 22:03:58Z, and nothing ran at 22:00 - a release object made outside a run,
# filled by one. Finding that took archaeology across three run listings. It is not a wrong release, so it
# does not fail the job: a re-run attaching assets to an existing release is legitimate and common. So it is
# one row, printed with both timestamps, at the moment it happens.
#
# THE RUN ID IS READ BACK, because a record that cites a run nobody can resolve is a record that cannot be
# checked. Measured the same night: another lane reported "the newest PRISM run" as 52174158697, which is
# not a run in this repository at all - it 404s. We keep no run id anywhere, so there is nothing to repair;
# what this row guarantees is that the one id a publish does have - its own - answers before anything is
# concluded from it.
PREDATES=0
object_and_run_note() {
  local created started rid target
  created=$("$GH_BIN" release view "$TAG" --repo "$REPO" --json createdAt --jq .createdAt 2>/dev/null) || return 0
  [ -n "${created:-}" ] || return 0
  [ -n "${GITHUB_RUN_ID:-}" ] || return 0
  rid=$("$GH_BIN" api "repos/$REPO/actions/runs/$GITHUB_RUN_ID" --jq .id 2>/dev/null) || rid=""
  if [ -z "${rid:-}" ]; then
    echo "RUN ID NOT RESOLVED: this step is running as run ${GITHUB_RUN_ID} and that id does not answer in ${REPO}, so anything citing it could not be checked. Nothing about the release was concluded from it."
    return 0
  fi
  started=$("$GH_BIN" api "repos/$REPO/actions/runs/$GITHUB_RUN_ID" --jq .run_started_at 2>/dev/null || true)
  [ -n "${started:-}" ] || return 0

  # AN OBJECT OLDER THAN THE RUN IS NOT THEREFORE A STRANGER'S. Measured 2026-12-28: the object for
  # alhayat-room-android-v1.5.326 was created at 08:55:18Z, one second after the push at 08:55:17Z, and the build
  # run started at 08:57:27Z - our own pre-creator reserved it at push time, before the build was ever triggered,
  # and the check called that foreign and refused the body of a release it had just published. So the question is
  # not "is it older than this run" but "is it this build's object", and that has two parts: the object points at
  # the commit this run publishes, and it was created no earlier than that commit existed. Both are needed:
  # a matching target created long before the commit is still unexplained, and a fresh object pointing at another
  # commit is somebody else's build. The genuine unattributable-writer case still refuses, because it fails both.
  target=$("$GH_BIN" release view "$TAG" --repo "$REPO" --json targetCommitish --jq .targetCommitish 2>/dev/null || true)
  # THE COMMIT THIS RUN PUBLISHES. The tag ref only exists once a release is published - a draft has no tag, and
  # /releases/tags/<tag> answers 404 for one - so at the moment this runs the ref is usually absent and the
  # commit this run is of is the tree it was created for: $GITHUB_SHA. Measured 2026-12-28, twice in one hour:
  # reading the tag ref first and giving up when it 404'd is what made a draft this lane had created seconds
  # earlier look foreign. A missing tag ref is not a missing object.
  runcommit=${COMMIT:-${GITHUB_SHA:-}}
  tagcommit=$("$GH_BIN" api "repos/$REPO/git/ref/tags/$TAG" --jq .object.sha 2>/dev/null || true)
  case "${tagcommit:-}" in *[!0-9a-f]*|"") tagcommit="" ;; esac
  commit=${tagcommit:-$runcommit}
  case "${commit:-}" in *[!0-9a-f]*|"") commit="" ;; esac
  # A DESKTOP RELEASE TARGETS A BRANCH, NOT A SHA (alhayat-room-desktop-v1.5.326 targets `main`). The commit such
  # a release is of is the one its own body names, which is the fact a reader uses.
  case "${target:-}" in
    *[!0-9a-f]*|"")
      bodycommit=$("$GH_BIN" release view "$TAG" --repo "$REPO" --json body --jq .body 2>/dev/null | grep -oE '[0-9a-f]{40}' | head -1 || true)
      if [ -n "${bodycommit:-}" ]; then
        target=$bodycommit
      else
        # A BRANCH TARGET WITH NO COMMIT IN ITS BODY, WHICH IS THE WEB SHAPE. prism-web-release creates the object
        # with no --target, so GitHub records the default branch - "main" - and the body names the build, not a
        # commit. A branch is not a missing answer: it is a pointer with a history, so ask what it pointed at when
        # the object was created. Measured 2026-12-29: prism-web-v9667d51dc97b was created 23:31:47Z, the second
        # commit d0848fa landed, and this guard refused the object its own push had reserved because the target
        # read "main" - every legitimately pre-created web release was being refused by the check that protects it.
        resolved=$("$GH_BIN" api "repos/$REPO/commits?sha=${target}&until=${created}&per_page=1" --jq '.[0].sha' 2>/dev/null || true)
        case "${resolved:-}" in
          *[!0-9a-f]*|"") : ;;
          *) target=$resolved ;;
        esac
      fi
      ;;
  esac
  committime=""
  [ -n "$commit" ] && committime=$("$GH_BIN" api "repos/$REPO/commits/$commit" --jq .commit.committer.date 2>/dev/null || true)
  epoch() { epoch_iso "${1:-}"; }
  own=0
  if [ -n "$commit" ] && [ -n "${target:-}" ]; then case "$commit" in "$target"*) own=1 ;; esac; fi
  fresh=0
  if [ -n "$committime" ]; then
    c=$(epoch "$created"); k=$(epoch "$committime")
    # A MINUTE OF GRACE, because a push and the object it creates are not one atomic act.
    if [ -n "$c" ] && [ -n "$k" ] && [ "$c" -ge "$((k - 60))" ]; then fresh=1; fi
  fi
  if [ "$own" = 1 ] && [ "$fresh" = 1 ]; then
    if [[ "$created" < "$started" ]]; then
      echo "RELEASE OBJECT CREATED BY THIS BUILD'S PUSH: $TAG was created $created, this run started $started, and $commit landed at ${committime:-unreadable} - the object is older than the run and newer than the commit, which is our own pre-creator reserving it at push time."
    fi
    return 0
  fi
  PREDATES=1
  # THE SENTENCE MUST MATCH THE MEASUREMENT. A row titled "predates this run" whose own two timestamps show the
  # object is newer than the run is worse than the red, because the sentence is what a person acts on. Measured
  # 2026-12-28: v1.5.328's object was created 09:37:04Z by step 22 of a run that started 09:33:09Z, and the
  # guard called it older. So there are two rows, and each names the timestamps it actually compared.
  ctime="${committime:-could not read one}"
  if [ "$own" = 1 ]; then
    echo "RELEASE OBJECT IS NOT ACCOUNTED FOR BY THIS PUSH: $TAG was created $created, before $commit landed at $ctime (this run started $started). Nothing in this push accounts for an object that old, so this run would be publishing into an object it did not create."
  else
    echo "RELEASE OBJECT IS NOT THIS BUILD'S: $TAG points at ${target:-a target that could not be read}, and this run publishes ${commit:-a commit that could not be read}. Created $created, this run started $started, ${commit:-the commit} landed at $ctime."
  fi
  return 0
}

# WHAT THE ROW MEANS. An undeclared object is a refusal: this run did not make it, and nothing about the
# credential that did can be read from here. A declared one (PROVENANCE_REUSE_OBJECT=1) is a re-run publishing
# into an object it means to reuse, which is legitimate and common - the row prints and the job carries on.
predates_verdict() {
  [ "$PREDATES" = "1" ] || return 0
  if [ "${PROVENANCE_REUSE_OBJECT:-}" = "1" ]; then
    echo "RELEASE OBJECT REUSED BY DECLARATION: PROVENANCE_REUSE_OBJECT=1, so this run is publishing into an object it did not create on purpose."
    return 0
  fi
  echo "::error::RELEASE OBJECT IS NOT THIS BUILD'S: nothing in this run's own work accounts for $TAG, so this run would be publishing into an object it did not create and the credential that did cannot be read from here. Nothing is published by this step."
  return 5
}

# A STEP THAT CANNOT AUTHENTICATE IS NOT A BLIND INSTRUMENT, IT IS A BROKEN ONE. The three endings below
# are about a release the check looked at and could not measure; this is the check not being able to look
# at anything at all, because gh has no token. On 2026-12-22 the desktop 1.5.70 finalize ran this without
# GH_TOKEN, so gh answered "To use GitHub CLI in a GitHub Actions workflow, set the GH_TOKEN environment
# variable", and that came out as a warning between Node deprecation notices. A missing token is a defect
# in the step, so it is an error with the same could-not-look sentence, and it is not swallowed.
if [ -z "${GH_TOKEN:-}${GITHUB_TOKEN:-}" ] && [ "${1:-}" != "--self-test" ] && [ "${PROVENANCE_ALLOW_NO_TOKEN:-}" != "1" ]; then
  echo "::error::COULD NOT LOOK: the release list could not be read (gh has no GH_TOKEN in this step), so $* was not measured"
  exit 2
fi

# A TAG WITH NO VERSION IN IT IS NOT A SUBJECT, and answering it in the same voice as a real answer is how a
# reader comes to believe a release is missing when the truth is that a variable upstream was empty. Measured
# 2026-12-25, run 51758775131: a caller built "cortex-desktop-v" from an unset VERSION and this script said
# "COULD NOT LOOK: there is no release cortex-desktop-v, draft or published". Refuse the question instead of
# answering it, with the same error shape as the missing-token guard above: this is a defect in the step, not
# a measurement of the release.
if [ "${1:-}" != "--self-test" ] && [ "${1:-}" != "--help" ]; then
  case "${1:-}" in
    *-v) echo "::error::COULD NOT LOOK: the tag '${1}' carries no version, so there is no release to check - the caller built a tag from an empty value"; exit 2 ;;
  esac
fi

# A publish job that goes green on a measurement it never made is the quiet version of the failure this
# wrapper was written to stop. The job stays green - an instrument outage must not become an outage of its
# own - but the release itself now says so, where anyone who reads it will see it. Body only: no asset, no
# tag, no draft state. Run last, and a failure here never changes the job's exit code.
# THE RELEASE BODY IS NEVER WRITTEN BY THIS STEP. Until 2026-12-22 the could-not-measure ending appended
# "Provenance: NOT ESTABLISHED ... Treat its provenance as unproven" to the release, and every desktop
# release in this fleet carried that sentence because the check looks for an .apk a desktop release will
# never have. The two facts it mixed - "the check could not look" and "the build is wrong" - are different
# kinds of news, and only the second belongs on a public page. So the body is left alone: this step writes
# nothing but its own log.

self_test() {
  local d fails=0 stub rc
  d=$(mktemp -d) || { echo "self-test: no temp dir"; return 3; }
  for code in 0 1 3 4; do
    printf '#!/bin/sh\necho "stub says %s"\nexit %s\n' "$code" "$code" > "$d/stub$code.sh"; chmod +x "$d/stub$code.sh"
  done
  out=$(GH_TOKEN=stub PROVENANCE_VERIFY="$d/stub0.sh" "$0" t-v1 --repo x/y 2>&1); rc=$?
  [ $rc -eq 0 ] || { echo "self-test FAILED: an agreeing release failed the job (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q '::' && { echo "self-test FAILED: an agreeing release printed an annotation"; fails=$((fails+1)); }
  out=$(GH_TOKEN=stub PROVENANCE_VERIFY="$d/stub1.sh" "$0" t-v1 --repo x/y 2>&1); rc=$?
  [ $rc -eq 1 ] || { echo "self-test FAILED: a disagreeing release did not fail the job (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q '::error::' || { echo "self-test FAILED: a disagreeing release did not annotate an error"; fails=$((fails+1)); }
  out=$(PROVENANCE_RETRY_SLEEP=0 GH_TOKEN=stub PROVENANCE_VERIFY="$d/stub3.sh" "$0" t-v1 --repo x/y 2>&1); rc=$?
  [ $rc -eq 3 ] || { echo "self-test FAILED: a check that could not look did not exit 3 as a could-not-run (rc=$rc) - the only way to pass is to have made the comparison"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q '::error::' || { echo "self-test FAILED: a check that could not look did not annotate an error"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'COULD-NOT-RUN' || { echo "self-test FAILED: the log does not say COULD-NOT-RUN in words"; fails=$((fails+1)); }
  # THE TIMESTAMP PARSER MUST ANSWER THE SAME ON EVERY RUNNER. It used to be GNU `date -d`, which macOS does
  # not have, so the freshness test could never pass on the mac leg and that leg refused every object it was
  # given. The arithmetic is in awk now; these three cases hold it to stamps whose seconds are known.
  [ "$(epoch_iso '2026-12-29T00:12:51Z')" = '1798503171' ] || { echo "self-test FAILED: the timestamp parser read 2026-12-29T00:12:51Z as '$(epoch_iso '2026-12-29T00:12:51Z')'"; fails=$((fails+1)); }
  [ "$(epoch_iso '2026-12-29T00:13:51Z')" = '1798503231' ] || { echo "self-test FAILED: the timestamp parser read 2026-12-29T00:13:51Z as '$(epoch_iso '2026-12-29T00:13:51Z')"; fails=$((fails+1)); }
  [ "$(( $(epoch_iso '2026-12-29T00:13:51Z') - $(epoch_iso '2026-12-29T00:12:51Z') ))" = '60' ] || { echo "self-test FAILED: the timestamp parser does not read a minute as sixty seconds"; fails=$((fails+1)); }
  epoch_iso '' >/dev/null 2>&1 && { echo "self-test FAILED: the timestamp parser answered for an empty stamp, so a missing time would compare as a real one"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'retrying once' || { echo "self-test FAILED: the step did not say it retried before failing"; fails=$((fails+1)); }
  # THE RETRY IS A SECOND ATTEMPT, NOT A SOFTER ANSWER. A stub that could not look once and agrees on the second
  # call must pass, and it must have been called exactly twice - otherwise "retry" is a word in a log.
  cat > "$d/stub3-then-0.sh" <<G
#!/bin/sh
n=\$(cat "$d/count" 2>/dev/null || echo 0); n=\$((n+1)); echo \$n > "$d/count"
if [ \$n -eq 1 ]; then echo "COULD NOT LOOK: a rate limit"; exit 3; fi
echo "RESULT: everything agrees"; exit 0
G
  chmod +x "$d/stub3-then-0.sh"; : > "$d/count"
  out=$(PROVENANCE_RETRY_SLEEP=0 GH_TOKEN=stub PROVENANCE_VERIFY="$d/stub3-then-0.sh" "$0" t-v1 --repo x/y 2>&1); rc=$?
  [ $rc -eq 0 ] || { echo "self-test FAILED: a retry that succeeded on the second attempt did not pass (rc=$rc)"; fails=$((fails+1)); }
  [ "$(cat "$d/count")" = 2 ] || { echo "self-test FAILED: the check was called $(cat "$d/count") time(s), so the retry did not happen"; fails=$((fails+1)); }
  # THE FOURTH ENDING IS NOT A MEASUREMENT THAT FAILED. A desktop release carries no APK, so there is nothing
  # for this check to read; before this ending existed the wrapper recorded that as unmeasured, and a body
  # writer turned it into "treat its provenance as unproven" on every desktop release in the fleet.
  out=$(GH_TOKEN=stub PROVENANCE_VERIFY="$d/stub4.sh" "$0" t-v1 --repo x/y 2>&1); rc=$?
  [ $rc -eq 0 ] || { echo "self-test FAILED: a release the check does not apply to failed the job (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'NOT APPLICABLE' || { echo "self-test FAILED: the log does not say NOT APPLICABLE for a release with no APK"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q '::' && { echo "self-test FAILED: the not-applicable ending annotated the run, which reads as a finding about the build"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -qi 'unproven' && { echo "self-test FAILED: the not-applicable ending says unproven about a build nobody doubted"; fails=$((fails+1)); }
  # A stub gh records what the wrapper asked it to do, so "the body was not written" is a check and not a hope.
  cap="$d/gh-calls"
  cat > "$d/gh" <<'G'
#!/bin/sh
echo "$*" >> "$CAPTURE"
exit 0
G
  chmod +x "$d/gh"
  : > "$cap"
  CAPTURE="$cap" PROVENANCE_RETRY_SLEEP=0 GH_TOKEN=stub PROVENANCE_GH="$d/gh" PROVENANCE_VERIFY="$d/stub3.sh" GITHUB_RUN_ID=4242 "$0" t-v1 --repo x/y >/dev/null 2>&1
  grep -q -- '--notes-file' "$cap" && { echo "self-test FAILED: an unmeasurable release wrote its uncertainty onto the release body"; fails=$((fails+1)); }
  : > "$cap"
  CAPTURE="$cap" GH_TOKEN=stub PROVENANCE_GH="$d/gh" PROVENANCE_VERIFY="$d/stub4.sh" "$0" t-v1 --repo x/y >/dev/null 2>&1
  grep -q -- '--notes-file' "$cap" && { echo "self-test FAILED: the not-applicable ending wrote onto the release body"; fails=$((fails+1)); }
  : > "$cap"
  CAPTURE="$cap" GH_TOKEN=stub PROVENANCE_GH="$d/gh" PROVENANCE_VERIFY="$d/stub0.sh" "$0" t-v1 --repo x/y >/dev/null 2>&1
  CAPTURE="$cap" GH_TOKEN=stub PROVENANCE_GH="$d/gh" PROVENANCE_VERIFY="$d/stub1.sh" "$0" t-v1 --repo x/y >/dev/null 2>&1
  grep -q -- '--notes-file' "$cap" && { echo "self-test FAILED: a release whose provenance was measured had its body written anyway"; fails=$((fails+1)); }
  # The token case is a planted error: with no token the step must be red and say could-not-look, and it
  # must not be mistaken for the "could not measure the release" ending, which stays green on purpose.
  out=$(env -u GH_TOKEN -u GITHUB_TOKEN PROVENANCE_VERIFY="$d/stub0.sh" "$0" t-v1 --repo x/y 2>&1); rc=$?
  [ $rc -eq 2 ] || { echo "self-test FAILED: no token did not exit 2 (rc=$rc) - a step that cannot look must not pass"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q '::error::COULD NOT LOOK: the release list could not be read' \
    || { echo "self-test FAILED: no token did not print the could-not-look error"; fails=$((fails+1)); }
  # THE AGE RULE, IN ITS THREE SHAPES. An object older than the run is this build's object when it points at the
  # commit this run publishes and was created no earlier than that commit existed - our own pre-creator reserves
  # it at push time, before the build is triggered (measured 2026-12-28: object 08:55:18Z, push 08:55:17Z, run
  # 08:57:27Z). It is a stranger's when it points elsewhere, and unexplained when it points here but was created
  # long before this commit existed.
  C40=8bf1427940a1b2c3d4e5f60718293a4b5c6d7e8f
  C41=a1b2c3d4e5f60718293a4b5c6d7e8f8bf14279   # another commit, for the branch that pointed elsewhere
  O40=9999999999999999999999999999999999999999
  mkgh() { # mkgh <file> <created> <started> <target> <commitdate>
    cat > "$d/$1" <<G
#!/bin/sh
case "\$*" in
  *"--json createdAt"*) echo "$2" ;;
  *targetCommitish*) echo "$4" ;;
  *"git/ref/tags/"*) echo "$C40" ;;
  *"commits/"*) echo "$5" ;;
  *run_started_at*) echo "$3" ;;
  *"--jq .id"*) echo "52189871385" ;;
  *) exit 1 ;;
esac
G
    chmod +x "$d/$1"
  }
  mkgh gh-ownpush 2026-12-28T08:55:18Z 2026-12-28T08:57:27Z "$C40" 2026-12-28T08:55:17Z
  mkgh gh-other   2026-12-28T08:55:18Z 2026-12-28T08:57:27Z "$O40" 2026-12-28T08:55:17Z
  mkgh gh-stale   2026-12-28T06:00:00Z 2026-12-28T08:57:27Z "$C40" 2026-12-28T08:55:17Z
  mkgh gh-young   2026-12-27T23:43:44Z 2026-12-27T23:43:28Z "$C40" 2026-12-27T23:43:20Z
  # a DRAFT: no tag ref yet, so git/ref/tags answers nothing at all - the 1.5.327 and 1.5.328 shape
  cat > "$d/gh-draft" <<G
#!/bin/sh
case "\$*" in
  *"--json createdAt"*) echo "2026-12-28T09:37:04Z" ;;
  *targetCommitish*) echo "$C40" ;;
  *"git/ref/tags/"*) exit 1 ;;
  *"commits/"*) echo "2026-12-28T09:33:00Z" ;;
  *run_started_at*) echo "2026-12-28T09:33:09Z" ;;
  *"--jq .id"*) echo "52267037130" ;;
  *) exit 1 ;;
esac
G
  chmod +x "$d/gh-draft"
  # a DESKTOP object: the target is a branch, so the commit comes from the body the release already carries
  cat > "$d/gh-branch" <<G
#!/bin/sh
case "\$*" in
  *"--json createdAt"*) echo "2026-12-28T08:55:18Z" ;;
  *targetCommitish*) echo "main" ;;
  *"--json body"*) echo "Built by linux $C40; windows $C40." ;;
  *"git/ref/tags/"*) echo "$C40" ;;
  *"commits/"*) echo "2026-12-28T08:55:17Z" ;;
  *run_started_at*) echo "2026-12-28T08:26:47Z" ;;
  *"--jq .id"*) echo "52256618406" ;;
  *) exit 1 ;;
esac
G
  chmod +x "$d/gh-branch"

  # 1. this build's own pre-created object: green, and it says which object it decided that about
  out=$(CAPTURE="$cap" GH_TOKEN=stub PROVENANCE_GH="$d/gh-ownpush" PROVENANCE_VERIFY="$d/stub0.sh" GITHUB_RUN_ID=52189871385 "$0" t-v1 --repo x/y 2>&1); rc=$?
  [ $rc -eq 0 ] || { echo "self-test FAILED: an object created by this build's own push was refused (rc=$rc) - that is the 1.5.326 shape, and it shipped a release with no body"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'RELEASE OBJECT CREATED BY THIS BUILD' || { echo "self-test FAILED: the own-push case did not say what it decided and why"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'RELEASE OBJECT IS NOT' && { echo "self-test FAILED: the own-push case printed the refusal row as well"; fails=$((fails+1)); }
  # 1b. THE DRAFT CASE, which is what actually blocked the lane: no tag ref yet, so the commit this run
  # publishes is $GITHUB_SHA, the target is that same commit, and the object was created after it landed.
  : > "$cap"
  out=$(CAPTURE="$cap" GITHUB_SHA="$C40" GH_TOKEN=stub PROVENANCE_GH="$d/gh-draft" PROVENANCE_VERIFY="$d/stub0.sh" GITHUB_RUN_ID=52267037130 "$0" t-v1 --repo x/y 2>&1); rc=$?
  [ $rc -eq 0 ] || { echo "self-test FAILED: a draft whose target is this run's own commit was refused (rc=$rc) - that is the 1.5.328 shape"; fails=$((fails+1)); }
  grep -q -- '--notes-file' "$cap" && { echo "self-test FAILED: the identity step wrote the release body itself"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'RELEASE OBJECT IS NOT' && { echo "self-test FAILED: the draft case printed a refusal row"; fails=$((fails+1)); }

  # 1b-ii. THE HARNESS COMMIT IS NOT THE BUILD'S COMMIT. A run whose own sha is a different commit, told
  # which commit its release is of, must accept the object that names that commit - and must still refuse
  # when it is told nothing and its own sha does not match.
  out=$(CAPTURE="$cap" GITHUB_SHA="$C41" GH_TOKEN=stub PROVENANCE_GH="$d/gh-draft" PROVENANCE_VERIFY="$d/stub0.sh" GITHUB_RUN_ID=52267037130 "$0" t-v1 --commit "$C40" --repo x/y 2>&1); rc=$?
  [ $rc -eq 0 ] || { echo "self-test FAILED: --commit naming the object's own commit was refused (rc=$rc) - that is the payload-cut shape, where the harness commit is not the build's"; fails=$((fails+1)); }
  out=$(CAPTURE="$cap" GITHUB_SHA="$C41" GH_TOKEN=stub PROVENANCE_GH="$d/gh-draft" PROVENANCE_VERIFY="$d/stub0.sh" GITHUB_RUN_ID=52267037130 "$0" t-v1 --repo x/y 2>&1); rc=$?
  [ $rc -eq 5 ] || { echo "self-test FAILED: without --commit, a harness commit that is not the object's was accepted (rc=$rc) - the flag must be what changes the answer"; fails=$((fails+1)); }

  # 1c. A DESKTOP OBJECT TARGETS A BRANCH. Its commit is the one its body names, and the same rule applies.
  out=$(CAPTURE="$cap" GH_TOKEN=stub PROVENANCE_GH="$d/gh-branch" PROVENANCE_VERIFY="$d/stub0.sh" GITHUB_RUN_ID=52256618406 "$0" t-v1 --repo x/y 2>&1); rc=$?
  [ $rc -eq 0 ] || { echo "self-test FAILED: a desktop object targeting a branch was refused (rc=$rc) - every desktop release targets a branch"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'RELEASE OBJECT IS NOT' && { echo "self-test FAILED: the branch-target case printed a refusal row"; fails=$((fails+1)); }

  # 1d. A WEB OBJECT TARGETS A BRANCH AND ITS BODY NAMES NO COMMIT, which is what prism-web-release creates.
  # The branch is resolved to the commit it pointed at when the object was created: here, this run's own commit.
  cat > "$d/gh-webbranch" <<G
#!/bin/sh
case "\$*" in
  *"--json createdAt"*) echo "2026-12-28T23:31:47Z" ;;
  *targetCommitish*) echo "main" ;;
  *"--json body"*) echo "PRISM web build v9667d51dc97b, the build the live site serves. Published by the deploy chain." ;;
  *"commits?sha=main&until="*) echo "$C40" ;;
  *"git/ref/tags/"*) exit 1 ;;
  *"commits/"*) echo "2026-12-28T23:31:47Z" ;;
  *run_started_at*) echo "2026-12-28T23:27:51Z" ;;
  *"--jq .id"*) echo "52408419768" ;;
  *) exit 1 ;;
esac
G
  chmod +x "$d/gh-webbranch"
  : > "$cap"
  out=$(CAPTURE="$cap" GITHUB_SHA="$C40" GH_TOKEN=stub PROVENANCE_GH="$d/gh-webbranch" PROVENANCE_VERIFY="$d/stub0.sh" GITHUB_RUN_ID=52408419768 "$0" t-v1 --repo x/y 2>&1); rc=$?
  [ $rc -eq 0 ] || { echo "self-test FAILED: a branch target that resolved to this run's own commit was refused (rc=$rc) - that is the prism-web-v9667d51dc97b shape"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'RELEASE OBJECT IS NOT' && { echo "self-test FAILED: the web branch case printed a refusal row"; fails=$((fails+1)); }

  # 1e. and the same shape resolving to ANOTHER commit is still refused: a branch that pointed somewhere else
  # when the object was created is somebody else's build.
  cat > "$d/gh-webbranch-other" <<G
#!/bin/sh
case "\$*" in
  *"--json createdAt"*) echo "2026-12-28T23:31:47Z" ;;
  *targetCommitish*) echo "main" ;;
  *"--json body"*) echo "PRISM web build v9667d51dc97b, the build the live site serves." ;;
  *"commits?sha=main&until="*) echo "$C41" ;;
  *"git/ref/tags/"*) exit 1 ;;
  *"commits/"*) echo "2026-12-28T23:31:47Z" ;;
  *run_started_at*) echo "2026-12-28T23:27:51Z" ;;
  *"--jq .id"*) echo "52408419768" ;;
  *) exit 1 ;;
esac
G
  chmod +x "$d/gh-webbranch-other"
  out=$(CAPTURE="$cap" GITHUB_SHA="$C40" GH_TOKEN=stub PROVENANCE_GH="$d/gh-webbranch-other" PROVENANCE_VERIFY="$d/stub0.sh" GITHUB_RUN_ID=52408419768 "$0" t-v1 --repo x/y 2>&1); rc=$?
  [ $rc -eq 5 ] || { echo "self-test FAILED: a branch target that resolved to another commit did not refuse (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'RELEASE OBJECT IS NOT THIS BUILD' || { echo "self-test FAILED: the other-branch refusal does not name the target"; fails=$((fails+1)); }

  # 2. an object pointing at another commit: still a refusal, and the row names the target
  out=$(CAPTURE="$cap" GH_TOKEN=stub PROVENANCE_GH="$d/gh-other" PROVENANCE_VERIFY="$d/stub0.sh" GITHUB_RUN_ID=52189871385 "$0" t-v1 --repo x/y 2>&1); rc=$?
  [ $rc -eq 5 ] || { echo "self-test FAILED: an object pointing at another commit did not refuse (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'RELEASE OBJECT IS NOT THIS BUILD' || { echo "self-test FAILED: the refusal does not name the target it points at"; fails=$((fails+1)); }
  # 3. an object pointing here but created long before this commit existed: unexplained, still a refusal
  out=$(CAPTURE="$cap" GH_TOKEN=stub PROVENANCE_GH="$d/gh-stale" PROVENANCE_VERIFY="$d/stub0.sh" GITHUB_RUN_ID=52189871385 "$0" t-v1 --repo x/y 2>&1); rc=$?
  [ $rc -eq 5 ] || { echo "self-test FAILED: an object created before its commit existed did not refuse (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'NOT ACCOUNTED FOR BY THIS PUSH' || { echo "self-test FAILED: the unexplained-object refusal does not say why it is unexplained"; fails=$((fails+1)); }
  # 4. an object created after the run started is this run's, silently
  out=$(CAPTURE="$cap" GH_TOKEN=stub PROVENANCE_GH="$d/gh-young" PROVENANCE_VERIFY="$d/stub0.sh" GITHUB_RUN_ID=52189871385 "$0" t-v1 --repo x/y 2>&1); rc=$?
  [ $rc -eq 0 ] || { echo "self-test FAILED: a release created after the run started was refused (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'RELEASE OBJECT IS NOT' && { echo "self-test FAILED: a release created after the run started was reported as predating it"; fails=$((fails+1)); }
  # 5. a declared reuse of somebody else's object still carries on, with the row printed
  out=$(CAPTURE="$cap" GH_TOKEN=stub PROVENANCE_REUSE_OBJECT=1 PROVENANCE_GH="$d/gh-other" PROVENANCE_VERIFY="$d/stub0.sh" GITHUB_RUN_ID=52189871385 "$0" t-v1 --repo x/y 2>&1); rc=$?
  [ $rc -eq 0 ] || { echo "self-test FAILED: a declared reuse was refused (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'RELEASE OBJECT REUSED BY DECLARATION' || { echo "self-test FAILED: a declared reuse did not say so"; fails=$((fails+1)); }
  # 6. the preflight refuses before anything is created, and passes for this build's own object
  out=$(CAPTURE="$cap" GH_TOKEN=stub PROVENANCE_GH="$d/gh-other" GITHUB_RUN_ID=52189871385 "$0" t-v1 --preflight --repo x/y 2>&1); rc=$?
  [ $rc -eq 5 ] || { echo "self-test FAILED: the preflight did not refuse another build's object (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'stub says' && { echo "self-test FAILED: the preflight ran the verifier"; fails=$((fails+1)); }
  out=$(CAPTURE="$cap" GH_TOKEN=stub PROVENANCE_GH="$d/gh-ownpush" GITHUB_RUN_ID=52189871385 "$0" t-v1 --preflight --repo x/y 2>&1); rc=$?
  [ $rc -eq 0 ] || { echo "self-test FAILED: the preflight refused this build's own pre-created object (rc=$rc) - the 1.5.326 shape"; fails=$((fails+1)); }
  rm -rf "$d"
  if [ $fails -gt 0 ]; then echo "self-test FAILED: $fails case(s)"; return 1; fi
  echo "self-test passed: 0 passes silently, 1 fails the job with an error annotation, 3 fails after one retry as COULD-NOT-RUN, a retry that agrees on the second attempt passes, 4 publishes green with NOT APPLICABLE and no accusation, 5 refuses an object that is not this build's in four shapes, --commit answers for a run whose own sha is not the build's and changes nothing when it is not given, the timestamp parser answers the same on every runner, and no ending writes the release body"
  return 0
}

[ "${1:-}" = "--self-test" ] && { self_test; exit $?; }
TAG=${1:-}; [ -n "$TAG" ] || { echo "usage: provenance-step.sh <tag> [--repo o/n] [--asset NAME] [--sidecar NAME]"; exit 2; }
shift
REPO=${GITHUB_REPOSITORY:-}; ASSET=""; SIDECAR=""; IDENTITY=""; PREFLIGHT=""; COMMIT=""
while [ $# -gt 0 ]; do
  case $1 in
    --repo) REPO=$2; shift 2 ;;
    --asset) ASSET=$2; shift 2 ;;
    --sidecar) SIDECAR=$2; shift 2 ;;
    --identity) IDENTITY=$2; shift 2 ;;
    # THE COMMIT THIS RELEASE IS OF, WHEN THE RUN IS NOT IT. A desktop cut builds a payload frozen at one
    # commit while the workflow itself runs from whatever main is that hour, so $GITHUB_SHA names the
    # harness and not the tree in the container. Measured 2026-12-30 on lucid-desktop-v1.10.186: the run's
    # head was 621dbe6 while its build-identity named source 234f695e, and this step compared 621dbe6 with
    # the object's target - two different questions wearing one name. The caller that knows the answer
    # passes it here; without the flag the old behaviour is unchanged, which is what every other lane gets.
    --commit) COMMIT=$2; shift 2 ;;
    --preflight) PREFLIGHT=1; shift ;;
    *) echo "unknown argument: $1"; exit 2 ;;
  esac
done
[ -n "$REPO" ] || { echo "FAIL: no --repo given and GITHUB_REPOSITORY is unset"; exit 2; }

# THE PREFLIGHT, BEFORE ANYTHING IS CREATED. A publish job that calls this first learns that the object it is
# about to fill already exists before it uploads a byte or writes a body, instead of after.
if [ -n "$PREFLIGHT" ]; then
  object_and_run_note
  predates_verdict; exit $?
fi

args=(--tag "$TAG" --repo "$REPO")
[ -n "$ASSET" ] && args+=(--asset "$ASSET")
[ -n "$SIDECAR" ] && args+=(--sidecar "$SIDECAR")
[ -n "$IDENTITY" ] && args+=(--identity "$IDENTITY")
out=$(bash "$VERIFY" "${args[@]}" 2>&1); rc=$?
# ONE RETRY, THEN THE TRUTH. "Could not look" is usually a moment, not a fact: a rate limit, a propagation delay
# on an asset just uploaded, a release read a second too early. One retry after a short backoff costs a few
# seconds and turns most of those into a measurement. What it must not do is turn a failure into a pass - the
# second answer is the one that counts, and if it is still 3 the step fails.
if [ "$rc" = 3 ]; then
  echo "the check could not look (${out##*$'\n'}); retrying once after a short backoff"
  sleep "${PROVENANCE_RETRY_SLEEP:-2}"
  out=$(bash "$VERIFY" "${args[@]}" 2>&1); rc=$?
fi
printf '%s\n' "$out"
reason=$(printf '%s\n' "$out" | grep -E '^(FAIL|COULD NOT LOOK|RESULT)' | head -1)
[ -n "$reason" ] || reason=$(printf '%s\n' "$out" | tail -1)
map_rc "$rc" "$reason"; mapped=$?
object_and_run_note
predates_verdict; pre=$?
[ "$pre" -eq 0 ] || exit "$pre"
exit "$mapped"
