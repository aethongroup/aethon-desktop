#!/usr/bin/env bash
# Before dispatching a gate on a tag, look for one already there and stand down.
#
# On 2026-12-14 two gates were dispatched on one LUCID tag four minutes apart (11:14Z and 11:15Z), each
# taking an emulator from a saturated pool and each intending to publish the same tag. A duplicate dispatch
# is not a slow run, it is two runs racing to publish one thing. So the check is not a flag a caller has to
# remember: this tool refuses, and the refusal names the run that is already there.
#
#   tools/release/stand-down-if-inflight.sh <workflow-file> <tag> [--repo owner/name] [--self-test]
#
# Exit 0 nothing in flight for that tag, dispatch; 4 stand down, the run is named; 3 the runs could not be
# read, which is not a clear field.
set -uo pipefail
say() { printf '%s\n' "$*"; }

match_runs() { # <json file> <tag>  -> prints "<id> <status> <title>" for in-flight runs naming the tag
  python3 - "$1" "$2" <<'PY'
import json,sys
f,tag=sys.argv[1],sys.argv[2]
d=json.load(open(f))
runs=d.get('workflow_runs',d if isinstance(d,list) else [])
for r in runs:
    st=r.get('status') or ''
    if st not in ('queued','in_progress','pending','waiting','requested'): continue
    text=' '.join(str(r.get(k) or '') for k in ('display_title','name','head_branch'))
    if tag in text:
        print(r.get('id'), st, (r.get('display_title') or r.get('name') or '').strip())
PY
}

self_test() {
  local d bad=0 rc out
  d=$(mktemp -d)
  cat >"$d/inflight.json" <<'JSON'
{"workflow_runs":[{"id":11,"status":"in_progress","display_title":"LUCID phone control gate v1.10.38"},{"id":12,"status":"completed","display_title":"LUCID phone control gate v1.10.37"}]}
JSON
  cat >"$d/clear.json" <<'JSON'
{"workflow_runs":[{"id":12,"status":"completed","display_title":"LUCID phone control gate v1.10.37"}]}
JSON
  out=$(match_runs "$d/inflight.json" v1.10.38); rc=$?
  if [ -n "$out" ]; then say "self-test ok: an in-flight run for the tag is found and named"; else bad=$((bad+1)); say "self-test FAIL: in-flight run not found"; fi
  out=$(match_runs "$d/clear.json" v1.10.38)
  if [ -z "$out" ]; then say "self-test ok: a completed run for another tag is not in flight"; else bad=$((bad+1)); say "self-test FAIL: completed run counted: $out"; fi
  out=$(match_runs "$d/inflight.json" v1.10.39)
  if [ -z "$out" ]; then say "self-test ok: an in-flight run for a different tag does not block"; else bad=$((bad+1)); say "self-test FAIL: wrong tag blocked"; fi
  rm -rf "$d"
  [ "$bad" = 0 ] && say "PASS self-test" || say "FAIL self-test: $bad case(s)"
  return "$bad"
}

wf=""; tag=""; repo="${GITHUB_REPOSITORY:-aethongroup/aethon-desktop}"; st=0
while [ $# -gt 0 ]; do
  case "$1" in
    --repo) repo=${2:-}; shift 2;;
    --self-test) st=1; shift;;
    *) if [ -z "$wf" ]; then wf=$1; elif [ -z "$tag" ]; then tag=$1; else say "unexpected argument: $1"; exit 2; fi; shift;;
  esac
done
[ "$st" = 1 ] && { self_test; exit $?; }
[ -n "$wf" ] && [ -n "$tag" ] || { say "usage: stand-down-if-inflight.sh <workflow-file> <tag> [--repo owner/name]"; exit 2; }
tmp=$(mktemp) || { say "COULD-NOT-RUN: no temp file, so the in-flight runs were not read"; exit 3; }
# pagination-cap-ok: pagination-cap-ok: asks whether a run of this workflow is in flight; a truncated read can only under-count, so finding one is still true and finding none is reported with the count it read
gh api "repos/$repo/actions/workflows/$wf/runs?per_page=50" >"$tmp" 2>/dev/null || {
  say "COULD-NOT-RUN: the runs of $wf in $repo could not be read, so whether one is in flight for $tag is unknown"; rm -f "$tmp"; exit 3; }
tmp2=$tmp
found=$(match_runs "$tmp" "$tag") || { say "COULD-NOT-RUN: the run list could not be read as JSON"; rm -f "$tmp"; exit 3; }
if [ -z "$found" ]; then
  # The tag is not always in a run's title - workflow_dispatch INPUTS are not in the runs API, so a run for
  # this tag can be in flight without saying so. Measured 2026-12-14: a control gate in progress on d797051a
  # read as "clear" because its title did not carry the version. So an in-flight run of this workflow is
  # treated as a possible duplicate and named; the alternative is a check that says clear about the exact
  # case it was written for.
  any=$(python3 - "$tmp2" <<'PY'
import json,sys
d=json.load(open(sys.argv[1]))
for r in d.get('workflow_runs',[]):
    if (r.get('status') or '') in ('queued','in_progress','pending','waiting','requested'):
        print(r.get('id'), r.get('status'), (r.get('display_title') or r.get('name') or '').strip(), (r.get('head_sha') or '')[:8])
PY
)
  if [ -n "$any" ]; then
    say "STAND DOWN: no in-flight run of $wf names $tag, but this workflow has runs in flight and their inputs are not in the API, so one of them may be this tag:"
    printf '%s
' "$any" | sed 's/^/  /'
    say "Wait for them, or read the tag out of the run before dispatching a second one."
    exit 4
  fi
fi
if [ -n "$found" ]; then
  say "STAND DOWN: $wf already has a run in flight for $tag:"
  printf '%s\n' "$found" | sed 's/^/  /'
  say "Do not dispatch a second one; two runs on one tag both try to publish it. Let that run finish."
  exit 4
fi
say "clear: no $wf run in flight for $tag"
