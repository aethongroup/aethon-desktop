# Build required — v5.162.40

0. **Push before building.** `stamp-build.mjs` refuses a commit the remote does not hold. Order: push, build on
   the pushed commit, commit the regenerated `public/`, push, deploy.
1. **A build of the site tree.** `cortex/site-src`: `node build.mjs` on the pushed commit. It regenerates
   `public/version.json`, `public/sw.js`, the page's meta and `manifest-files.json` (now carrying
   `operations-engine.js` and `operations-surface.js`) and syncs the desk copy.
2. **A site deploy.** Cloudflare Pages, project `cortex-datum`. Two new files must be served:
   `public/operations-engine.js` and `public/operations-surface.js`.
3. **No worker deploy.** `api-d1/cortex-worker.js` is not touched: the centre reads the three existing feeds
   (`/v1/auditor/approvals`, `/v1/auditor/decisions`, `/v1/auditor/plans`) and adds no route.
4. **No database change and no new dependency.**
5. **This release assumes 5.162.37, 5.162.38 and 5.162.39 are deployed.** The Overview quotes four panels; on a
   build without them it would quote nothing.

Verification on the real host after the deploy:

    curl -s https://cortex-datum.pages.dev/version.json           # version 5.162.40, the tree's build id
    curl -s https://cortex-datum.pages.dev/operations-surface.js | head -1
    curl -s https://cortex-datum.pages.dev/auditor-portal | grep -c 'id="opsPanel"'    # 2
    curl -s https://cortex-datum.pages.dev/auditor-portal | grep -c 'id="queueSummary"' # 1
