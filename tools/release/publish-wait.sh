#!/usr/bin/env bash
# Wait for every platform's asset to be in the draft release, but stop the moment a sibling leg is red.
#
# Publishing is shipping: one release serves every platform's route, so it is published only once every
# platform's asset is inside it. The wait for that is right. Waiting 90 checks for a sibling that has
# already failed is not: a failed job does not un-fail, and the loop then ends in silence after 45 minutes
# instead of saying what is wrong. Run 48703631714 sat in exactly that shape.
#
# Four outcomes, and the message says which:
#   all needed assets present      -> exit 0, the caller publishes
#   a sibling concluded failure    -> exit 1 immediately, naming its run id and conclusion
#   the job's own budget ran out   -> exit 1, printing what was still missing, before GitHub cuts the log
#   checks exhausted, nobody red   -> exit 1, printing the asset state and any sibling that never started
# A sibling with no run since this one started is a different condition from a red one, and it is printed
# as such ("has not started") rather than being read as a failure.
#
# The budget bound exists because of run 48667566933: 90 checks x 30s is 45 minutes of waiting inside a
# job with timeout-minutes: 40, so the wait could never reach its own FAIL line. GitHub killed the job at
# 40m13s and the log ended mid-wait, saying nothing about the Linux leg that had failed nineteen minutes
# earlier. The annotation says "exceeded the maximum execution time"; the runs API says "cancelled", and
# reading the second as a person cancelling it cost an hour tonight. --job-budget-seconds is the
# workflow's own timeout-minutes in seconds; the wait stops itself a --reserve-seconds before that, so
# the reason is printed by this script rather than being cut off with the job.
#
# TWO FACTS A READER OF THIS SCRIPT NEEDS, because both have already cost a wrong ruling.
#
# 1. A DRAFT RELEASE IS INVISIBLE TO AN ANONYMOUS READ, AND ITS TAG IS A PLACEHOLDER. GitHub gives an
#    unpublished release the temporary tag untagged-<hash> until it is published, and GET
#    /releases/tags/<tag> answers 404 to a reader without write access while the release exists as a draft.
#    So a 404 on a release's tag means "not visible to this reader", never "gone". On 2026-12-31 that 404
#    was read as a deleted release and became a wrong ruling that the pipeline could lose a published
#    release mid-run; the draft was there the whole time, with twelve assets in it. Read drafts on the
#    signed-in releases page, which shows the Draft badge and the untagged tag.
#
# 2. THIS SCRIPT NEVER DELETES ANYTHING. Its give-up paths leave the draft exactly where it is: a release
#    that stays a draft is the safe direction, a half-served one is not. No workflow in the lucid desktop
#    family deletes a release or a tag either - measured 2026-12-31 by grepping lucid-desktop-release.yml
#    and the three leg workflows; the one release-deleting tool in this tree,
#    tools/release/replace-stale-draft.sh, is wired to nur-android.yml only. If a draft ever does
#    disappear, the cause is not in this family, and that is worth knowing before an hour is spent on it.
#
# usage: publish-wait.sh --tag TAG --need .exe,.AppImage,.deb [--checks 90] [--interval 30]
#                        [--siblings lucid-build-mac.yml,lucid-build-linux.yml] [--since ISO8601]
#                        [--job-budget-seconds 2400] [--reserve-seconds 120]
#                        publish-wait.sh --self-test
set -uo pipefail

# The wait's own bound. The deadline is the run's own start plus the job's budget, minus a reserve that
# leaves room for the lines this script prints and for the caller's publish step: a check that runs out
# of time must still be able to say so. No budget means no bound, which is what an interactive run wants.
deadline_for() { # start_epoch budget reserve -> epoch on stdout, empty when there is no bound
  awk -v s="$1" -v b="$2" -v r="$3" 'BEGIN { if (b == "" || b+0 <= 0) { print ""; exit } d = s + b - r; if (d < s) d = s; printf "%.0f\n", d }'
}
wait_expired() { # now deadline -> 0 (keep waiting) or 1 (out of time); no deadline never expires
  awk -v n="$1" -v d="$2" 'BEGIN { if (d == "") { print 0; exit } print (n+0 >= d+0) ? 1 : 0 }'
}

