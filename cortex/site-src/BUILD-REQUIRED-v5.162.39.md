# Build required — v5.162.39

0. **Push before building.** `stamp-build.mjs` refuses a commit the remote does not hold. Order: push, build
   on the pushed commit, commit the regenerated `public/`, push, deploy.
1. **A build of the site tree.** `cortex/site-src`: `node build.mjs` on the pushed commit. It regenerates
   `public/version.json`, `public/sw.js`, the page's meta and `manifest-files.json`.
2. **A site deploy.** Cloudflare Pages, project `cortex-datum`. No new files: the change is inside
   `public/auditor-portal.html`.
3. **No worker deploy and no database change.** No route is added or changed.
4. **No new dependency.**
5. **This release assumes 5.162.37 and 5.162.38 are deployed.** The tab bar lists five panels; on a build
   without them, four tabs select a panel that is not there.

Verification on the real host after the deploy:

    curl -s https://cortex-datum.pages.dev/version.json          # version 5.162.39, the tree's build id
    curl -s https://cortex-datum.pages.dev/auditor-portal | grep -c 'id="panelTabs"'   # 1
    curl -s https://cortex-datum.pages.dev/auditor-portal | grep -c 'class="hide pane"' # 5
