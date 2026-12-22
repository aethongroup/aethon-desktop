#!/usr/bin/env bash
# Does the mirror serve the same version document as the deployment?
#
# WHAT THIS COMPARES, AND WHY NOT THE SHORT SPELLING. The six updaters in this tree ask the long spelling -
# /version/<product>/windows - on the host each one is configured with. The short /win spelling answered 404
# on this host on 2026-12-19 while the Worker answered it, and the step that used to sit here compared those
# two spellings - which passed by having nothing that asks either of them.
#
# The invariant that can fail here is the mirror: the same document, the same version and the same sha256,
# from both hosts. A mirror that drifts sends a Windows machine to an installer the site does not offer, and
# the app's own updater would accept it as current.
#
# THIS IS A SCRIPT RATHER THAN A WORKFLOW STEP because a rule that has never been seen refusing is not a
# rule. It takes its two hosts from the environment, so tools/ci/test-compare-mirror.sh can point it at two
# stub servers and show the exit code for a quota answer, for a partial quota answer, and for real drift.
#
# Exit 0: every compared row agreed (or some rows were refused by a quota answer while others were compared,
#         which prints UNVERIFIED and the count).
# Exit 1: a real disagreement - drift, or a host answering something that is not a version document.
# Exit 3: COULD-NOT-MEASURE - every row was refused with a quota answer, or the mirror host is not configured.
set -uo pipefail

: "${DEPLOYED_AT:?the deployment address is not set, so neither host can be asked}"
# An unset variable is an empty string, and a URL built on an empty host fails like a network problem rather
# than a configuration one. So this refuses, naming the variable, rather than asking a host that is not there
# and calling the answer drift.
if [ -z "${MIRROR:-}" ]; then
  echo "COULD-NOT-RUN: DL_WORKER_HOST is not set, so the mirror half of this comparison has no host and nothing was compared."
  exit 3
fi

UA="${UA:-Mozilla/5.0 (compatible; aethon-mirror-compare)}"
# A mirror that disagrees is re-asked before it is called drift. Measured 2026-12-20, run 50602880337: this
# step failed with "the deployment says 0.8.56 and the Worker says 0.8.55" seconds after 0.8.56 was published,
# and by the time a person read the red both hosts answered 0.8.56. The Worker resolves live and can lag a
# publish by seconds; the static document this run just deployed cannot. A real drift does not heal in a
# minute, so the comparison is repeated before anything is called a failure - and the retries are printed, so
# a run that passed on the third read says so rather than looking like a clean first read.
RETRY_SLEEP="${COMPARE_RETRY_SLEEP:-20}"
RETRIES="${COMPARE_RETRIES:-4}"
PRODUCTS="${COMPARE_PRODUCTS:-redline prism}"

bad=0
quota=0
measured=0
tmpd=$(mktemp -d)
trap 'rm -rf "$tmpd"' EXIT

# THE STATUS IS READ, NOT THROWN AWAY. Until 2026-12-22 this used `curl -f`, which turns an HTTP error into
# an empty body - so a host answering 429 with a quota page arrived here as "nothing", and the step printed
# "one of the two hosts is not answering", which is a claim about the mirror it had not measured. Measured
# that day on run 3310: the fresh deployment answered 200 JSON for redline/windows and prism/windows while
# the mirror answered 429 with 53,109 bytes of HTML.
ask() { curl -A "$UA" -sS -o "$3" -w '%{http_code}' --max-time 30 "$1/version/$2/windows?cb=$RANDOM" 2>/dev/null || echo 000; }

for p in $PRODUCTS; do
  attempt=0
  hcode=000; tcode=000
  while :; do
    attempt=$((attempt + 1))
    hcode=$(ask "$DEPLOYED_AT" "$p" "$tmpd/here.$p")
    tcode=$(ask "$MIRROR" "$p" "$tmpd/there.$p")
    here=$(cat "$tmpd/here.$p" 2>/dev/null || true)
    there=$(cat "$tmpd/there.$p" 2>/dev/null || true)
    hv=$(printf '%s' "$here" | jq -r '.version // empty' 2>/dev/null || true)
    tv=$(printf '%s' "$there" | jq -r '.version // empty' 2>/dev/null || true)
    hs=$(printf '%s' "$here" | jq -r '.sha256 // empty' 2>/dev/null || true)
    ts=$(printf '%s' "$there" | jq -r '.sha256 // empty' 2>/dev/null || true)
    # A QUOTA ANSWER IS NOT RE-ASKED FOUR TIMES. Asking again cannot spend an allowance that is already
    # spent, and four reads of a quota page only delay the line that says so.
    if [ "$hcode" = "429" ] || [ "$tcode" = "429" ]; then break; fi
    if [ -n "$hv" ] && [ -n "$tv" ] && [ "$hv" = "$tv" ] && { [ -z "$hs" ] || [ -z "$ts" ] || [ "$hs" = "$ts" ]; }; then
      [ "$attempt" = 1 ] || echo "  $p: agreed on attempt $attempt, after $((attempt - 1)) disagreement(s) that healed - a publish landing under the check, not drift"
      break
    fi
    if [ "$attempt" -ge "$RETRIES" ]; then break; fi
    echo "  $p: attempt $attempt disagreed (deployment '${hv:-nothing}' / mirror '${tv:-nothing}'); asking again in ${RETRY_SLEEP}s"
    sleep "$RETRY_SLEEP"
  done
  if [ "$tcode" = "429" ] || [ "$hcode" = "429" ]; then
    echo "  $p: UNMEASURED - the host answered 429 (quota) to /version/$p/windows, so this comparison says nothing about $p; it is not drift"
    quota=$((quota + 1))
    continue
  fi
  if [ -z "$hv" ] || [ -z "$tv" ]; then
    echo "FAIL: $p - /version/$p/windows answered '${hv:-nothing}' (http ${hcode}) on $DEPLOYED_AT and '${tv:-nothing}' (http ${tcode}) on $MIRROR, so one of the two hosts is not answering."
    bad=1
  elif [ "$hv" != "$tv" ]; then
    echo "FAIL: $p - $DEPLOYED_AT says $hv and $MIRROR says $tv for /version/$p/windows. A mirror that drifts sends a Windows machine to an installer the site does not offer."
    bad=1
  elif [ -n "$hs" ] && [ -n "$ts" ] && [ "$hs" != "$ts" ]; then
    echo "FAIL: $p - both hosts say version $hv and their sha256 differs: $hs here, $ts on the mirror."
    bad=1
  else
    echo "ok $p: both hosts answer $hv, sha256 $hs"
    measured=$((measured + 1))
  fi
done

[ "$bad" = 0 ] || exit 1
# THE WHOLE SET, the same rule as the door check: every row refused with a quota answer is unverified, not
# drift, and the run says so rather than failing the deploy that already landed.
if [ "$quota" -gt 0 ] && [ "$measured" = 0 ]; then
  echo "COULD-NOT-MEASURE: all $quota compared row(s) were refused by the host with a quota answer (429), so the mirror was not compared this run - unverified, not drift."
  exit 3
fi
if [ "$quota" -gt 0 ]; then
  echo "UNVERIFIED: $quota row(s) unmeasured: quota, not drift; $measured row(s) compared and agreed."
fi
exit 0
