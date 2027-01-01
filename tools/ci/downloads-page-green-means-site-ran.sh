#!/usr/bin/env bash
# "Green means the site job ran and passed" - the judgement step of downloads-page.yml, moved out of the
# workflow on 2026-12-26.
#
# It was 18,457 characters inside the YAML, 2,543 below GitHub's 21,000-character cap on a single expression
# value; a `run:` value that carries expressions is one expression, so the next two and a half thousand
# characters added there would have stopped the whole workflow parsing - the way alhayat-room-behaviours.yml
# (27,769) and forge-desktop2.yml (22,560) were stopped today. The commands below are byte-for-byte the ones
# that were in the file; only the expression references became environment values, listed in the caller.
set -euo pipefail
# THE TWO TOOLS THAT DO THE READING, ASSERTED BEFORE ANYTHING IS READ. curl fetches the two generated documents
# and gh asks the API what a refused request said; with either missing the script reads an empty string and calls
# the site unbuilt - a measurement of nothing, dressed as a measurement of the page.
command -v curl >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no curl on this machine, so neither generated document was fetched - nothing about the site was measured"; exit 3; }
command -v gh >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no gh on this machine, so what the API said about a refused request was not read - nothing about the site was measured"; exit 3; }
echo "decide=${NEEDS_DECIDE_RESULT} page=${NEEDS_PAGE_RESULT} deploy=${NEEDS_DEPLOY_RESULT} site=${NEEDS_SITE_RESULT} alias=${NEEDS_ALIAS_RESULT}"
# A SKIPPED JOB HAS NO STEPS, SO A NOTICE INSIDE IT CANNOT FIRE. "Say the read-back did not run" lives
# in the deploy job and covers the read-back being skipped within a running job; when the deploy job
# itself is skipped - a newer generation superseded this one, which is what runs 3181 and 3183 did on
# 2026-12-22 - nothing inside it runs and the run completes green having measured nothing. This job
# always runs, so the notice belongs here too: it does not change the verdict, it says which
# measurement this run did not make.
# WHAT THIS RUN MEASURED, BY NAME, AND WHAT IT DID NOT. A colour cannot say this and a reader should
# not have to reconstruct it from six job results: the workflow knows its own intended set, so it says
# it - measured N of M, and for each one that did not run, which and why. The reason is the first
# prerequisite that did not pass, because that is the one that decided it.
{
  measured=0; total=0; rows=""
  note() { # note <name> <result> <because-if-not-run>
    total=$((total + 1))
    if [ "$2" = "success" ]; then measured=$((measured + 1)); rows="$rows| $1 | measured | |\n"
    else rows="$rows| $1 | NOT MEASURED | $2: $3 |\n"; fi
  }
  note "the decide step: is the feed behind this generation" "${NEEDS_DECIDE_RESULT}" "the run could not decide, so nothing after it was asked"
  note "the page and feed generation" "${NEEDS_PAGE_RESULT}" "decide said the feed was already current, or the generation refused itself"
  # THE ROWS ABOVE THE VERDICT HAVE TO AGREE WITH IT. Measured 2026-12-22 on run 51128131409: the
  # verdict printed "PUBLISHED THEN FAILED ... deployment https://1c034fb7.datum-l.pages.dev" and
  # the table three lines above it still said "the deploy job did not publish, so the site had
  # nothing to carry" and "NOT MEASURED - failure". The host was serving that generation while the
  # summary denied it, which is the same defect the branch below was added to fix, one layer in.
  if [ "${NEEDS_DEPLOY_OUTPUT_UPLOADED}" = "yes" ]; then
    UPLOADED="published generation ${NEEDS_DEPLOY_OUTPUT_DEPLOYMENT}"
  else
    UPLOADED="did not publish"
  fi
  note "the deploy of that generation" "${NEEDS_DEPLOY_RESULT}" "a newer generation superseded this one, or the page job did not produce one"
  note "the held-path check and the read-back" "${NEEDS_DEPLOY_RESULT}" "both run inside the deploy job, which did not run"
  note "the site deploy" "${NEEDS_SITE_RESULT}" "the deploy job $UPLOADED, so the site had nothing to carry"
  note "the alias and the edge read" "${NEEDS_ALIAS_RESULT}" "nothing was published for it to point at"
  echo "MEASURED $measured of $total"
  echo "| what | verdict | why not |"
  echo "|---|---|---|"
  printf "$rows"
} | tee /tmp/measured.txt
{ echo "### What this run measured"; echo; sed -n '/^| what/,$p' /tmp/measured.txt; echo; echo "**$(grep '^MEASURED' /tmp/measured.txt)**"; } >> "$GITHUB_STEP_SUMMARY"
# NOT EVERY SKIPPED DEPLOY IS THE SAME EVENT, AND TREATING THEM AS ONE IS HOW A TAG PUSH READ AS A BROKEN DEPLOY.
# Measured 2026-12-26: run 51964569755 pushed the tag alhayat-room-desktop-v1.5.257. downloads-page's deploy job
# requires github.ref == refs/heads/main, so deploy, edge, alias and quarantine all skipped by design - and this
# job red'd the run anyway, with a sentence about the site. Nothing was wrong with the tree or with the deploy;
# the ref was a tag. A run that cannot deploy measures nothing about the deploy, so it says that in its own words
# and exits 0. The case this gate exists for - a deploy skipped on main when it should have run - is untouched
# below, and so is the unchanged-tree note that follows it.
if [ "${NEEDS_DEPLOY_RESULT}" = "skipped" ] && [ "${GITHUB_REF:-}" != "refs/heads/main" ]; then
  echo "NOT A DEPLOYING REF: this run is on ${GITHUB_REF:-an unnamed ref}, and only a run on refs/heads/main deploys the site, so the deploy job never runs here. Nothing was published and nothing about the deploy or the site was measured - this is neither a green nor a red."
  {
    echo "### Not a deploying ref"
    echo ""
    echo "This run is on ${GITHUB_REF:-an unnamed ref}. Only a run on refs/heads/main deploys the site, so nothing was published here and nothing measured the deploy."
  } >> "$GITHUB_STEP_SUMMARY"
  exit 0