if [ "${1:-}" = "--self-test" ]; then
  # Four planted cases, including the one that can only fail: a bound that never expires is the same
  # defect as a check that cannot fail, so the expired case is asserted to be expired.
  st=0
  d="$(deadline_for 1000 2400 120)"
  [ "$d" = "3280" ] || { echo "self-test FAIL: deadline_for 1000 2400 120 gave '$d', wanted 3280"; st=1; }
  # Captured, then compared. A comparison whose operand is the substitution itself is decided by an
  # empty read: wait_expired prints nothing only when awk could not run, and "" = "0" is false, so the
  # case would report a FAIL for the wrong reason. The value is asserted first and compared second.
  got="$(wait_expired 3279 "$d")"
  [ -n "$got" ] || { echo "self-test FAIL: wait_expired printed nothing for a bounded wait"; st=1; }
  [ "$got" = "0" ] || { echo "self-test FAIL: one second before the deadline was treated as expired"; st=1; }
  got="$(wait_expired 3280 "$d")"
  [ "$got" = "1" ] || { echo "self-test FAIL: the deadline itself was not treated as expired"; st=1; }
  unbounded="$(deadline_for 1000 "" 120)"
  got="$(wait_expired 999999 "$unbounded")"
  [ "$got" = "0" ] || { echo "self-test FAIL: no budget given, and the wait still expired"; st=1; }
  d2="$(deadline_for 1000 60 120)"
  [ "$d2" = "1000" ] || { echo "self-test FAIL: a reserve larger than the budget gave '$d2', wanted the start itself"; st=1; }
  got="$(wait_expired 1000 "$d2")"
  [ "$got" = "1" ] || { echo "self-test FAIL: a reserve larger than the budget did not expire at once"; st=1; }
  # The bound, measured rather than described. Everything above is arithmetic on deadline_for and
  # wait_expired; none of it runs the loop. A wait that printed the right sentence and then ran out its
  # --checks would satisfy every case above and still hang a job until its timeout. This runs the loop
  # against a gh that never produces the asset, with a 3s budget and room for 8 checks at a 1s interval,
  # and lets the clock decide.
  tmpw=$(mktemp -d) || { echo "self-test FAIL: no temp dir"; st=1; }
  mkdir -p "$tmpw/bin"
  printf '#!/usr/bin/env bash\nexit 0\n' > "$tmpw/bin/gh"
  chmod +x "$tmpw/bin/gh"
  since_iso="$(date -u -d "@$(( $(date -u +%s) - 1 ))" +%Y-%m-%dT%H:%M:%SZ)"
  t0=$(cut -d' ' -f1 /proc/uptime)
  PATH="$tmpw/bin:$PATH" GITHUB_REPOSITORY=o/n bash "$0" --tag t --need x --checks 8 --interval 1 --since "$since_iso" --job-budget-seconds 3 --reserve-seconds 0 > "$tmpw/out.txt" 2>&1; wrc=$?
  elapsed=$(awk -v a="$t0" -v b="$(cut -d' ' -f1 /proc/uptime)" 'BEGIN{printf "%d", b-a}')
  # 3, not 1: a wait that never saw the asset did not measure anything, and this script's own ending says
  # so - "COULD-NOT-RUN: out of time, not out of checks", with "This is NOT a broken publish" under it. The
  # exit code has to agree with the sentence, or a caller reading 1 publishes nothing and tells a person
  # something failed. This case was written before the 0/1/3 rule and asserted 1 until run 48935409274.
  [ "$wrc" = "3" ] || { echo "self-test FAIL: a wait that never sees the asset exited $wrc, wanted 3 (could-not-measure: nothing failed, the asset is not there yet)"; st=1; }
  grep -q 'out of time, not out of checks' "$tmpw/out.txt" || { echo "self-test FAIL: the bounded wait did not say it ran out of time: $(tail -1 "$tmpw/out.txt")"; st=1; }
  [ "$elapsed" -le 4 ] || { echo "self-test FAIL: a 3s budget with --checks 8 at a 1s interval took ${elapsed}s to stop, so the check count was the bound and not the clock"; st=1; }
  # The other exit, so the two stay distinguishable. Without a case that asserts 1, moving the out-of-time
  # ending to 3 could quietly move every ending to 3 and this suite would still be green - the failure mode
  # that makes an exit code worthless. Same wait, same stub release with no asset, but a sibling leg that
  # concluded failure: that is a real failure, and the script names it and exits 1.
  mkdir -p "$tmpw/bin2"
  cat > "$tmpw/bin2/gh" <<'STUB'
