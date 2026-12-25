# Which routes need code, and which are already files

Written 2026-12-13 to scope moving `datum-dl.pages.dev` out of Pages advanced mode. The question was:
does the generated `_redirects` cover every path the Worker answers today, or are there routes whose
only implementation is in `_worker.js`? This is the answer, read from the router's dispatch and from
the rules `derive-downloads.mjs` writes.

## Already covered by a generated rule

| Route | Rule |
|---|---|
| `/version/<product>/<os>` | 200 onto `/version/<product>/<os>.json` |
| `/version/<product>` | 200 onto `/version/<product>.json` |
| `/sha256/<product>/<os>/<digest>` | a file at that path: the digest document, written per row, typed `text/plain` |
| `/dl/<product>/<os>` | 302 onto the release asset URL |
| `/latest/<product>/<os>` | 302 onto the release asset URL |
| `/dl/<product>` | 200 onto `/version/<product>.json` |

The stable key `/sha256/<product>/<os>` is written by nothing and refused at the origin on purpose since
2026-12-24: a key that carries no digest in it can be answered by any node that still holds it, for as long
as it holds it, and this hostname has no purge to name. Measured 2026-12-25: 24 of them still answered from
the edge, 30 to 55 hours old, each stating a superseded digest. Nothing verifies a download against that
path. The digest is the `sha256` field on the feed row, and the document that states it is the keyed path
above - do not add a reader for the stable key, and if a reader exists, point it at the row.

## Only the Worker answers these today

1. `/gh/<owner>/<repo>/<tag>/<file>` - the download route. Streams our own assets with range
   support, 302s to GitHub for repos we do not own. Dynamic per tag; no static equivalent.
2. `/gh/<owner>/<repo>/<file>` - 409, "a file name is not a selection", with the tags that carry it.
3. `/dl/versions` and `/dl/versions.json` - the combined document. A rule onto `/versions.json`
   would replace it.
4. `/latest/<product>` with no OS - picks the OS from the user agent. No rule is written.
5. `/sha256/<product>` with no OS - same shape. No rule is written.
6. `/versions` and `/versions/` - answered by the Worker, no rule.
7. `/` - 302 to `https://datum-dl.pages.dev/`. The deployment has an `index.html`, so the static
   layer can answer it directly.
8. `/artifacts/<run>/<file>` - R2-backed and not enabled; no impact while R2 is off.
9. The JSON 404s: an unknown product or OS answers `{"error":"unknown_product", ...}` with the list
   of products. Static hosting would answer the site's HTML 404 instead.

## What that means for the change

Items 1, 2 and 9 must stay on a host that runs code - the Worker host
(`aethon-dl.aethongroup.workers.dev`) already runs exactly this router. Items 3, 4, 5 and 6 are rules
or nothing. Item 7 is a file that already exists. Nothing in the list requires the Pages project to
run a Worker, which is the whole point: the Pages project can go back to being a static site with
`_redirects`, and the meter stops paying for page views.

## The rule for a bare product path, held rather than remembered

`/dl/<product>` has no platform in it, and a static rule cannot read a user agent. The rule that
survives the data changing under it:

- **A product with exactly one published build redirects straight to that build.** One answer, no
  hop, nothing to choose.
- **A product with more than one build redirects to the download page**, which asks the person
  which one they want. The page is the only honest answer when the request does not say.

Do not point a bare product at `/latest/<product>` on the Worker: measured on a preview deployment
on 2026-12-13, that route answers **400 `os_required`** rather than reading the user agent, so the
person lands on a JSON error.

This has to be a rule about the count, not a list of products, because the counts change: on
2026-12-13 `almahdy`, `stash` and `cortex-full` had one build each and the other twelve had six or
seven. A hand-kept list of which products are "single build" would be wrong within a week.

## What a `_redirects` 404 does not do

A rule with status 404 serves the **project's `404.html`**, not the target named in the rule - the
status wins and the body is the site's page. So a JSON body cannot be served on a 404 from
`_redirects`. Anything that must answer JSON on a missing thing has to be answered by a host that
runs code; the rules here redirect those paths to the Worker instead.

## Next step for the download path: one standard generation, and no silent catch-all

Recorded 2026-12-14, on the account owner's instruction, after the first night of the static site.

The tree that went live on 13 December carried **8** direct `/dl/<product>/<os>` rules and a catch-all
`/dl/* -> https://aethon-dl.aethongroup.workers.dev/dl/:splat 302`. Eight is what a `--no-check-links`
generation can resolve; a `--check-links` generation resolves every row and writes the direct rule for
all of them. So "is the Worker out of the download path" had two answers depending on which generation
was live - and the one with the catch-all is not wrong, it is **invisible**, which is worse: a download
that hops through the Worker looks exactly like one that does not.

Two changes, in this order:

1. **Make `--check-links` the standard for any generation that will be deployed.** A generation that
   cannot afford the link check is a probe, and a probe must not be publishable.
2. **Make the generator refuse a deployable generation whose rows it could not resolve**, rather than
   writing the catch-all for them. A refusal names the rows and the reason; a catch-all hides them.
   Keep the catch-all only for routes that are genuinely not ours to resolve.

Until both are in, read the download path as "some rows through the Worker", not "none", and check the
rule count rather than the shape: `grep -c '^/dl/[a-z0-9-]*/[a-z0-9-]* https://github.com' _redirects`
against the number of rows the feed names.
