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

## An empty value is a claim, not a switch

`--health ''`, `--auth ''` and `--stale ''` say the project was probed and has none of those things.
Each one is then proven in the same run instead of being turned off:

- `--auth ''` probes `/auth/` (or `--auth-probe`) and only a 404 passes. A 200 at that path makes the
  claim false and fails the run.

  A 404 is not the proof on its own: a route can exist and answer its own 404 page, which reads as
  absent to a check that only looks at the status. So the gate reads one control page per run from a
  path that never existed (`/site-gate-absent-<timestamp>`, random enough that no rewrite rule
  produces it) and requires the claim's 404 to be that same page. The control is asserted first: if it
  answers anything but 404 with a body, the site has no 404 page and every absence claim in that run
  is unproven rather than passed. The two bodies are compared with the requested path substituted for
  a literal, the same way `--stamp-meta` substitutes the build value: a page that echoes the path back
  ("Page /auth/ not found") is the same page as "Page /site-gate-absent-17 not found" and different
  bytes.
- `--health ''` probes `/api/health` (or `--health-probe`) and fails if anything there answers as data,
  at any status code. HTML - the app page, a 404 page, an error page - is absence; JSON is a backend.
- `--stale ''` probes the canonical handler's own filename, so a project that serves its own copy of
  the handler still fails even though no stale path is known for it.

A timeout, a connection error or a 5xx is not proof of absence: those say the question could not be
asked, and each is reported as a claim that does not hold. `--document ''` is the one empty value that
is a skip and not a claim: a project that builds its published tree inside the run has no committed
file to compare, so there is no absence to prove.

The default still requires a health path. The empty string is an explicit act by someone who has
established the project has no Functions - it is not a way past a 404 that confused you. If a health
route 404s, find the path the project's Functions actually serve; a project whose deploy has no
`functions/` is the only case where `--health ''` is true, and that is a fact about the project.

`--stamp-meta` normalises the value of `<meta name="build" content="...">` to the literal `BUILD` on
both sides before hashing, for a document whose deploy rewrites that line after the manifest is taken.
Substitute the value, never drop the line: on Nur's document the substituted form is 69,484 B /
`499fbdff` and dropping the line gives 69,448 B / `1d40085d` - a plausible-looking mismatch that would
read as real drift.

## The self-test

`python3 tools/site-gate-selftest.py` runs the gate against local servers, one per case, so it needs no
network and touches no deployed site. Seventeen cases, eleven of them planted controls that must fail:
`/auth/` answering 200, a SPA answering 200 to every path, a site serving the handler's own filename,
`/api/health` answering JSON, `--auth-probe` pointed at a page that exists, `--health-probe` pointed at
a path that answers, a different committed document, a deploy-rewritten build stamp without
`--stamp-meta`, and a missing option value. Each case checks the exit code and the message, because a
red that does not name what answered sends someone back to re-measure by hand.

## How a project's deploy proves its health path

The health path has to be one the project's own Functions serve, and the deploy log has to show it:
a Pages deploy that includes Functions prints `Uploading Functions bundle`, and one that does not
publishes static files only. Grep the project's `functions/` tree for the route, then check the deploy
log for that line. If both hold, the path is that project's row below.

## Per-project table

Probed on 9 Dec 2026, one request per host per path. "none found" means three plausible API paths all
answered 404 HTML - that is not proof there is no Function at some other route, so treat a blank as a
question for that project's owner rather than a settled answer. A row whose health, auth or stale cell
says "none" is passed to the gate as an empty value, so the gate proves that absence on every run
instead of skipping the check. Nur's row was measured by the Nur agent (every API path, `/_worker.js`,
`/auth/`, `/auth.html`, `/login` and `/datum-oauth.v1.js` answer its own 793-byte 404 page, and
`.upload` carries no `functions/`, `_worker.js` or `_routes.json`), and the earlier `/data.json` row
would have redded a healthy static site on every run.

