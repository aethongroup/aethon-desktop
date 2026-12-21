# datum-dl worker

The Cloudflare Worker behind every download route: `/latest/<product>/<os>`,
`/version/<product>/<os>` and the `/gh/<owner>/<repo>/<tag>/<file>` proxy.

This directory is the source of truth. A copy of this file kept anywhere else has silently reverted
production once (a stale local `worker.js` deployed over a newer one and cost CORTEX its Windows
route for about twenty minutes), so edit it here, and diff the live script before deploying.

## Deploy

    CLOUDFLARE_API_TOKEN=... npx --yes wrangler@3 deploy

Account `958e5017e0e74e6858938ea978382ae9`, worker `datum-dl`.

## Reading the live script before you deploy

    curl -s -H "Authorization: Bearer $TOKEN" \
      "https://api.cloudflare.com/client/v4/accounts/$ACCOUNT/workers/scripts/datum-dl" -o live.txt

The response is a multipart body whose `worker.js` part is the deployed bundle. Compare the constants
(`CACHE_KEY`, `PRODUCTS`) with this file before overwriting production.

## The release cache

The release list is cached under `CACHE_KEY` for 600s. `?refresh=1` on `/latest` or `/version` skips
the read, repopulates it from GitHub, and answers `cache-control: no-store`. A route read right after
a publish or a draft flip is otherwise a read of the cache, not of the site.

`CACHE_KEY` carries a version (`v22`). Bumping it invalidates every colo at once, which is the blunt
instrument for an emergency; `?refresh=1` is the ordinary one.

## What the routes answer when there is nothing to serve

- `/latest`: 302 to the proxy for the newest release that actually carries an asset for that os.
  When no release under the product's prefix carries one, 404 `{"error":"not_available"}` - never a
  redirect to a file that is not there.
- `/version`: 404 `no_release`, `no_asset`, `not_available`, or `unknown_product_or_os`, so an
  in-app updater can tell "nothing published yet" from "the feed is broken" (502 `feed`).
- `/dl` and `/version`: when the availability document carries a withheld reason for the product and
  os, both answer **404** with that reason (`{"error":"withheld","state":"withheld","code":...}`)
  and the family is not resolved. The reason is read from the document, not from the release list, so
  a withdrawal lands the moment the document does. `/latest` for the same pair answers 404
  `not_available`.

## Deploys worth knowing

- **2026-12-21 - the withdrawal reaching the door.** The commit that made `describe()` ask the
  availability document first is `243286708`. The run it triggered, **50806646762, was cancelled at
  13:14:08Z before it deployed**; it did not fail, and nothing should later read that cancel as the
  fix not working. The fix first reached production in run **50808667635 on `b508948b7`**, and the
  next deploy, **50810331118 on `c06940507`**, redeployed the same tree. Both finished `success`
  with the rollback step skipped, and both ran the test "A withdrawal is honoured by the door, not
  only by the documents".