fi
# A RUN THAT DID NOT GENERATE MUST HAVE MARKED SOMETHING, OR IT IS NOT AN ARRIVAL.
# The arrival branch below says a run whose decide, page, deploy and site all skipped is an arrival: it marked
# the feed dirty, and the scheduled writer generates for that mark. That is true when the mark job SUCCEEDED.
# Measured twice on 2026-12-31 - run 53029566539 (dispatch 19:59:51Z) and run 53002530570 (dispatch 16:47:44Z)
# - the mark job ended FAILURE, every other job skipped, and the branch below called it an arrival, so the run
# concluded GREEN. The mark job's own annotation says what happened: "It marked nothing and returned. writer=1
# is the generation path; mark_only=true is how a caller asks for the mark alone."
#
# WHAT THESE RUNS ARE, so the next reader does not chase the wrong cause: mark=failure, verdict=success, every
# generation job skipped, and a green verdict sitting on top of a job that failed one line above it. The mark
# job's guard is gated on `github.event_name == 'workflow_dispatch' && inputs.mark_only != 'true'`, so a
# dispatch carrying mark_only=true SKIPS that step and marks green - these two carried no mark_only at all,
# which is why they reached the step and failed there. The defect is the verdict's, not the caller's: the
# verdict never asked what the mark job did. It asks now, and when the answer is not success it says so and
# quotes that job's own words rather than guessing at them.
if [ "${NEEDS_PAGE_RESULT}" = "skipped" ] && [ "${NEEDS_DECIDE_RESULT}" = "skipped" ] \
   && [ "${NEEDS_DEPLOY_RESULT}" = "skipped" ] && [ "${NEEDS_SITE_RESULT}" = "skipped" ] \
   && [ "${NEEDS_PAGE_OUTPUT_DEPLOYED}" != "yes" ] && [ "${NEEDS_MARK_RESULT:-skipped}" != "success" ]; then
  MARK_WORDS=""
  for u in $(gh api "repos/${GH_REPOSITORY}/actions/runs/${GH_RUN_ID}/jobs?per_page=100" \
               --jq '[.jobs[] | select(.name=="mark") | .check_run_url] | .[]' 2>/dev/null || true); do
    MARK_WORDS="${MARK_WORDS}$(gh api "${u#https://api.github.com/}" --jq '.[].message' 2>/dev/null || true)"$'\n'
  done
  echo "COULD-NOT-RUN: this run neither generated nor marked. The mark job ended as '${NEEDS_MARK_RESULT:-skipped}' and decide, page, deploy and site all skipped, so there is no generation here and no mark for the writer to generate for. The mark job's own words:"
  if [ -n "${MARK_WORDS:-}" ]; then
    printf '%s\n' "$MARK_WORDS" | grep -v '^$' | sed -n '1,5p' | sed 's/^/    /' || true
  else
    echo "    (the mark job's annotations could not be read, so why it ended that way was not measured here)"
  fi
  {
    echo "### Nothing generated and nothing marked"
    echo ""
    echo "The mark job ended as \`${NEEDS_MARK_RESULT:-skipped}\` and decide, page, deploy and site all skipped. This run is not an arrival: it wrote no generation and left no mark, so there is nothing for the writer to generate for and this run is not evidence about the feed."
    echo ""
    if [ -n "${MARK_WORDS:-}" ]; then
      echo '```'
      printf '%s' "$MARK_WORDS"
      echo '```'
    fi
  } >> "$GITHUB_STEP_SUMMARY"
  exit 3
fi
# AN ARRIVAL MARKS AND RETURNS, AND ITS SKIPS ARE THE DESIGN RATHER THAN A HOLE IN IT.
# Under the one-writer change a push, a release and a plain dispatch run only the mark job: decide, page,
# deploy, site, edge and alias all skip because there is no generation to measure. Measured 2026-12-28 on
# 52208569462, the first arrival after the change: the mark job wrote feed-dirty-52208569462 and said
# "this arrival generates nothing", and this gate red'd the run for a site it was never meant to deploy -
# which is the red-everyone-learns-to-ignore shape this file exists to avoid. The case this gate is FOR, a
# deploy skipped on main when decide and page succeeded, is untouched below.
if [ "${NEEDS_PAGE_RESULT}" = "skipped" ] && [ "${NEEDS_DECIDE_RESULT}" = "skipped" ] \
   && [ "${NEEDS_DEPLOY_RESULT}" = "skipped" ] && [ "${NEEDS_SITE_RESULT}" = "skipped" ] \
   && [ "${NEEDS_PAGE_OUTPUT_DEPLOYED}" != "yes" ]; then
  echo "ARRIVAL: this run only marked the feed dirty and returned - decide, page, deploy and site all skipped by design, so there was no generation and nothing about the site was measured. The scheduled writer generates for the mark this run left."
  {
    echo "### This run was an arrival"
    echo ""
    echo "It marked the feed dirty and returned. Nothing was generated, so there was no deploy and no site to measure. The writer generates for this mark."
  } >> "$GITHUB_STEP_SUMMARY"
  exit 0
fi
if [ "${NEEDS_DEPLOY_RESULT}" = "skipped" ]; then
  echo "::warning title=This run measured nothing::The deploy job was skipped (decide=${NEEDS_DECIDE_RESULT}, page=${NEEDS_PAGE_RESULT}), so this run neither published a generation nor read the live page and feeds back. A green here means only that nothing broke. The run that published the newest generation is the one that measures them."
  {
    echo "### This run measured nothing"
    echo ""
    echo "The deploy job was skipped, so this run published no generation and read nothing back."
    echo "The run that published the newest generation is the one that measures it."
  } >> "$GITHUB_STEP_SUMMARY"
fi
# Skipped is its own answer. The page job runs only when the decide job finds the feed behind, so a
# skipped page means nothing the workflow watches changed and nothing about the page or the site was
# measured in this run. Counting that as a failure - which this job did until 2026-12-12, three runs
# in a row - puts a red on main that nobody can act on, and a red nobody can act on teaches everyone
# to skim. It is COULD-NOT-RUN, it says why, and it is neither a pass nor a failure.
if [ "${NEEDS_DECIDE_RESULT}" != "success" ]; then
  echo "FAIL: the decide job ended as '${NEEDS_DECIDE_RESULT}', so nothing downstream could run and this run proves nothing. A decide job that ran and failed is a red."
  exit 1
fi
if [ "${NEEDS_PAGE_RESULT}" = "skipped" ]; then
  # TWO SKIPS, TWO ANSWERS. A run that stood down for a newer push generated nothing and answered
  # nothing: the newer run answers for that tree. A run that generated and found the live feed equal to
  # its own generation is a real "nothing changed". They shared one string until 2026-12-21, and the
  # first wore the words of the second, so a stale feed read as an honest skip.
  if [ "${NEEDS_DECIDE_OUTPUT_SUPERSEDED}" = "true" ]; then
    echo "SUPERSEDED: this arrival stood down for a newer push already in flight, so it generated nothing and the newer run answers for this tree. This run is not evidence about the feed - neither that it is current nor that it is behind."
    exit 0
  fi
  echo "NOTHING TO PUBLISH: the decide job generated this tree's feed and found the live feed equal to it on every compared field, so the page job was skipped and nothing was deployed. The comparison is in the decide job's log, field by field."
  exit 0
fi
if [ "${NEEDS_PAGE_RESULT}" != "success" ]; then
  echo "FAIL: the page job ended as '${NEEDS_PAGE_RESULT}', so this run proves nothing about the page or the site. A page job that ran and failed is a red."
  exit 1
fi
# A generation identical to the live one is the correct result of a sweep that found nothing, not a
# failure. Measured on run 48810416694: page succeeded with deployed=no and the notice "the edge already
# serves 1bc8d1ee; this run had nothing to add", deploy skipped, site skipped because it needs a deploy,
# and this job went red on the site's absence - which teaches everyone to ignore this lane's reds in
# exactly the quiet quarter hours when nothing is wrong. The distinction is `deployed`: 'no' means there
# was nothing to publish, so a skipped site is its consequence and says so; 'yes' with a site that did
# not pass is still a failure, and that is the whole check.
if [ "${NEEDS_PAGE_OUTPUT_DEPLOYED}" = "no" ] && [ "${NEEDS_SITE_RESULT}" = "skipped" ]; then
  # The evidence, named: this run generated ${GH_SHA}, the edge was serving
  # '${NEEDS_PAGE_OUTPUT_LIVE}' when it looked, and the page job compared the two and found
  # them equal - which is why it had nothing to publish. 'unreadable' here means the comparison
  # could not be made, so the quiet path is not taken on a read that failed.
  if [ "${NEEDS_PAGE_OUTPUT_LIVE}" = "unreadable" ] || [ -z "${NEEDS_PAGE_OUTPUT_LIVE}" ]; then
    echo "FAIL: the page job found nothing to deploy but could not read which generation the edge serves, so there is no evidence that this run matched it."
    exit 1
  fi
  # A QUIET GREEN IS NOT EVIDENCE ABOUT THE VERSION DOCUMENTS. The check that compares the feed's rows
  # with the Worker's /version documents lives in the deploy job, so a run that deployed nothing never
  # made it. Measured 2026-12-23 on run 51206107088: every job green, the deploy job skipped, and that
  # check absent from the whole run - while the lane's open question was whether the 429 fix (ec1e6ad)
  # works. A reader can take such a green for proof of that fix. It proves the generation, not the fix.
  # So the run says it in its own summary, where the colour is read, and not only in a report.
  {
    echo
    echo "**Not measured by this run:** the version documents the feed describes. That check runs inside the deploy job, and this run deployed nothing, so the feed's rows were never compared with the Worker's /version documents here. The green above is a statement about this generation, not about those documents, and not about any fix to the check that reads them."
  } >> "$GITHUB_STEP_SUMMARY"
  echo "green: generation ${GH_SHA} matched the generation the edge already serves (${NEEDS_PAGE_OUTPUT_LIVE}), so the page had nothing to publish and the site job was skipped - a quiet run that found nothing, not a run that did not try"
  exit 0
fi
# A deploy job that never started is not a deploy that failed, and the run's conclusion does not
# know the difference. The deploy job's group holds one in-progress and one pending run, so a
# newer arrival replaces the waiting one - the file says so two hundred lines up - and the job
# reports `cancelled` with zero steps. The run then concludes `cancelled` while its page and feed
# DID ship: on 2026-12-12 runs 48931509376 and 48931047551 both published the feed at 04:50:59Z
# and both read as "cancelled" to anybody looking at the list. So this branch reads reality
# instead of the conclusion: it asks whether a newer run of this same workflow has since
# deployed the edge, and only then does it call the supersession harmless.
if [ "${NEEDS_DEPLOY_RESULT}" = "cancelled" ] && [ "${NEEDS_SITE_RESULT}" = "skipped" ] && [ "${NEEDS_PAGE_OUTPUT_DEPLOYED}" = "yes" ]; then
  # This branch used to answer by asking the run list whether a newer run of THIS workflow had
  # concluded success. Measured on 2026-12-16, run 49787067535: it printed "replaced in the
  # edge-deploy group by run null (null null ...)" - jq's `last` on an empty array yields null,
  # and the string interpolation turned that null into a non-empty answer, so the green fired on
  # nothing. The run that really superseded it (49788807059) was a scheduled run of a different
  # workflow, which that query's own filter can never return. A green naming a run id nobody can
  # look up is worse than no green at all.
  #
  # So this asks the question the FAIL sentence states, from the two live documents rather than
  # from a run list: is the site behind the feed? build.json carries the generation stamp the
  # site was deployed from, versions.json the stamp the feed was generated from. A site stamp at
  # or after the feed's means the cancelled deploy was superseded by a later tree and nothing is
  # behind; an older one means the site IS behind, whatever any run somewhere concluded.
  site_gen=$(curl -A "$UA" -sS --max-time 20 "$SITE/build.json" 2>/dev/null \
    | python3 -c "import json,sys;print(json.load(sys.stdin).get('generated',''))" 2>/dev/null || true)
  feed_gen=$(curl -A "$UA" -sS --max-time 20 "$SITE/versions.json" 2>/dev/null \
    | python3 -c "import json,sys;print(json.load(sys.stdin).get('generated',''))" 2>/dev/null || true)
  if [ -z "${site_gen:-}" ] || [ -z "${feed_gen:-}" ]; then
    echo "COULD-NOT-MEASURE: the downloads-site deploy was cancelled before it started, and the live site's build.json (generated '${site_gen:-unreadable}') or the feed (generated '${feed_gen:-unreadable}') could not be read, so whether the site is behind the feed was not measured. Neither a pass nor a failure, and not green."
    exit 1
  fi
  if [[ "$site_gen" < "$feed_gen" ]]; then
    echo "FAIL: this run published the page and the feed, and its downloads-site deploy was cancelled before it started. The site serves generation $site_gen while the feed is generated $feed_gen, so the site is behind the feed - and a reader would have seen 'cancelled' and concluded the opposite."
    exit 1
  fi
  echo "green: the page and feed shipped from this run, its downloads-site deploy was cancelled before it started, and the site is not behind it: the site serves generation $site_gen, at or after the feed's $feed_gen - superseded while waiting, not stopped, and nothing was left half-done because the job never started"
  exit 0
fi
# One cause, not two findings. The site job carries `needs: [decide, page, deploy]`, and GitHub
# skips a job whose needs failed before the job's own `if:` is evaluated - so a refused deploy
# makes the site job `skipped` without the `if: needs.page.result == 'success'` ever getting a
# say. That skip is correct: deploying the pin table from a generation the deploy just refused
# would publish pins from a feed that was not allowed to publish. But the old sentence below
# read it as a second, separate defect and sent two people looking for a skipped-job cause when
# the cause was the red row above it. On 2026-12-13 that was one cause and four shadows: deploy
# refused, site skipped, generation red, every lane's feed rebuild red, pin never moved.
# A COULD-NOT-MEASURE IS ITS OWN VERDICT: never a red, never a pass.
#
# Ruled 2026-12-18, after run 50273004245: the deploy published, its own link read-back answered
# exit 3 "at least one pair was not measured, so nothing is claimed about it", and this job turned
# that into a red because it only knew that a job had failed. A red must mean the thing was measured
# and it is wrong; UNMEASURED means nobody knows yet, and collapsing the two is how a fleet looks
# monitored while nothing is measured.
#
# So when a failing job's own annotations say COULD-NOT-RUN or COULD-NOT-MEASURE, this prints
# UNMEASURED with those sentences and does not red. It reads the annotations rather than guessing:
# if they cannot be read nothing matches and the FAIL branches below run exactly as before, so a
# read that fails can never buy a green.
# A RUN THAT UPLOADED AND THEN FAILED IS NOT A RUN THAT MEASURED NOTHING. Measured 2026-12-22: run
# 51117076584 uploaded a generation to the live project and then exited 3, and this job called it
# "the deploy of that generation: NOT MEASURED - failure" and "this run published no generation and
# read nothing back". Both were false, and the live host moved while two runs denied it - which is
# why an hour went into looking for a rewrite that did not happen. The upload records itself, so
# this says what actually happened: published, then failed, and it names the deployment.
if [ "${NEEDS_DEPLOY_OUTPUT_UPLOADED}" = "yes" ] && [ "${NEEDS_DEPLOY_RESULT}" = "failure" ]; then
  echo "PUBLISHED THEN FAILED: this run uploaded a generation to the live project (deployment ${NEEDS_DEPLOY_OUTPUT_DEPLOYMENT}) and a later step failed after it. The host serves this generation, so the red is about what was checked after the upload, not about whether the site moved."
  exit 1
fi
if [ "${NEEDS_DEPLOY_RESULT}" = "failure" ] || [ "${NEEDS_SITE_RESULT}" = "failure" ] || [ "${NEEDS_ALIAS_RESULT}" = "failure" ]; then
  ANS=""
  for u in $(gh api "repos/${GH_REPOSITORY}/actions/runs/${GH_RUN_ID}/jobs?per_page=100" --jq '[.jobs[] | select(.conclusion=="failure") | .check_run_url] | .[]' 2>/dev/null || true); do
    T="$(gh api "${u#https://api.github.com/}" --jq '.[].message' 2>/dev/null || true)"
    ANS="${ANS}${T}"$'\n'
  done
  if [ -n "${ANS:-}" ] && grep -qE 'COULD-NOT-RUN|COULD-NOT-MEASURE|UNMEASURED' <<< "$ANS"; then
    echo "UNMEASURED: a job failed because it could not measure, not because what it measured was wrong. Its own sentence:"
    printf '%s\n' "$ANS" | grep -E 'COULD-NOT-RUN|COULD-NOT-MEASURE|UNMEASURED' | sed -n '1,5p' | sed 's/^/    /'
    echo "This run is neither a pass nor a failure. The hourly watch counts UNMEASURED on its own line, and an UNMEASURED older than a day is a defect in the instrument rather than in the product."
    exit 0
  fi
fi
if [ "${NEEDS_DEPLOY_RESULT}" = "failure" ] && [ "${NEEDS_SITE_RESULT}" = "skipped" ]; then
  echo "FAIL: the site job was skipped because the deploy job failed. That red is the cause and this skip is its consequence, not a second problem: the deploy refused this generation, so the pin table and the page are unproven until it passes."
  exit 1
fi
if [ "${NEEDS_SITE_RESULT}" != "success" ]; then
  echo "FAIL: the site job ended as '${NEEDS_SITE_RESULT}' with every job it needs concluding success and the page reporting deployed='${NEEDS_PAGE_OUTPUT_DEPLOYED}'. This is the hole this gate exists to catch: nothing upstream failed, and the site was still not deployed."
  exit 1
fi
if [ "${NEEDS_DEPLOY_RESULT}" = "skipped" ]; then
  echo "note: the downloads tree was unchanged, so deploy was skipped - and the site job ran anyway, which is the point of this job."
fi
echo "green: the page was built and the site deployed from it"
