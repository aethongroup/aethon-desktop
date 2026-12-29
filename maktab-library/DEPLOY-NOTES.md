# How maktab-library.pages.dev is deployed, and what is still missing

**One line for the owner, when he is free:** maktab-library deploys from committed source now, except for the
token - it needs his tap on a vault link before the workflow can publish.

## The two ways it has gone up

| when | how | reproducible from CI |
| --- | --- | --- |
| 2026-12-29, and everything before it | a dashboard upload of a hand-made zip | no |
| from this workflow | `.github/workflows/maktab-library-web.yml`, committed source | yes, once the token exists |

The site that is live today was put there by the dashboard upload. No workflow has ever published this project, and
`.github/workflows/maktab-library-web.yml` refuses at its first step with a sentence saying exactly that rather than
failing on an unset variable.

## What the deploy must carry: four files, and the fourth is the one that gets forgotten

`dist/` has to hold `index.html`, `build.json`, `version.json` and `_worker.js`. The first three are the document
and its record; the fourth is the handler that makes a path which cannot exist answer 404 with data instead of the
library page. A deploy that carries three of them replaces a working site with a site that answers every miss with
the page again - and the deploy's own read-back still matches, because the document and the build id are unchanged.
That is why the workflow refuses to publish a `dist/` that is missing any of the four, and why it checks the four
contract paths on the host after the deploy instead of trusting the upload's own verdict.

## The wrangler bug that cost the first upload

`npx wrangler@3 pages functions build --outfile FILE` writes a **multipart body** to FILE, not a JavaScript module:
a preamble of `Content-Disposition: form-data; name="metadata"` lines, then the module, then a closing
`------formdata-...--` boundary. Uploading that file as `_worker.js` does not fail loudly - the project deploys, the
handler never runs, and every missing path answers the page again while the site reads healthy.

`maktab-library/tools/extract-worker.py` takes the module out and exits 3 with a named reason when it cannot; the
workflow runs it and `node --check`s the result before anything reaches `dist/`. Measured 2026-12-29: run against
wrangler's output it reproduces, byte for byte, the handler that is live.

## Where the handler's source of record lives

`maktab-library/functions/[[path]].js` in this tree is a vendored copy of the handler whose source of record is the
`maktab-library` repository. It is vendored so the deploy is self-contained: this workflow cannot check out another
repository with its own token. If the handler changes there, it has to be re-vendored here, and the two copies are
the same file or the deploy publishes a handler nobody reviewed.
