# Which deploys fire themselves, and which wait for a person

Measured 2026-12-11 between 03:25 and 03:40 EET, from the workflow files at main, the runs API
(event-filtered per workflow) and the Cloudflare Pages projects API. Not from memory, and not from
the names of the workflows.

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

That check covers 10 of the 34 Pages projects in hosts.md. The rest - aethonforge, prism-axd,
almahdy-store, nur-bpc, datum-legal, redline-monitor and the aethon-look set - are on an account
this token cannot read, so for those the trigger is known from the workflow and the deployment
source is not. **That is the open question in this file.**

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

    IDENT    sentrix.aethongroup.workers.dev (a Worker, not a Pages project)
                             aethon-desktop/.github/workflows/ident-console-deploy.yml
                              push to main, paths ident-console/**, the workflow; dispatch kept
                              added 2026-12-11 (4bb0210); first push-started run 03:37:47Z on 4bb0210

## Event-driven, not push

    Download page and feeds   datum-dl   downloads-page.yml
                              release published + daily schedule + dispatch; never a push
    Download router (worker)  -          dl-worker-push-deploy.yml; push, last 2026-12-11T01:55:19Z f645abf

## Manual dispatch only - a workflow that has never been started by a push

    LUCID    lucid-aethon    lucid-web-deploy.yml      last dispatch 2026-12-11T01:53:05Z (site deployed 01:54:51Z)
    ORION    orion-2t5       orion-web-ship.yml        last dispatch 2026-12-10T15:50:21Z (ships a ref of aethongroup/orion-web)
    DATUM HQ datumhq         datumhq-deploy.yml        last dispatch 2026-12-10T15:58:28Z; the real path is this lane's tools/deploy.sh
    FORGE    aethonforge     aethongroup/forge/.github/workflows/forge-ship.yml
                                                       dispatch only, and deploy is an opt-in input defaulting to false
                                                       last dispatch 2026-12-09T06:09:57Z
                                                       its header says CI is a parity check, not a second deployer

## No deploy workflow at all - deployed ad hoc from somebody's working copy

    alhayat-789.pages.dev        deployed 2026-12-11T03:31:12Z
    nur-bpc.pages.dev            deployed 2026-12-11T03:31:40Z
    aethonforge.pages.dev        no workflow deploys it; forge-web-artifact.yml packs the tree only
    almahdy-store.pages.dev      no workflow
    redline-monitor.pages.dev    no workflow
    datum-legal.pages.dev        no workflow; this lane deploys it from /downloads/datum-legal

## What would make this file wrong

A workflow added or retriggered after 2026-12-11 03:40 EET. Re-run the two reads this file is made
of: `on:` from every workflow file at main, and the last push-started run per workflow from
`/repos/<owner>/<repo>/actions/workflows/<file>/runs?per_page=30`, filtering `event == "push"`.
A workflow that exists and has never been started by a push is the shape of a deploy nobody
remembers, and it is invisible per product until you compare all of them at once.