#!/usr/bin/env bash
# release: no assets. run: one sibling, concluded failure. Everything else: nothing.
case "$1" in
  release) exit 0 ;;
  run) echo "123 completed failure" ;;
  api) echo "mac concluded cancelled after 0 step(s)" ;;
esac
exit 0
STUB
  chmod +x "$tmpw/bin2/gh"
  PATH="$tmpw/bin2:$PATH" GITHUB_REPOSITORY=o/n bash "$0" --tag t --need x --checks 8 --interval 1 --since "$since_iso" --siblings sibling.yml --job-budget-seconds 2400 --reserve-seconds 0 > "$tmpw/out2.txt" 2>&1; wrc2=$?
  [ "$wrc2" = "1" ] || { echo "self-test FAIL: a wait whose sibling concluded failure exited $wrc2, wanted 1 (a real failure, not an unknown)"; st=1; }
  grep -q 'BLOCKED: sibling.yml run 123 concluded failure' "$tmpw/out2.txt" || { echo "self-test FAIL: the sibling's failure was not named: $(tail -1 "$tmpw/out2.txt")"; st=1; }
  # A run that says failure while its only job says cancelled with no steps is the shape run 49366702963 had,
  # and the message has to carry both facts or a cancel reads as a failed build.
  grep -q 'its jobs: mac concluded cancelled after 0 step(s)' "$tmpw/out2.txt" || { echo "self-test FAIL: the sibling's job conclusions were not printed: $(tail -2 "$tmpw/out2.txt")"; st=1; }
  grep -q 'runner-side cancel, not a failure of the build' "$tmpw/out2.txt" || { echo "self-test FAIL: a job cancelled with no steps was not named as a runner-side cancel"; st=1; }
  rm -rf "$tmpw"
  [ "$st" = "0" ] && echo "self-test: the wait stops itself before the job's own timeout (2400s budget, 120s reserve), an unbounded wait never expires, a 3s budget stops a loop that could have run 8s and exits 3 because nothing failed, and a sibling that concluded failure exits 1"
  exit "$st"
fi

# gh is how this reads the release and every sibling run, and a machine without it would report an
# empty asset list - which is the same output as a release that is not there. Asserted, not assumed.
# An absent tool is could-not-run, exit 3, not a verdict about the release: a caller that reads 1 as
# "the release is not there" would be told something this script never measured.
command -v gh >/dev/null 2>&1 || { echo "COULD-NOT-RUN: publish-wait reads the release with gh, and gh is not on this machine, so nothing was measured"; exit 3; }


tag=""; need=""; checks=90; interval=30; siblings=""; since=""; budget=""; reserve=120""
while [ $# -gt 0 ]; do
  case "$1" in
    --tag) tag="$2"; shift 2 ;;
    --need) need="$2"; shift 2 ;;
    --checks) checks="$2"; shift 2 ;;
    --interval) interval="$2"; shift 2 ;;
    --siblings) siblings="$2"; shift 2 ;;
    --since) since="$2"; shift 2 ;;
    --job-budget-seconds) budget="$2"; shift 2 ;;
    --reserve-seconds) reserve="$2"; shift 2 ;;
    *) echo "FAIL: unknown argument $1"; exit 1 ;;
  esac