| project | site host | health path | page that loads the handler | stale handler path |
| --- | --- | --- | --- | --- |
| EON | aethon-eon.pages.dev | /api/health | /auth/ | /datum-oauth.v1.js |
| CORTEX web | cortex-datum.pages.dev | /api/health | /auth (and /auth.html redirects there) | /datum-oauth.v1.js (404 with a cache-buster; the handler is not served) |
| LUCID | lucid-aethon.pages.dev | /api/health | /auth (/auth.html answers 404) | /datum-oauth.js |
| FORGE | aethonforge.pages.dev | /api/health | none found (/auth and /auth.html both 404) | none known |
| PRISM | prism-axd.pages.dev | /api/health | /auth (and /auth.html redirects there) | /datum-oauth.v1.js (404 with a cache-buster; the handler is not served) |
| Al-Mahdi | almahdy-store.pages.dev | /api/health (answers 401 JSON) | none found (/auth and /auth.html both 404) | unknown |
| Nur | nur-bpc.pages.dev | none: static-only, proven by /api/health answering the 404 page and no functions/ in .upload | none: no sign-in page, /auth/ 404 | none: /datum-oauth.v1.js 404 |
| datumhq | datumhq.pages.dev | /api/auth/providers (answers the provider flags as JSON) | hosts the canonical handler | n/a |
| ORION web | orion-2t5.pages.dev | none found | unknown | unknown |
| datum-legal | datum-legal.pages.dev | none found | n/a | n/a |
| datum-dl | datum-dl.pages.dev | none found | n/a | n/a |
| omniverse | omniverse-6av.pages.dev | unreachable from the machine that probed it | unknown | unknown |
| ASTRA | astra-0705b83f.pages.dev | none: no Functions deployed - /api/health and the four data routes answer the site's own shell at 200 text/html | n/a | n/a |

ASTRA's row is a live fail-open, recorded here so it is measured on every run instead of being found
by whoever happens to open the site. Measured 2026-12-12: the astra-0705b83f project reports
`uses_functions` false; its five deployments are ad_hoc direct uploads with no commit hash on any of
them (29 Nov and 6 Dec); its tree carries no `functions/` and no `_worker.js`; and all five routes the
app calls - `/api/health`, `/api/celestrak?group=stations`, `/api/celestrak?group=visual`,
`/api/nasa?service=apod`, `/api/nasa?service=neo` - answer that 629-byte shell with `200 text/html`.
A status-code check calls every one of them healthy.

The shape is EON's: the deployment's own `/docs/SETUP.txt` says the deploy is
`wrangler pages deploy dist --project-name <name>`, and Pages takes `functions/` from the working
directory, not from the directory being uploaded, so a build that emits `dist/` ships static files and
no API unless whoever runs it stands in the right directory. There is no deploy path in the
repository for ASTRA at all - no directory, no workflow, and no reference to the host - so the fix is
a deploy path first and a Functions tree behind it, not a flag on an existing one.

Two things the next person inherits rather than re-decides. The app's own wording is wrong in the
same place: a JSON parse that fails on an HTML body is "no API here", a JSON body with an error is the
API's answer, and a status code alone is never the answer - and the label lives in a `js/c-*.js`
chunk, not in `main.js`. And the staging host stays reachable while it has nothing behind it: it
carries `noindex,nofollow`, a staging banner, no mention on datumhq, and no API to expose. If ASTRA
ever gets its Functions and real keys, the staging host gets Cloudflare Access or comes off the public
alias in the same change.

`aethongroup.pages.dev` is a 301 to datumhq.

## Removing an asset: the edge will keep serving it, and that is not a failed deploy

Two projects hit this on 9 Dec 2026. EON's /datum-oauth.v1.js and LUCID's /datum-oauth.js are both out
of their deployments - a cache-busted request returns 404 - and both still answer 200 without a buster,
from Cloudflare's copy, because the old response carried `cache-control: public, s-maxage=604800`
(seven days; EON's copy was 12 hours old and had 44,167 seconds of age on it).

The first instinct is to redeploy until it disappears. Do not: the deployment is already right, a
redeploy changes nothing about the edge copy, and a stub at that path would teach the edge a fresh
seven-day object and make the path answer forever. Age it out, keep the cache-busted check in the gate
meanwhile, and verify once after the `s-maxage` window has passed. On EON that check is set for
16 December.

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

## When the red is not about the site

Four failures that print like a product or version defect and are neither - a 403 from the workflow token, a
build id that moved because a file was added to the tree, a draft release blocking a version, and a row that
read a transient screen state once. They are written up, with the runs that produced them, in
[RELEASE-PATH.md](RELEASE-PATH.md). Read that before debugging a version number.
