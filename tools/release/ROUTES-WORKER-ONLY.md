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
| `/sha256/<product>/<os>` | 200 onto `/sha256/<product>/<os>.txt` |
| `/dl/<product>/<os>` | 302 onto the release asset URL |
| `/latest/<product>/<os>` | 302 onto the release asset URL |
| `/dl/<product>` | 200 onto `/version/<product>.json` |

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
