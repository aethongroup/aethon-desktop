# Build required — v5.162.41

0. **Push before building.** `stamp-build.mjs` refuses a commit the remote does not hold. Order: push, build on
   the pushed commit, commit the regenerated `public/`, push, deploy.
1. **A build of the site tree.** `cortex/site-src`: `node build.mjs` on the pushed commit.
2. **A site deploy.** Cloudflare Pages, project `cortex-datum`. No new files: the change is inside
   `public/risk-surface.js` and `public/performance-surface.js`.
3. **No worker deploy, no database change, no new dependency.**
4. **This release assumes 5.162.40 is deployed.** The overview quotes these two headlines.

Verification on the real host after the deploy:

    curl -s https://cortex-datum.pages.dev/version.json    # version 5.162.41, the tree's build id
    curl -s https://cortex-datum.pages.dev/risk-surface.js | grep -c 'none of them likely to expire'   # 1
    curl -s https://cortex-datum.pages.dev/performance-surface.js | grep -c 'decisions in the last'    # 1