done
[ -n "$tag" ] || { echo "FAIL: nothing was compared: no --tag was given"; exit 1; }
[ -n "$need" ] || { echo "FAIL: nothing was compared: no --need was given"; exit 1; }
repo="${GITHUB_REPOSITORY:-aethongroup/aethon-desktop}"

if [ -z "$since" ]; then
  if [ -n "${GITHUB_RUN_ID:-}" ]; then
    # A run whose createdAt cannot be read widens the window rather than narrowing it: the line below
    # turns the empty read into 1970, and seeing more runs cannot make this wait report a publish that
    # did not happen.
    # no-fail: a failed read widens the window, and the next line is what turns the empty value into it.
    since="$(gh run view "$GITHUB_RUN_ID" --repo "$repo" --json createdAt --jq .createdAt 2>/dev/null || true)"
  fi
  [ -n "$since" ] || since="1970-01-01T00:00:00Z"
fi
start_epoch="$(date -u -d "$since" +%s 2>/dev/null || echo 0)"
# The clock this loop is bounded by, read once and then advanced by a monotonic source. Comparing two
# wall-clock readings is what makes a bounded wait unbounded: a step backwards moves the deadline away
# from the loop, so "out of time, not out of checks" never comes and a job hangs until the runner kills
# it. /proc/uptime cannot step. start_epoch stays the real epoch, because it is what the deadline is
# anchored to and what the sentences print; only the advance comes from uptime.
mono0="$(cut -d' ' -f1 /proc/uptime 2>/dev/null || echo "")"
now_epoch() { # the start epoch advanced by monotonic seconds
  if [ -n "$mono0" ]; then
    awk -v a="$start_epoch" -v b="$mono0" -v c="$(cut -d' ' -f1 /proc/uptime)" 'BEGIN{printf "%d", a + (c - b)}'
  else
    date -u +%s
  fi
}
# A bound measured from 1970 is not a bound: when the run's own start could not be read, the wait runs
# unbounded and says so, rather than failing at once on an arithmetic artefact of an empty read.
if [ -n "$budget" ] && [ "$start_epoch" -le 0 ]; then
  echo "publish-wait: no bound, because this run's createdAt could not be read (since=$since); --checks is the only limit"
  budget=""
fi
deadline="$(deadline_for "$start_epoch" "$budget" "$reserve")"
if [ -n "$deadline" ]; then
  left=$(( deadline - $(now_epoch) ))
  if [ "$left" -le 0 ]; then
    echo "FAIL: the job's own budget is already spent (start $since, budget ${budget}s, reserve ${reserve}s), so this wait would be cut off with the job and say nothing."
    echo "      Nothing is published; the release stays a draft. Fix the leg that is slow, or raise timeout-minutes and this budget together."
    exit 1
  fi
  echo "publish-wait: stopping itself by $(( deadline )) (epoch), which is $(( left ))s from now, so the job's own timeout never cuts the log off mid-wait"
fi
echo "publish-wait: tag=$tag need=$need watching since $since; siblings=${siblings:-none}"

