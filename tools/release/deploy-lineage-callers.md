# Who orders a deploy by its commit, and who still orders by the clock

2026-12-22. A queued run created before a fix deployed over a newer build of the download site, because
nothing in the path could ask which of two trees was later. `deploy-lineage.mjs` answers that question;
this file records which deploy paths ask it.

## Guarded

| workflow | how |
| --- | --- |
| downloads-page.yml | `refuse-backwards-deploy.mjs downloads` in the deploy step; exit 4 ALREADY_COVERED and exit 5 SUPERSEDED are separate outcomes, each printed with both commits and this run's own commit named |
| lucid-web-deploy.yml | `refuse-backwards-deploy.mjs /tmp/lucid-incoming --live https://lucid-aethon.pages.dev/version.json` |
| policies-deploy.yml | `refuse-backwards-deploy.mjs site --live $SITE/build.json` |

## Not guarded, and why the guard does not drop in

`refuse-backwards-deploy.mjs` reads `build.json` and needs `generated` and `commit` on both sides. None of
these paths produces that file, so each needs one of two things first - a stamp written at generation time,
or an adapter that maps the product's own stamp onto the two fields:

| workflow | deploys | its own stamp | what it needs |
| --- | --- | --- | --- |
| forge-site-deploy.yml | `public` to aethonforge | `version.json` with `build` and `source_commit`, no generation time | a generation stamp, or an adapter that treats the live `version.json` as the live side |
| datum-hub.yml | `ui` | `build.json` referenced 12 times, no `generated` field | a `generated` stamp written where the tree is generated |
| alhayat-site-deploy.yml | `site` | none | a stamp before the guard can order it |
| ident-web-deploy.yml | `ident-web` | none | as above |
| majlis-site-publish.yml | `public` | none | as above |
| datum-tv-web.yml | `datum-tv/web` | none | as above |
| redline-site-deploy.yml | `redline-site` | none | as above |
| prism-web-deploy.yml | nothing (no `pages deploy` in the file) | - | nothing to guard until it deploys |

Each of those is a decision about which stamp is the product's own, not a copy of a line, so this file names
them rather than guessing. The rule they all inherit: order by the commit graph first, and let the clocks
decide only when git cannot say.
