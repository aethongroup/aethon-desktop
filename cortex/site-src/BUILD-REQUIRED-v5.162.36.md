# Build required — v5.162.36

What this release needs, in order, and what it does not.

0. **Push the commit before building.** `tools/release/stamp-build.mjs` refuses a commit the remote does
   not hold ("a reader who clones this repository could not resolve the build identity this tree would
   carry"), so a lane that cannot push cannot finish the stamp. Measured here: the build ran, wrote the
   new id and manifest, and then failed at the desk sync with exactly that refusal, on commit
   fe63d275. The order is therefore: push, build on the pushed commit, commit the regenerated `public/`
   and the desk copy, push again, deploy.
1. **A build of the site tree.** `cortex/site-src`: bump the version, then
   `CORTEX_ALLOW_DIRTY=1 node build.mjs` (the allowance is the documented way to move the version with its
   own bytes), then commit `package.json public/` in one commit. The build restamps `public/version.json`,
   `public/sw.js` and the page's meta with the id derived from the tree, regenerates `manifest-files.json`
   so the new module is in it, and syncs the desk copy. A commit whose version moved without its output is
   refused by the pre-push rule.
2. **A site deploy.** Cloudflare Pages, project `cortex-datum`. Two new files must be served:
   `public/risk-surface.js` and the changed `public/auditor-portal.html`. Not done by this release.
3. **No worker deploy.** `api-d1/cortex-worker.js` is not modified. The panel reads the two feeds that
   already exist (`GET /v1/auditor/approvals`, `GET /v1/auditor/decisions`).
4. **No database change.** No migration, no new table, no column added.
5. **No dependency change.** `three` stays the only dependency; `esbuild` and `puppeteer-core` the only
   dev dependencies.

After the deploy, the check that this release is what is live:

    curl -s https://cortex-datum.pages.dev/version.json        # version 5.162.36, build the tree's id
    curl -s https://cortex-datum.pages.dev/risk-surface.js | head -1
    curl -s https://cortex-datum.pages.dev/auditor-portal | grep -c 'id="riskPanel"'   # 2

A `version.json` that still says 5.162.35, or a page without `riskPanel`, means the deploy did not land,
whatever a build log said.
