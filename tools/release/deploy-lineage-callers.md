# Who orders a deploy by its commit, and who still orders by the clock

2026-12-22. A queued run created before a fix deployed over a newer build of the download site, because
nothing in the path could ask which of two trees was later. `deploy-lineage.mjs` answers that question;
this file records which deploy paths ask it.

## Who owns what, as of 2026-12-22

`refuse-backwards-deploy.mjs` - the CI lane that runs this file. `deploy-lineage.mjs` - the site lane, which
owns its vocabulary. The rooms lane owns its worker-deploy guard. Every other lane sends a patch and does not
push it. If a patch conflicts with `deploy-lineage.mjs`'s contract, the contract wins and the patch is
rewritten; a guard must not sit on main calling a function that no longer takes what it passes. A new caller
goes in the table above in the same commit that adds it, because on 2026-12-22 two lanes wrote their own
comparison in one afternoon - neither had found this file.

## Guarded

| workflow | how |
| --- | --- |
| downloads-page.yml | `refuse-backwards-deploy.mjs downloads` in the deploy step; exit 4 ALREADY_COVERED and exit 5 SUPERSEDED are separate outcomes, each printed with both commits and this run's own commit named |
| lucid-web-deploy.yml | `refuse-backwards-deploy.mjs /tmp/lucid-incoming --live https://lucid-aethon.pages.dev/version.json` |
| policies-deploy.yml | `refuse-backwards-deploy.mjs site --live $SITE/build.json` |
| nur-web-deploy.yml | `refuse-backwards-deploy.mjs` with `--live-repo site-repo`, added 2026-12-22: nur-bpc's build.json is `{"stamp":"nur-web-v283","deployed_at":"..."}` with no commit and no generated, so the guard resolves the stamp through the site repo (deploy.sh commits it back) and prints STAMP-ONLY when it cannot |
| alhayat-room-web-deploy.yml | `refuse-superseded-worker-deploy.mjs --cf-worker alhayat-room` in its own step immediately before the upload, added 2026-12-22 by the rooms lane: exit 4 ALREADY_COVERED and exit 5 SUPERSEDED stand the run down and say so with both commits, exit 1 fails, and exit 3 COULD-NOT-RUN proceeds because this job is what publishes the Worker - deploying is how that record starts existing. The live commit is the active deployment's `workers/tag`, not the page's `build`, which is a content id from `build-id.py` and not a commit; the deploy passes `--tag $GITHUB_SHA` so there is one to read |
| cortex-web-deploy.yml | `refuse-backwards-deploy.mjs --site https://cortex-datum.pages.dev --commit $GITHUB_SHA`, its own step, landing with the CORTEX lane: the `--site` mode reads `version.json`'s `build` and `source_commit` |

## Not guarded, and why the guard does not drop in

`refuse-backwards-deploy.mjs` reads `build.json` and needs `generated` and `commit` on both sides. None of
these paths produces that file, so each needs one of two things first - a stamp written at generation time,
or an adapter that maps the product's own stamp onto the two fields:

| workflow | deploys | its own stamp | what it needs |
| --- | --- | --- | --- |
| forge-site-deploy.yml | `public` to aethonforge | `version.json` with `build` and `source_commit`, no generation time | nothing new: `--site <url> --commit <sha>` reads exactly that shape, so this is a line to add, not a design |
| datum-hub.yml | `ui` | `build.json` referenced 12 times, no `generated` field | a `generated` stamp written where the tree is generated |
| alhayat-site-deploy.yml | `site` | none | a stamp before the guard can order it |
| ident-web-deploy.yml | `ident-web` | none | as above |
| majlis-site-publish.yml | `public` | none | as above |
| datum-tv-web.yml | `datum-tv/web` | none | as above |
| redline-site-deploy.yml | `redline-site` | none | as above |
| prism-web-deploy.yml | nothing (no `pages deploy` in the file) | - | nothing to guard until it deploys |

Each of those is a decision about which stamp is the product's own, not a copy of a line, so this file names
them rather than guessing. The rule they all inherit: order by the commit graph first, and let the clocks
decide only when git cannot say.

Two callers arrived on 2026-12-22 from lanes that had not read this file, and both wrote their own comparison
first: the Nur lane wrote a second module (withdrawn by that lane on the duplication argument) and the CORTEX
lane wrote its own guard step. That is what this file is for. If you are about to write a comparison for a
deploy path, it goes here in the same commit, and the guard's header points at this file so the next lane
finds it before writing one.

## Reading `build.json`

Read it cache-busted - `Cache-Control: no-cache`, or a cache-busting query - and do not use it as the
site's freshness at minute granularity. On 2026-12-22 the edge served a `build.json` from an earlier
deploy while `/` had already moved: a mirror refresh read it, agreed with itself, published the older
tree, and the site's own page named a different build seconds later. Where the page carries its own
`<meta name="build">`, compare that; where a decision needs the publish time, take `generated` from a
cache-busted read. A stale `generated` overstates the age, so it can only make a grace window expire
sooner - never later - which is the safe direction to be wrong in.
