# site-gate.py - read a deployed site back, including its backend

A product site deploy can look perfect and be broken: `wrangler pages deploy <dir>` uploads what is in
`<dir>`, and unless `functions/` sits beside it the Functions are gone from that deployment. Every
`/api/*` route then answers 200 with the single page's HTML. That happened on aethon-eon.pages.dev on
9 Dec 2026 - the static files all matched, the page was byte-identical, and `/api/health` was returning
25,391 bytes of HTML instead of JSON.

`site-gate.py` is the check that catches it. It is one file, standard library only, and it runs at the
end of a deploy.

    python3 tools/site-gate.py --site https://aethon-eon.pages.dev \
        --health /api/health --auth /auth/ \
        --canonical datumhq.pages.dev/datum-oauth.v1.js \
        --stale /datum-oauth.v1.js --handler /api/auth/oauth/datum/token \
        --document web/public/index.html

Every option defaults to EON's values, so a project with the same shape needs no flags. Each check:

1. **Health** - the project's own health route must answer as data. Any structured answer counts,
   including a 401 or 403 from an API that gates on auth: a JSON body proves a backend is deployed,
   which is the question. The app's HTML does not count, whatever the status code.
2. **Auth page** - the page that starts sign-in must load the canonical handler (`--canonical`).
3. **Stale handler** - a path that once served a local copy of the OAuth handler must not serve it now.
   Read with a cache-buster, because the edge keeps answering a removed file from its own copy for up
   to its `s-maxage`: on 9 Dec the no-buster read returned the old 6,917-byte handler with
   `cf-cache-status: HIT, age: 44167` while the same path with `?cb=` returned the deployment's answer.
   A gate that does not bust the cache reports the cache, not the deploy.
4. **Document** - the served document must be the file in the tree, by sha256.

## The rule about `--health ''`

The default requires a health path. `--health ''` is an explicit act by someone who has established
that the project has no Functions at all - it is not a way past a 404 that confused you. If a health
route 404s, find the path the project's Functions actually serve; a project whose deploy has no
`functions/` is the only case that skips this check, and that is a fact about the project, not about
the run.

## How a project's deploy proves its health path

The health path has to be one the project's own Functions serve, and the deploy log has to show it:
a Pages deploy that includes Functions prints `Uploading Functions bundle`, and one that does not
publishes static files only. Grep the project's `functions/` tree for the route, then check the deploy
log for that line. If both hold, the path is that project's row below.

## Per-project table

Probed on 9 Dec 2026, one request per host per path. "none found" means three plausible API paths all
answered 404 HTML - that is not proof there is no Function at some other route, so treat a blank as a
question for that project's owner rather than a settled answer.

| project | site host | health path | page that loads the handler | stale handler path |
| --- | --- | --- | --- | --- |
| EON | aethon-eon.pages.dev | /api/health | /auth/ | /datum-oauth.v1.js |
| CORTEX web | cortex-datum.pages.dev | /api/health | /auth.html | none known |
| LUCID | lucid-aethon.pages.dev | /api/health | /auth.html (via _redirects) | none known |
| FORGE | aethonforge.pages.dev | /api/health | /auth.html | none known |
| PRISM | prism-axd.pages.dev | /api/health | /auth.html | none known |
| Al-Mahdi | almahdy-store.pages.dev | /api/health (answers 401 JSON) | unknown | unknown |
| Nur | nur-bpc.pages.dev | /data.json (no /api/health) | unknown | unknown |
| datumhq | datumhq.pages.dev | /api/auth/providers (answers the provider flags as JSON) | hosts the canonical handler | n/a |
| ORION web | orion-2t5.pages.dev | none found | unknown | unknown |
| datum-legal | datum-legal.pages.dev | none found | n/a | n/a |
| datum-dl | datum-dl.pages.dev | none found | n/a | n/a |
| omniverse | omniverse-6av.pages.dev | unreachable from the machine that probed it | unknown | unknown |

`aethongroup.pages.dev` is a 301 to datumhq.

The datumhq row is the table's own lesson: the first probe looked for /api/health, found a 404 and
wrote "none found", and datumhq does have Functions - its health path is /api/auth/providers. A
project's health path is the route its own Functions serve, not the route the fleet happens to use.

## When there is no committed tree to compare

PRISM builds its published tree inside the deploy run from the payload, so there is no committed
index.html to hash. Pass `--document ''` there: the gate prints "document: not compared, because this
run was told there is no committed tree to compare" and its other three checks still run. Say why in
the workflow step, so the empty argument reads as a decision rather than an oversight.

For a project on the "none found" rows, run the gate with `--health ''` only after confirming from that
project's deploy that it publishes no `functions/` - and leave the auth and stale checks out entirely
for a site that has no sign-in page.

## Adding a project

Copy the invocation above, fill in that project's row, and run it against the host once before you put
it in a workflow. If a check goes red for something that is not a defect, the check is wrong for that
project - say so in its row rather than loosening the script.
