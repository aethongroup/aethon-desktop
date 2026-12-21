# redline-site: the REDLINE monitor page, with a source in git at last

The page at redline-monitor.pages.dev was deployed anonymously twice (2026-12-08 and 2026-12-09) and then
again on 2026-12-13. The host record carries an empty commit field and no repository in the org served it,
so every change to it existed nowhere anyone could review, and the next anonymous deploy would have wiped it.

This directory is the page as it serves today, byte for byte, fetched from https://redline-monitor.pages.dev
on 2026-12-21: index.html 23,038 bytes, design.css, i18n.js, redline-open.js, manifest.webmanifest,
redline-mark.svg, four icons and five webp screenshots.

The host serves the shell page for every path, so a file is only real when its bytes differ from the page:
`/app.js`, `/404.html`, `/robots.txt`, `/_headers` and `/_redirects` all answer with the 23,038-byte
document, so none of them is in this tree. `/version.json` did answer with its own 203 bytes and that is
the only other document the site publishes; the deploy now writes it from the staged bytes and the commit
it deploys, so it names the tree it came from instead of being a number nobody can trace.

The one change from the served bytes is the download card: each of the six platforms links to the hub's
own file route - https://datum-dl.pages.dev/dl/redline/<os> - which answers 302 to the current file for
that platform, instead of all six pointing at the releases listing. The releases listing stays on the card
as a secondary link, for older versions. Measured 2026-12-21: all six routes answer 302 to a real file.

Deployed by .github/workflows/redline-site-deploy.yml, which names the commit it publishes.
