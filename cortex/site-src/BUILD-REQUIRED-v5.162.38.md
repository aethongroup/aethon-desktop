# Build required — v5.162.38

0. **Push before building.** `stamp-build.mjs` refuses a commit the remote does not hold, so the stamp
   cannot be finished in a lane that cannot push. Order: push, build on the pushed commit, commit the
   regenerated `public/`, push, deploy.
1. **A build of the site tree.** `cortex/site-src`: `node build.mjs` on the pushed commit. It regenerates
   `public/version.json`, `public/sw.js`, the page's meta and `manifest-files.json` (now carrying
   `performance-engine.js` and `performance-surface.js`) and syncs the desk copy.
2. **A site deploy.** Cloudflare Pages, project `cortex-datum`. Two new files must be served:
   `public/performance-engine.js` and `public/performance-surface.js`.
3. **No worker deploy.** `api-d1/cortex-worker.js` is not touched by this release; the panel reads the two
   existing feeds.
4. **No database change and no new dependency.**
5. **This release assumes 5.162.37 is deployed.** Its panel sits beside the plan panel; if 5.162.37 is not
   live yet, deploy them together in that order.

Verification on the real host after the deploy:

    curl -s https://cortex-datum.pages.dev/version.json          # version 5.162.38, the tree's build id
    curl -s https://cortex-datum.pages.dev/performance-surface.js | head -1
    curl -s https://cortex-datum.pages.dev/auditor-portal | grep -c 'id="perfPanel"'   # 2
