# What a product tree carries, and where its build id comes from

Fleet rule, decided 2026-12-10 (PRISM first, every other product follows).

A build id is the hash of the bytes being shipped. It is written into the built tree at deploy and
pack time, never into the committed one.

## The committed tree carries a placeholder

- The id field in the tree holds a fixed placeholder, not an id: PRISM has
  `const CACHE="prism-static-vunstamped"` in `sw.js` and `<meta name="build" content="unstamped">` in
  `index.html`. Keep the `v` prefix so the derivation still blanks the field and the stamp can still
  find it.
- `node tools/release/page-integrity.mjs <tree>` must print `VERDICT PASS` on the source tree. It
  refuses a source tree that carries a real id, and that refusal is the point.
- Generated files are not tracked. PRISM's `i18n/<code>.js` packs are emitted from the `.json` beside
  them; the gitignore for them sits outside the web tree (`prism/desk-src/.gitignore`), because a
  `.gitignore` inside a served tree is itself a served file and moves the id.

Why: an id in a committed tree is a claim about bytes that were built, sitting in bytes that stopped
being those bytes the moment anyone edited the file. Nothing can check it, and on 10 Dec two lanes
editing `prism/desk-src/app` in the same minutes orphaned the stamp twice (c888211 carried vf5d4a97
over v1b7028a; 70b5df43 carried vf5d4a97 over va0a5c45). With a placeholder there is no stamp to
orphan.

## products.json says so in the same commit

```json
"build": { "file": "sw.js", "regex": "CACHE=\"prism-static-([^\"]+)\"",
           "content_addressed": true, "stamped_in_tree": false }
```

`stamped_in_tree: false` is what makes `node tools/release/tree-carries-its-id.mjs` report the tree as
stamped at pack time instead of failing it. It is a declaration that steps the check aside, not an
exemption: the check is replaced by the deploy's own derivation, which cannot be wrong about bytes it
is holding. Change the placeholder and this flag in ONE commit, or the two disagree.

## What the deploy requires and what the build asserts

- The deploy derives the id from the tree (`python3 tools/release/build-id.py <product> --from-tree
  <dir>`) and refuses when the tree does not carry the placeholder, which is the only way a stamped
  source tree can reach production.
- The build stamps that id into the built copy only (`stamp-build.mjs --src <tree> --out <out>`) and
  the output must pass `page-integrity.mjs <out> --require-stamp`, which compares the page meta to the
  service worker cache name.
- The output's `version.json` carries the same id, the product version and `source_commit`. An artifact
  (APK, installer, payload) carries the id of the page it packages and the commit it was built from,
  and a tag must name that same commit (`gh release create --target ${{ github.sha }}`).

## The trap

A rebase can revert the placeholder. If main moved while you were working, re-run
`page-integrity.mjs <tree>` after the rebase, before the push: the rebase applies their stamped bytes
over your placeholder without a conflict, and nothing else would say so. On 10 Dec the push was
rejected, and the placeholder had to be checked again after the rebase rather than assumed.

Same trap for the derivation: the id is a function of the tree, so any edit by any lane changes it.
Deploy, then cut the artifact from the tree that was deployed. The artifact must never be older than
the site.

## The sweep: a guard that greps the tree for its own id can never pass

After PRISM's placeholder landed, four scripts failed in one afternoon for the same reason: each
grepped the committed tree for the build id it was about to use. The id is not in the tree, so the
guard is red on every run, and the shape reads like a bad build rather than a stale guard.

- `tools/release/deploy-prism.sh` step 1 - checks the tree for the placeholder now.
- `tools/release/make-payload.mjs` - derived the id and stamped every staged cache name.
- `.github/workflows/prism-web-release.yml` - the guard that creates the release for a live build.
- `.github/workflows/prism-web-deploy.yml` - the same grep in the alternate deploy path.

When a product moves to the placeholder, grep every script that touches its tree for the id and
replace the check with two: the tree carries the placeholder, and the built copy carries the derived
id. `grep -rn 'CACHE="prism-static-' tools .github` is how these were found.

## A second version-bearing file in an artefact

An artefact that carries two answers to "what version is this" is the same defect as a stamped tree,
one layer down. PRISM-Android-1.0.120 shipped `assets/version.json` reading 1.0.118 / v474fb34 /
cddf3240 while `assets/build-identity.json` and the page meta said 1.0.120 / v54f09a4: the cut
refreshed two of the three and copied the third out of the payload, and nothing read it, so nothing
caught it.

The rules:

- A version-bearing file in the source tree is a placeholder. `build`, `version` and `source_commit`
  read `unstamped`; a real number in the tree is a stale number waiting for an artefact to copy it.
- Every version-bearing file in a built artefact is written from that build's own facts, never copied
  from an upstream stage. Copying is how a payload from yesterday ends up inside today's APK.
- After packaging, read the artefact back out of its packaged bytes and compare every one of them to
  the identity, plus the identity's version to the version this run was asked to build. Disagreement
  fails the build. Reading the staged files is not enough: the question is what is inside the artefact.
