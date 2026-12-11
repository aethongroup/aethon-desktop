# Which deploys fire themselves, and which wait for a person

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
                              added 2026-12-11 (110a8afc, 03:32Z); 0 of its 75 runs are push-started,
                              because no push has touched lucid-web/** since. Unexercised, not broken -
                              but its path list did not include the workflow file itself, so the commit
                              that added the trigger could not fire it. Every other push trigger in the
                              fleet lists its own path, which is why CORTEX, PRISM, IDENT and ORION each
                              fired on the commit that added them. Fixed 2026-12-11, and that fix is the
                              trigger's first test.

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

## What would make this file wrong

A workflow added or retriggered after 2026-12-11 05:43 EET. Re-run the two reads this file is made
of: `on:` from every workflow file at main, and the last push-started run per workflow from
`/repos/<owner>/<repo>/actions/workflows/<file>/runs?per_page=30`, filtering `event == "push"`.
For the deploy side, read the newest deployment per project **by project name** rather than through
the projects list, and take the name from this file rather than from the hostname.
A workflow that exists and has never been started by a push is the shape of a deploy nobody
remembers, and it is invisible per product until you compare all of them at once.