not_started_printed=""
for i in $(seq 1 "$checks"); do
  # ONE LINE PER POLL. A waiting job that says nothing is indistinguishable from a stuck one to everyone but the
  # person staring at it: measured 2026-12-26, a run sat silent on one step for 86 minutes and the only reason
  # anyone knew was that someone was watching. The line carries the check, the elapsed minutes and what it watches.
  printf 'publish-wait: check %s/%s, %s minute(s) elapsed, watching %s\n' "$i" "$checks" "$(( i * interval / 60 ))" "$tag"
  # This is the poll. An empty read is either the release not existing yet or the call failing, and both
  # are the state the loop exists to wait out: the emptiness is what `missing` reports below, so
  # discarding the message loses no verdict.
  # no-fail: the emptiness is the thing being waited for and is reported by `missing` on this pass.
  names="$(gh release view "$tag" --repo "$repo" --json assets --jq '.assets[].name' 2>/dev/null || true)"
  missing=""
  for ext in ${need//,/ }; do
    printf '%s\n' "$names" | grep -q -- "$ext\$" || missing="$missing $ext"
  done
  if [ -z "$missing" ]; then
    echo "every needed asset is in $tag after $i check(s): $need"
    exit 0
  fi

  if [ -n "$siblings" ]; then
    for wf in ${siblings//,/ }; do
      line="$(gh run list --repo "$repo" --workflow "$wf" --limit 10 \
                --json databaseId,status,conclusion,createdAt \
                --jq "[.[] | select(.createdAt >= \"$since\")] | sort_by(.createdAt) | last | \"\\(.databaseId // \"-\") \\(.status // \"-\") \\(.conclusion // \"-\")\"" 2>/dev/null || true)"
      id="$(printf '%s' "$line" | awk '{print $1}')"
      st="$(printf '%s' "$line" | awk '{print $2}')"
      cc="$(printf '%s' "$line" | awk '{print $3}')"
      if [ -z "$id" ] || [ "$id" = "-" ]; then
        case "$not_started_printed" in *"$wf"*) ;; *)
          echo "waiting: $wf has not started a run since $since, so nothing about it can be measured yet"
          not_started_printed="$not_started_printed $wf" ;;
        esac
      elif [ "$cc" = "failure" ] || [ "$cc" = "cancelled" ] || [ "$cc" = "timed_out" ]; then
        echo "BLOCKED: $wf run $id concluded $cc, so $tag cannot complete. Nothing is published; the release stays a draft."
        # The run's conclusion is not the whole story, and on 14 December it was not even the true one for a
        # reader: run 49366702963 of lucid-build-mac.yml reports conclusion "failure" from the run API while
        # its only job reports "cancelled" with 0 steps and no retained log. Those two need different next
        # actions - a failed build is the product, a cancelled job with no steps is a runner that went away -
        # so each job's own conclusion is printed beside the run's, with how many steps it got through.
        jobs_line="$(gh api "repos/$repo/actions/runs/$id/jobs" \
          --jq '[.jobs[] | "\(.name) concluded \(.conclusion // .status) after \(.steps|length) step(s)"] | join("; ")' 2>/dev/null || true)"
        if [ -n "$jobs_line" ]; then
          echo "         its jobs: $jobs_line"
          case "$jobs_line" in
            *"cancelled after 0 step(s)"*)
              echo "         read that as a runner-side cancel, not a failure of the build: a job that never ran a step never built anything to be wrong" ;;
          esac
        else
          echo "         its jobs: could not be read, so this is the run's conclusion alone"
        fi
        echo "         the leg to read: https://github.com/$repo/actions/runs/$id"
        exit 1
      fi
    done
  fi

  if [ -n "$deadline" ]; then
    now="$(now_epoch)"
    expired="$(wait_expired "$now" "$deadline")"
    [ -n "$expired" ] || { echo "FAIL: the deadline could not be compared (wait_expired printed nothing for deadline '$deadline'), so this wait has no bound and will not stop itself"; exit 1; }
    if [ "$expired" = "1" ]; then
      echo "COULD-NOT-RUN: out of time, not out of checks. Still waiting for:${missing} after $(( now - start_epoch ))s of the job's ${budget}s budget."
      echo "      This is NOT a broken publish: nothing failed, the other platform's asset is not in the draft yet."
      echo "      Stopping here so this line exists: the job's own timeout would have cut the log off mid-wait and said nothing."
      echo "      The release is left as a draft so nothing half-served is published. Re-run this leg when the other one lands."
      exit 3
    fi
    nap=$(( deadline - now )); [ "$nap" -gt "$interval" ] && nap="$interval"; [ "$nap" -lt 1 ] && nap=1
  else
    nap="$interval"
  fi
  echo "waiting for:$missing (check $i/$checks${deadline:+, $(( deadline - $(now_epoch) ))s left in the job})"
  sleep "$nap"
done

echo "COULD-NOT-RUN: $tag never received every platform's asset in $checks checks; still waiting for:$missing"
echo "      Nothing failed and nothing was published: the other platform's asset is not in the draft yet."
echo "      the release is left as a draft so nothing half-served is published"
exit 3
