# eon-web is a copy of aethongroup/eon, not a source

Read this before changing anything in `eon-web/`.

`eon-web/` is the bytes of `aethongroup/eon` `web/public` at one commit, and the commit is recorded in
`eon-web-manifest.json` under `source`. Today that is `6678800`, eon 1.12.26, build `feaecd01`. The
manifest carries a byte length and sha256 for every file, and `tools/release/eon-web-mirror.py --check`
fails on a byte that differs, a file that appears, or a file that goes missing.

## Why it is a copy and not a source

`aethongroup/eon` owns `web/` and owns the site deploy (`site-deploy.yml`, `tools/site-gate.py`). Nothing
in this repository publishes `aethon-eon.pages.dev`. Until 15 December 2026 this directory was a
reconstruction pulled back down from the host by `tools/release/eon-web-recover.py` and then kept by
hand, and it had drifted from its own manifest on eight files: `index.html`, `eon.css`, `eon.js`,
`eon-open.js`, `i18n/ar.js`, `sw.js` and `version.json`. The i18n gates graded that tree, so a green about
EON's web packs was a green about bytes nobody serves. A copy that looks like a source is how an edit here
reads as a fix and publishes nothing.

`eon-web-verify.py --tree` did report those eight and did exit 1. What it never had was a runner: no
workflow and no pre-push row called it, so the red only existed when somebody typed the command. That is
why the mirror check is a job in `workflow-hygiene.yml` rather than another tool waiting for a person.

## How to change it

Change it in `aethongroup/eon`, merge there, then re-mirror:

```
git clone https://github.com/aethongroup/eon ~/eon
python3 tools/release/eon-web-mirror.py --source ~/eon --commit <sha>   # rewrites eon-web/ and the manifest
python3 tools/release/eon-web-mirror.py --check                        # what the hygiene job runs
```

The bytes come out of the commit object with `git archive`, never out of a working copy, so a dirty clone
cannot leak into the mirror. Nothing else writes this directory: do not stamp it, do not patch a file in
it, do not hand-copy a file into it. A build id written here names bytes nobody serves.

## What is deliberately not in it

- `fonts/cairo-arabic-400.woff2` and `-700.woff2`, which were here and are not in the source: the served
  stylesheet references no webfont at all (`grep -c 'fonts/' eon-web/eon.css` is 0), so they were a local
  artifact that no page loaded.
- `i18n-origin.json`, a record of how EON's packs were copied from the Android payload on 10 December. It
  moved to `tools/release/eon-web-i18n-origin.json`, where PRISM's equivalent already lives, because it
  describes the reconstruction and is not served.
- `i18n/README.md` and `NOT-THE-SERVED-TREE.md`, the notes that explained the reconstruction. This file
  replaces them.

## What still reads this directory

Around twenty tools read `eon-web/` and none of them publish it: the mirror and the recovered-tree reader
(`eon-web-mirror.py`, `eon-web-verify.py`), the i18n gates and census (`i18n_coverage.mjs`,
`i18n-generated-packs.mjs`, `i18n-placeholders.mjs`, `i18n-product-names.mjs`, `i18n_script_audit.mjs`,
`i18n_fragment_lint.mjs`, `i18n_misplaced_sweep.mjs`, `i18n-two-sided-sweep.mjs`, `i18n_arabic_*`), the
`no-has-selector.mjs` scan, the oauth single-source surface list (`datum-oauth-single-source.mjs`), the
deploy guard and `web-tree-stamp.mjs`. Two of them were already red before the mirror and are not caused
by it: `i18n_coverage.mjs` cannot find `tools/release/translation-route-languages.json`, and
`i18n_misplaced_sweep.mjs` throws `refKeysSet is not defined`.
