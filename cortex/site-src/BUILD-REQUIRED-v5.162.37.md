# Build required — v5.162.37

0. **Push the commit before building.** `tools/release/stamp-build.mjs` refuses a commit the remote does
   not hold, so a lane that cannot push cannot finish the stamp. Order: push, build on the pushed commit,
   commit the regenerated `public/`, push, deploy.
1. **A build of the site tree.** `cortex/site-src`: `node build.mjs` on the pushed commit. It restamps
   `public/version.json`, `public/sw.js` and the page's meta with the id derived from the tree, regenerates
   `manifest-files.json` so `plan-surface.js` is in it, and syncs the desk copy.
2. **A site deploy.** Cloudflare Pages, project `cortex-datum`, host https://cortex-datum.pages.dev. Three
   files must be served: `public/plan-surface.js` (new), the changed `public/auditor-portal.html`, and the
   rebuilt `public/risk-surface.js` that 5.162.36 could not deploy.
3. **A worker deploy.** `api-d1/cortex-worker.js` now serves `GET` and `POST /v1/auditor/plans`. The site
   works without it (the panel degrades to a sentence), but the plan panel is only usable after it.
4. **No database change.** No migration, no new table, no column added: plans live in
   `cortex_auditor_activity` with `action = 'plan_recorded'`.
5. **No dependency change.** `three` stays the only dependency; `esbuild` and `puppeteer-core` the only
   dev dependencies.

After the deploy, the checks that this release is what is live, on the real host:

    curl -s https://cortex-datum.pages.dev/version.json     # version 5.162.37, build the tree's id
    curl -s https://cortex-datum.pages.dev/risk-surface.js | head -1
    curl -s https://cortex-datum.pages.dev/plan-surface.js | head -1
    curl -s https://cortex-datum.pages.dev/auditor-portal | grep -c 'id="riskPanel"'   # 2
    curl -s https://cortex-datum.pages.dev/auditor-portal | grep -c 'id="planPanel"'   # 2

A `version.json` that still says 5.162.36, or a page without `planPanel`, means the deploy did not land,
whatever a build log said.
