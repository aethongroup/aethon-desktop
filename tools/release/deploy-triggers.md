# Which deploys fire themselves, and which wait for a person

**Next: generate this file instead of maintaining it.** A hand-kept map of something that changes
automatically is a map that is wrong within a week, and this one was written by hand twice in one night
because four workflows changed under it. The table should be an output: a script that reads `on:` from
every workflow in every repository this fleet ships from, asks the Actions API for the last
push-started run per workflow, and writes the sections below. Then "how to re-measure" is a command
rather than a paragraph of instructions, and the file cannot disagree with the workflows because it was
made from them. Not built as of 2026-12-11 05:57 EET; the measurements below are hand reads and say so
where they were corrected.

Measured 2026-12-11 between 03:25 and 03:40 EET, from the workflow files at main, the runs API
(event-filtered per workflow) and the Cloudflare Pages projects API. Not from memory, and not from
the names of the workflows. Re-read and corrected at 05:43 EET the same morning: the deploy side of
the open question below was answered by a second read, and three rows had moved.

**The rule this file exists to answer.** "Every update ships to web, Android and desktop without
asking" is a property of workflow triggers, not of git. A deploy that only runs when somebody
presses a button makes that rule true on the days somebody remembered, and a site one deploy behind
looks exactly like a site with nothing new to ship.

## The structural fact

On the Cloudflare account the deploy token can read (10 projects: aethon-eon, alhayat, cortex-datum,
datum-dl, datumhq, kelmo, lucid-aethon, majlisrooms, nur, orion), every project has
`source.type: direct` and every latest deployment has `deployment_trigger.type: ad_hoc`. No project
has a git integration, so a push never deploys a site by itself. A push deploys a site only when a
workflow with a push trigger runs wrangler.

The first read reached 10 of the 34 Pages projects in hosts.md through the projects-list endpoint and
concluded the rest sat on an account this token could not read. That conclusion was wrong, and the
second read is the correction: **a deployment record is readable per project by name**, and with the
same aethon-pages-deploy token every host that matters answers - aethonforge, almahdy-store,
redline-monitor, datum-legal, and alhayat and nur as well. The last two are the project names behind
alhayat-789.pages.dev and nur-bpc.pages.dev; a query by hostname answers "project not found", which
reads as a permission wall and is a naming mistake on the same account. Every one of them records
trigger=ad_hoc, so the structural fact is not a 10-project fact but a fleet fact.

**The deploy side is closed.** There is no host left whose newest deployment could not be read. What
is open is FORGE's single publisher, below.

