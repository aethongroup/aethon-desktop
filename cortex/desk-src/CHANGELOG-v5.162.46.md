# v5.162.46 - the site is proved to be the tree, and a clone of the product cannot be deployed as the product

## What shipped

This is the desktop cut of the CORTEX 5.162.46 tree. The app in this package is the site's own build at
`v1953ca08078d`, 282 shared files, and `PAYLOAD-STAMP.json` records which site build they came from.

Two changes, and the first one is why this commit exists at all.

- **The build of `acb3ae9`'s source, which landed without one.** `acb3ae9` ("the account carries pins, recents,
  language and desk style") added `cortex/site-src/src/account-state.js` and seven lines in `src/main.js` on
  1 January at 19:35Z and carried no regenerated `public/`. From that commit on, no CORTEX deploy could pass its
  own gate: `node build.mjs` in a clean tree changes nine files, so the deploy's "the tree is the build of its own
  source" step refuses - which is what run 391 did at 07:36:24Z on 2 January, and every step after it, including
  the deploy, was skipped. At `9fe2595`, the commit the last successful deploy ran on, the same build changes
  nothing, so the toolchain is not the problem and the tree is. This commit carries that build: `public/app.js`
  gains the two strings only the new source has (`https://datumhq.pages.dev/api/state` and `version_conflict`),
  and nothing else in it is unexplained.
- **The release chain refuses to cut while the site serves something other than this tree.**
  `tools/release/served-vs-committed.mjs` has measured that since 2026-12-14 and nothing gated a release on it, so
  on 1 January a desktop release was cut while the two disagreed. The measurement is now a precondition in
  `tools/release/chain-run.sh`, before the first leg: a DRIFT row refuses and prints both ids, MATCH and PINNED
  pass, a known gap is printed as a known gap rather than counted as a pass, and no row at all is could-not-run.

## What arrived at 18:38:19Z on 1 January, and from where

Five ad_hoc uploads hit the cortex-datum Pages project between 18:25:25Z and 18:38:27Z. The last created build
`20270101183819`; every one was a direct upload, not a git build - the project's settings read `source: null` with
every `build_config` field null, so nothing was configured to build on a push.

The tree those uploads carried names commit `cf031975` in **aethongroup/cortex**, the old standalone repository,
whose subject is "Revert CORTEX: the served build 20261214185241, committed". It is a 154-file manifest where
main's tree has 282, and it is stamped with a clock id - a shape nothing in this repository can produce, because
`build.mjs` derives the id from the tree's bytes and exits 1 unless it matches `^v[0-9a-z]+$`.

The uploads came from this account, between 20:15 and 20:38 EET on 1 January, from a lane wiring CORTEX's account
state: it minted a token for `aethongroup/cortex`, cloned that repository, read its `scripts/deploy.sh` and ran
`wrangler pages deploy` five times. Not a stranger, and not a Git integration - a lane that could not reach the
product's real repository found a repository that looked like the product, built it green, and deployed it.

That is the failure this cut is shaped against: a deploy that is green, from a repository that carries the
product's name, serving a tree the product's own release process never made. The installers released at
17:24:17Z that day package `v4f1961160402`; the site served something else. The desk legs' live-versus-committed
checks exist to refuse exactly that, and they were right to - what was missing was anything that refused *before*
a release was cut, and anything that made the site's tree and the repository's tree the same question.

The account-state feature that lane wrote into `aethongroup/cortex` is not live and will not be. When CORTEX needs
it, it comes into `cortex/site-src` as a patch through the release chain, so it is built, stamped, gated and
served by the same process as everything else in this product.

## What a person sees

Nothing in the window changes. The version reads 5.162.46 and the app is the site's build at `v1953ca08078d`.

## Tests

- `bash tools/release/assert-cortex-stamp.sh` in commit mode: `v1953ca08078d` is the tree's own id, and
  `public/sw.js`, `public/index.html` and `public/manifest-files.json` all carry it.
- `node build.mjs` run a second time, on this commit with nothing uncommitted, changes none of the generated
  files - the same check step 7 of run 391 runs, passing here.
- The bump moves the id, and the carriers move with it in this commit: bumping the version alone, before the
  rebuild, derived `vbc1e315d757d`, a tree whose carriers would have named a build nobody could reproduce.
- `tools/release/chain-run.test.sh` gained a fake site that reports DRIFT and a case asserting the chain exits 1
  naming it; the case was watched going red before it was allowed to go green.

## The guard that was a deadlock

`tools/release/web-bytes-guard.sh` refused this deploy at first, and its refusal was the deadlock: the site
serves a foreign tree whose version it cannot read (`version <none> build 20270101183819`), the guard answered
COULD-NOT-RUN for anything unreadable, and a guard that refuses while the host is wrong cannot be the thing that
makes the host right. The rule is now split by side:

- the TREE unreadable still refuses (3) - our own bytes are the half we can always measure;
- the HOST unreadable proceeds (0) and prints which value it could not read and what the host answered instead;
- a readable value that DISAGREES still refuses, unchanged;
- the proof moves to the read AFTER the publish, where a run earns its verdict: `site-gate.py`,
  `assert-pages-api.sh` and `served-files.mjs` are red when they cannot measure or when they measure and
  disagree. A run may proceed on an unreadable before-state; it may never report success on an unreadable
  after-state.

The self-test carries the case that failed here, and it was watched going red against the old rule:
`served <none>/20270101183819 vs tree 5.162.46/v1953ca08078d -> unreadable-host`.