## Push deploys the site

    CORTEX   cortex-datum    aethon-desktop/.github/workflows/cortex-web-deploy.yml
                              push to main, paths cortex/site-src/public/**, cortex/site-src/functions/**,
                              tools/release/deploy-cortex.sh, the workflow; dispatch kept
                              last push-started run 2026-12-11T03:23:40Z 93ec7dd success

    EON      aethon-eon      aethongroup/eon/.github/workflows/site-deploy.yml
                              push to main; dispatch kept
                              last push-started run 2026-12-11T03:23:48Z 6dd68e9 success

    PRISM    prism-axd       aethon-desktop/.github/workflows/prism-web-deploy.yml
                              push to main, paths prism/desk-src/**, tools/release/deploy-prism.sh,
                              tools/release/build-id.py, the workflow; dispatch kept
                              added 2026-12-11 (1f6f268); first push-started run 03:37:47Z on 4bb0210

    ORION    orion-2t5       aethongroup/orion-web/.github/workflows/orion-web-deploy.yml
                              push to main, no path filter because the whole tree is the site;
                              dispatch kept with an optional note
                              added 2026-12-11 (orion-web 92e4cbb); same tools/ship.sh, same gates,
                              plus the three facts the script cannot see: the tree is the commit the
                              run was created for, the token is readable before anything is stamped,
                              and the pushed commit is in the history that shipped. The ship's own
                              stamp commit is skipped by its author so a ship cannot trigger a ship.
                              aethon-desktop's orion-web-ship.yml is removed in the same work: it was
                              the second publisher of one tree, which is the hazard FORGE's header
                              names, and a fallback nobody exercises has already drifted.

    LUCID    lucid-aethon    aethon-desktop/.github/workflows/lucid-web-deploy.yml
                              push to main, paths lucid-web/**, tools/release/site-zip.mjs,
                              tools/release/verify-site.mjs, tools/release/lucid-build-line.mjs, the
                              workflow; dispatch kept (expect_present/expect_absent required there)
                              added 2026-12-11 (110a8afc, 03:32Z); for its first ten minutes 0 of its
                              75 runs were push-started, because no push had touched lucid-web/** and
                              its path list did not include the workflow file itself - so the commit that
                              added the trigger could not fire it, which every other push trigger in the
                              fleet can do (CORTEX, PRISM, IDENT and ORION each fired on the commit that
                              added them). Fixed 2026-12-11, and that fix was the first test:
                              run 48708006207, event=push, 13f40efd -> 1f91a0d6, success in 8m53s
                              (03:44:11Z to 03:53:04Z), every step green and the voice gate skipped as
                              designed. The deployment it published is 2026-12-11T03:45:51Z, commit
                              1f91a0d6, so the site moved forward on a push for the first time; the
                              deploy before it was 01:54:51Z by dispatch.

## Event-driven, not push

    Download page and feeds   datum-dl   downloads-page.yml
                              release published + daily schedule + dispatch; never a push
    Download router (worker)  -          dl-worker-push-deploy.yml; push, last 2026-12-11T01:55:19Z f645abf

## Manual dispatch only - a workflow that has never been started by a push

    DATUM HQ datumhq         datumhq-deploy.yml        last dispatch 2026-12-10T15:58:28Z; the real path is this lane's tools/deploy.sh
    FORGE    aethonforge     aethongroup/forge/.github/workflows/forge-ship.yml
                                                       dispatch only, and deploy is an opt-in input defaulting to false
                                                       last dispatch 2026-12-09T06:09:57Z success (run 48241565852)
                                                       its header says CI is a parity check, not a second deployer

### FORGE publishes only when a human runs ship.sh

That is the row, and the row is worse than its date. The live site was published at
2026-12-11T00:31:50Z from commit a61374e2, whose own message is "build: forge-vab8b440 deployed to
aethonforge.pages.dev" - eleven hours after the last recorded ship, and not from the workflow. So the
publisher of record and the publisher that acted are two different things, and the one that acted left
no run, no log and no gate record. Its header is right about the hazard ("two things that can publish
the same product are two things that can disagree"); what is missing is a single publisher that is also
the one people actually use. Making forge-ship.yml that publisher, and dropping the sandbox path to a
local preview, changes how the product is released and needs the owner's agreement rather than a
commit. The proposal is `forge-single-publisher.md`, and it opens with this finding rather than with
tidiness: a publish nobody can audit is not a publish.

## No deploy workflow at all - deployed ad hoc from somebody's working copy

Five hosts, with their newest production deployment read per project at 03:41Z. hosts.md carries the
full table and the details; these are the rows that belong beside the triggers.

    alhayat-789.pages.dev        project alhayat           2026-12-11T03:38:27Z  fd117ed2
    nur-bpc.pages.dev            project nur               2026-12-11T03:38:35Z  22d955e8
    almahdy-store.pages.dev      project almahdy-store     2026-12-11T00:42:10Z  5cb6ef56
    datum-legal.pages.dev        project datum-legal       2026-12-11T01:35:09Z  5330cd16
    redline-monitor.pages.dev    project redline-monitor   2026-12-09T23:50:26Z  cf749f64

Left without workflows deliberately: every one was deployed by hand within the two hours before this
was written, so the live risk is a lane that stops rather than a lane that forgets, and five new
workflows tonight would be the least valuable hour available.

## Two headers that asserted a blocker that had expired

aethon-desktop's orion-web-ship.yml said "the private aethongroup/orion-web" and "orion-web's own
Actions cannot start a job... private-repository minutes need paid capacity". orion-web's
api-handlers.yml said the same, and was dispatch-only for that reason. Both were true when written on
2026-12-10. The repository became public at 2026-12-10T11:02:53Z, and on 2026-12-11 fifteen
push-started runs of brand-terms-parity recorded eight steps each and passed. Both headers are
corrected. A stale blocker is worse than no note: it tells the next reader not to look, and this file
had inherited it in the sentence that said orion-web could not host its own deploy.

## Wired but unreachable, and standing red

Two shapes that are not the same question as "does a push start it", and that both make a gate
untrustworthy. Measured 2026-12-11 03:5xZ by reading every repo's last 100 runs (two pages) and
counting the trailing run of failures per workflow; a workflow is listed here at three or more in a
row, all from the same workflow and the same cause.

Wired but unreachable: the caller names a real workflow and nothing runs.

    downloads-page.yml  ->  gh workflow run deploy.yml --repo aethongroup/datumhq
      datumhq has one workflow, auth-clients.yml. It had a deploy.yml until 2026-12-11 01:42:54Z,
      when 9cd10ee deleted it: "delete the CI deploy workflow: it could never run, and it taught
      people to ignore red / Private-repo Actions minutes are blocked on the account." datumhq is a
      private repository, and a dispatched run there is refused before its first step:
      "The job was not started because recent account payments have failed or your spending limit
      needs to be increased." Measured again at 03:53Z by re-adding the workflow, dispatching it and
      reading the annotation, then reverting (ad079b5). So the caller's rebuild step cannot be made
      to reach anything until the account can run private-repo Actions: the fix is either minutes,
      or running that deploy inside a public repo that checks datumhq out with RELEASE_TOKEN. The
      caller hides the problem meanwhile: its site job is skipped on workflow_dispatch, so a manual
      run of the caller is green.

Standing red: failing on every run for a long time, same cause, so the red X has stopped meaning
anything to whoever reads the list.

    49/49  overdrive          .github/workflows/palette.yml            push
    26/34  sentrix            .github/workflows/ci.yml                 push   (job: test)
    20/55  eon                .github/workflows/hygiene.yml            push+dispatch+cron
            job i18n-gate: "FAIL language-missing-keys (288)" - 288 untranslated keys across locales
              That count mixes three kinds and only one of them is a fill: a key the source declares
              that a pack does not carry (fill work); a key the code asks for that the source never
              declares (a source defect - no fill can reach it, and one example, "The call limit
              could not be checked.", exists in no pack and in no source line); and strings the
              scanner picked out of fixtures under tools/, which are not product keys at all. The
              durable fix for the third is for the scanner to skip tools/, because every instrument
              there carries example strings - rewriting the fixtures one at a time is the wrong
              repair. Two instances were removed on 2026-12-11 (i18n_roundtrip_prover.mjs) and one
              remains by choice in i18n_route_fill.mjs, whose self-test depends on that exact pair
              of strings; the check should stop counting them, not the strings should change.
    18/91  overdrive          .github/workflows/build.yml              push
    17/21  overdrive          .github/workflows/i18n-gate.yml          push
    12/16  datumhq            .github/workflows/deploy.yml            dispatch (deleted; billing, above)
    12/12  bench-alhayat      .github/workflows/alhayat-deploy.yml     push
    10/20  almahdy            .github/workflows/apk.yml                push
     7/7   overdrive          .github/workflows/android-safearea.yml   dispatch
     6/6   prism              .github/workflows/prism-open-mark.yml    push
            job check: "FAIL: index.html has no static #prismBoot block for the mark"
     6/6   overdrive          .github/workflows/android-e2e.yml        dispatch
     5/5   aethon-desktop     .github/workflows/feed-on-release.yml    release+workflow_run
            job refresh: "It did not read the route, so it cannot say the Worker is stale"
     5/5   aethon-desktop     .github/workflows/dl-route-watch.yml     push+release
            job watch: routes that do not answer with a release asset
     5/5   bench-alhayat      .github/workflows/alhayat-apk.yml        dispatch
     4/4   lucid-desktop-agent .github/workflows/windows-verify.yml    dispatch+push
     3/3   datumhq            .github/workflows/auth-clients.yml      cron+dispatch
     3/3   forge              .github/workflows/forge-daily-sweep.yml cron+dispatch
     4/150  orion-os          .github/workflows/build-iso.yml         push
            job build, 2h39m per run: "ERROR: failed: android-binder-nodes firstboot-no-network
            firstboot-network files-open-exe" - the ISO builds, the first-boot probe fails in the VM,
            and the Wine rows after it are all unproven because Windows support failed first. This one
            costs two and a half hours of runner per push to say the same thing.
     3/7   overdrive          .github/workflows/android-locale.yml    dispatch

The three worth acting on first are the ones that fire on push in a repo people are still pushing
to: eon's i18n-gate (20), bench-alhayat's alhayat-deploy (12), and aethon-desktop's dl-route-watch
(5). The rest are either a single repo nobody has touched since 2026-12-10 (overdrive accounts for
six of the nineteen) or a dispatch-only workflow that only goes red when somebody asks it to.

## What the reds of 11 December actually were

Counted by reading the failed job's log for every failure created after 06:10Z that day, 32 runs, and
classifying the named cause:

    19  "Gate red reaches a person" turning a cancelled subject run into a red of its own
     3  a spent API quota: "x-ratelimit-remaining=0", in derive-downloads.mjs and the workflows that
        call it (fixed in 80f00ec: a quota that resets more than a minute away is now could-not-run
        and prints the reset time)
    10  a product or gate red, which is the only group that is a finding about the product

The lesson is not that the fleet is broken. It is that two of the three largest groups are the
instruments talking about themselves, and a reader who treats the red count as a product signal is
reading mostly noise. Before believing a red in this repo, find out which of the three it is.

## Never green, and red since a given afternoon

A red is two different things depending on whether the check has ever passed. One that has never
passed has no evidence it can pass, and its red says nothing about the product; one that passed
until a specific afternoon points at that afternoon. Counted once here instead of carried as a red
on every push. Measured 2026-12-11 06:4xZ: every aethon-desktop workflow that had at least one
failure since midnight (23 of 435 workflows, 800 runs), then its whole run history, up to 500 runs
each, counting conclusions.

Never green, zero successes in its entire history:

    111 runs   lucid-island-verify                    0 success, 85 failure, 15 cancelled
      2 runs   Published assets are immutable          0 success (asset-immutability.yml)
      2 runs   Published Windows installers sweep      0 success (diagnostic)

The first is the one that matters: 111 attempts and no green is either impossible or testing
nothing, and either way it is not a red. The two-run diagnostics are listed so the count is honest,
not because they are wrong yet.

Red since an afternoon, was green and then stopped, same cause on every run since:

    The deployed console is the one in the repo   .github/workflows/console-drift.yml
      last green  2026-12-08T10:44:14Z  run 48042750840  lucid-web-v806
      first red   2026-12-08T11:13:19Z  run 48047591444  prism 1.0.100: payload v138 on web v267
      121 runs since, none green:
        "DRIFT: the deployed sentrix script is 1276214 bytes and
         sentrix-engine/deployed/worker.mjs is 1137500 bytes"
      The pair of run ids is the lead: something happened to the live sentrix script or to the
      committed bundle between those two runs on 8 December, and the committed baseline's own
      PROVENANCE.md still describes the 979,227-byte script fetched on 7 December.

    Refresh the feeds when a release is published   .github/workflows/feed-on-release.yml
      42 failures of 73 runs today, 123 green in its history: a release hook that flaps, not
      scenery, and the reason it is reported as a standing red rather than counted here.

The other twenty workflows that were red today have all been green at some point in the history
scanned, so each is a state change about a product, not a fact about a check.

To recount: `GET /repos/<owner>/<repo>/actions/runs?created=>=YYYY-MM-DDT00:00:00Z&per_page=100`
grouped by `workflow_id` gives the red-today set; then
`GET /repos/<owner>/<repo>/actions/workflows/<id>/runs?per_page=100&page=N` over the whole history
gives the conclusion counts. A workflow whose success count is zero across every page is the
never-green set.

## The API budget, and instruments that can lie under load

A gate whose job is to read run state can fail because the account's API budget is gone, and that
failure looks exactly like a verdict. Seen once, measured:

    2026-12-11T06:44:46Z  run 48730485719  "Hygiene coverage record" on 38c4510
      gh: API rate limit exceeded for installation. ... (HTTP 403)
      FAIL: could not read this workflow's runs, so no supersession could be recorded
      its seven-case self-test had passed immediately before, so the instrument was sound and the
      budget was not

The budget that ran out is the GitHub App installation's, shared by every workflow in the org that
reads the API, and the fleet spends it hard: 426 workflow files here, and "Gate red reaches a person"
alone ran 116 times today. The agent's own personal token is a different budget - 2,948 of 5,000
remaining at 06:45Z - so a green scan beside a red workflow is not a contradiction, and a 403 in one
says nothing about the other.

Which instruments can lie under load, read statically from the tree at 38c4510: of 426 workflow
files, 33 read run state (`gh run view|list|watch|download`, `/actions/runs`, `gh workflow view`).
For each, its own steps and every script it names by path were read for two things: whether it names
the limit or a 403 at all, and whether it says "could not read" / could-not-run instead of a verdict.

     9  name both, so a 403 becomes could-not-run rather than red
        cortex-site-behind, dl-worker-deploy, dl-worker-push-deploy, feed-on-release, forge-desktop2,
        nur-android, orion-android, release-payload, stash-release
     5  matched the limit only in text, and on inspection handled none of it
        dl-route-watch, downloads-page, feed-freshness, stash-android-emu, stash-share-twice
        (see below: five real defects, none of them a limit branch)
     7  say "could not read" but never name a 403 - they handle the shape, not this cause
        almahdy-android, forge-mac-1017, gate-red-reaches-a-person, installer-run-check,
        lucid-control-gate, lucid-site-guard, web-drift
    12  name neither, so under load they are indistinguishable from a product failure
        apk-smoke-test, ident-payload-probe, lucid-diag-mac-launch, lucid-diag-oneclick,
        lucid-installer-only, lucid-installer-rate, lucid-island-android-device,
        lucid-uninstall-footprint, nur-android-device, omniverse-desktop19, orion-diagnose,
        release-token-probe

The twelve at the bottom are mostly diagnostics that fetch an artifact or a log rather than gating
on the answer, so a refused read fails an action instead of publishing a verdict. That is why they
are left alone: widening them would be churn, not safety.

The five in the middle group turned out to be a text match and nothing more, which is the lesson of
this whole section. Three matched because a script they call, `tools/release/derive-downloads.mjs`,
contains rate-limit test fixtures; two matched a comment about a 403 that is a permission problem.
None of the five had a branch for a refused read, and all five turned one into something else:

    feed-freshness      `|| echo 0` made a refused list look like "no runs exist", so the wait could
                        take an older run for the one this dispatch created; a refused list during the
                        wait printed "no run appeared within two minutes" as a FAIL about the publisher
    downloads-page      `|| true` left "newest" empty, the comparison fell to behind=true, and the
                        sweep would generate and deploy a generation because the budget would not answer
    stash-android-emu   a refused APK fetch failed the job as if the build were at fault
    stash-share-twice   the same, on the run artifact and on the release asset
    dl-route-watch      the failure reporter wrote "no green run of this watch recorded" into an issue
                        when the read had been refused

All five are fixed in 84ab25c and each new branch was run against a stubbed `gh` answering the 403
text above. So the honest number for "gates that mishandle a refused read" is five known, and this
scan cannot say how many more: it reads text, and text was wrong about all five.

Limits of this read: it is text, not behaviour. A file that mentions 403 may not test for it on the
path that matters, and a file that never mentions it may still surface the error honestly in words
this scan does not look for. Scripts built by string concatenation and scripts inside reusable
workflow files were not followed.

## What would make this file wrong

A workflow added or retriggered after 2026-12-11 05:43 EET. Re-run the two reads this file is made
of: `on:` from every workflow file at main, and the last push-started run per workflow from
`/repos/<owner>/<repo>/actions/workflows/<file>/runs?per_page=30`, filtering `event == "push"`.
For the deploy side, read the newest deployment per project **by project name** rather than through
the projects list, and take the name from this file rather than from the hostname.
A workflow that exists and has never been started by a push is the shape of a deploy nobody
remembers, and it is invisible per product until you compare all of them at once.
