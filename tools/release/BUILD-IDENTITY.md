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

## A file the stamp generates whole is out of the id; a file it edits at a field keeps the field blanked

Decided 2026-12-14, after definition 4 broke the fixed point on two products. Corrected the same day,
because the first version of the rule said "any file the stamp writes is excluded from the id entirely"
and that version was wrong.

What it would have broken: the stamp writes INTO sw.js (the cache name) and index.html (the meta tag) as
well as writing version.json whole - `stamp-build.mjs` prints "stamped cortex/site-src/public/index.html
with build ve2f85b8". Read literally, the rule took the service worker and the page out of the id, so a
change to the page's own markup would not have moved it. That is the hole definition 4 was written to
close, reopened by the rule meant to seal it. A rule about the id cannot be read as "whatever the stamper
touched", because the stamper touches the page.

Why the id broke in the first place: definition 4 hashes every tracked, served file, so version.json is in
the id. It was blanked in its `build` value only - the field the stamper wrote on the day that was
written. `lucid-stamp.mjs` then rewrote the file end to end (product, version, build, web) and dropped
`source_commit`, `server` and `id_def`, so the id depended on a document the id is written into: LUCID's
tree, stamped v15cb1dd, re-derived as v98269f3, and PRISM failed the same test one product over.

The rule, in two halves:

- A file the stamp GENERATES WHOLE - version.json, manifest-files.json - is out of the hash entirely.
  Nothing in it is evidence about the bytes: it is built from the id and the version and rewritten end to
  end. Blanking the field the stamper happens to write today means the next field it adds reopens the
  hole, and the hole is invisible until someone stamps twice and compares.
- A file the stamp EDITS AT A FIELD - sw.js's cache name, index.html's meta tag - stays in the id with
  that field blanked. That is not a guess about what the stamper writes next: the field is declared in
  products.json beside the regex that reads it, so the derivation and the stamp cannot disagree about
  where the id lives. A product that moves its carrier moves the declaration with it, which is one edit
  in one file rather than a rule the code keeps in step by hand.

Which half a file falls in is decided by whether the stamp owns the whole document, not by which tool
writes it. Ids issued before this correction are not comparable with ids issued after it: every tree that
carries version.json moved when the file left the hash, and the restamp that followed is the record of
which trees moved and to what.

## What the derivation assumes about everything it does not hash

Two assumptions, written down because both broke in one afternoon (2026-12-14) and neither was visible in
the id itself.

**The toolchain.** The id hashes committed bytes; a build turns those bytes into `app.js`. If two machines can
turn the same commit into different bytes, the id is not a fact about the commit, however carefully it is
derived. What pins it is the lockfile: `npm ci` from `cortex/site-src/package-lock.json`, locally and in the
deploy, so both derive the same id from the same commit. Measured that day: a clean clone with `node_modules`
removed and `npm ci` run derived the id the commit carried. A dependency that is not locked is the defect, not
the id.

**The generated files.** If a file is generated and served, the build that writes the manifest has to be the
thing that generates it. Until that day only the stamper emitted the locale packs, so a stamped tree carried
268 files and a freshly built one carried 164, and every deploy refused: "the tree is not the build of its own
source". `build.mjs` emits the packs now.

## The manifest is out of the id on purpose

`manifest-files.json` is generated whole, so it is out of the hash, like `version.json`. That is what lets it
be a directory walk - it describes every file the site serves, generated ones included, which is what a
package holds itself against - without the id depending on that list. Proved the only way that proves it:
the manifest's contents changed from 164 files to 268 and the id did not move (`vb078b4e` both times).

Do not pull it back into the id. That one edit would bring back both defects at once: the id would depend on a
document the stamp writes, and on whichever files the machine that wrote it happened to have.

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

## Commit first, then build - never the other way round

Decided 2026-12-12, after CORTEX site deploy run 48948658905 refused a tree that had been rebuilt
after it was stamped:

```
build stamp: page v9336244 | cache v9336244 | version.json v9336244 | manifest v9336244 - all four agree
build stamp: FAIL - the build id is not this tree: the page says v9336244, the bytes derive v744c18e
```

Every carrier agreed with every other carrier and none of them agreed with the bytes. That is what a
stamp written before the last edit looks like, and it is worse than no stamp: four files agreeing is
exactly the shape a reader takes as proof.

The order that cannot drift:

1. Commit the change to the sources. A tree that is not its commit cannot carry that commit's id, and
   the build refuses rather than guessing - `cortex/site-src/build.mjs` prints `this tree is not its
   commit` and stops.
2. Run the build **in the same working tree, on that commit**. The id is derived from the bytes that
   are about to ship, and all four carriers - page meta, service-worker cache name, `version.json`,
   the manifest - are written from that one derivation in one step.
3. Commit the carriers, or let the deploy run stamp its own copy. Either way the stamp is part of the
   build step, not a thing someone remembers to run afterwards.

The failure mode this prevents is not "someone forgot". It is "someone did it in the other order and
everything looked consistent": rebuilding `public/app.js` after the stamp leaves the carriers
internally consistent and externally wrong, and only a check that derives the id from the bytes - not
from the other carriers - can see it.

## What may be attached to a message

Decided 2026-12-12, after two packages turned up on his phone that no pipeline could account for: REDLINE
0.8.30, sent as `REDLINE-0.8.30.apk.txt` on 7 December, and FERRY, sent as `FERRY.apk.txt` on 12 December.
Neither was a release asset. Neither has a workflow run behind it. The REDLINE one cannot even be identified
now - the file exists only on his phone, so its certificate cannot be read and "does it install over what he
has" is unanswerable.

He asked to be sent the real app every update, renamed so the chat will carry it. That keeps working. The rule
is narrower than "never attach an APK", because that would take away the only way he installs anything on a
phone with no computer:

- **An attached APK is a published release asset, byte for byte.** The file you attach is the file the release
  serves, and its sha256 is the release's sha256. Not a rebuild of it, not a copy from a build directory.
- **The delivery names the release tag.** A message that carries a package says which release it is.
- **Nothing built in a sandbox is sent.** If it is not published, it is not sent. A package that cannot be
  pointed at a release is a package with no gates behind it, and the gates are the only reason any of these
  builds is worth trusting.
- The `.txt` rename is a transport detail, not a provenance one. It stays exactly as it is.

**A handover of an APK for delivery carries its release tag and its sha256, and a handover without them is
refused rather than sent.** The lane that built the file is the last place the check can happen mechanically:
by the time the file reaches whoever writes the message, the message is already being composed and a filename
with a hash fragment in it looks exactly like provenance. So the handover is the gate - a file offered for
delivery with no tag and no digest goes back to the lane, not into a chat.

The point is not ceremony. Every gate we own assumes the release is the only door to his phone; two packages
this week came through a different one, and one of them is now unidentifiable.


## A build may not generate content the repository does not hold

CORTEX, 2026-12-14: one commit, two ids. The repo tree derived `vdea9e4c`; the served site said `vcae0840`;
both gates were green. They were green because each compared like with like - the invariant compares the
repository to its own derivation, and the deploy compares served bytes to the build it had just made. Nobody
was lying and a person reading the two numbers saw a product that could not say what version it was.

The cause is that the build rewrites the shell before deriving the id: the served `app.css` was 90 bytes
larger than the committed one and the cache token moved from `5249-a652c684` to `5250-9a1c3579`. Two trees
per commit, and the id is a function of one of them.

**The rule.** If a file's bytes differ after the build, either the build is wrong or the file belongs in the
build. There is no third case. Where a cache token is the reason, the token is derived from content and
committed like anything else.

**The test**, `tools/release/second-tree.sh`, and it is cheap: run the build twice from a clean copy of the
tree and compare output against output (a build that differs run to run is not reproducible, so neither copy
is the tree anyone else gets) and output against the committed tree (every file that differs must be a
declared artifact prefix; a committed file the build rewrites is a second tree). It runs in
`build-id-invariant.yml` as the `second-tree` job, with a planted second tree in its own self-test.

    tools/release/second-tree.sh --root cortex --tree cortex/site-src --build 'node build.mjs'

This is the stamp-twice test applied to the whole output rather than to the id. The id test proves the id is
a function of the bytes; this one proves the bytes are the ones the repository holds.

## Every byte that ships is in the id, and the git index says which bytes those are

Definition 4 (2026-12-14). The id was derived under a list a person maintained per product, and the lists were
wrong in the direction that matters: LUCID's 106 `i18n/<code>.js` packs are committed files in the served tree,
the live site serves them (`/i18n/az-AZ.js` answered 200 with 20,871 bytes), and the list skipped them - so a hand
edit to a pack changed what shipped and left the id where it was. Two different artifacts could wear one id.

The rule now has no list: **the id covers every byte that ships.** A generated file is covered through the source
it is generated from; a committed file is its own source. The git index is what tells you which one a file is, so
the index decides, not a person. A file is left out of the id only when git does not track it.

Two consequences a product has to answer for, and the second is the one that gets forgotten:

- A generated file must be **ignored** beside the served tree, not merely absent from git. An untracked file that
  nothing ignores sits in the tree undeclared: it ships, it is outside the id, and a deploy that refuses to
  publish files no commit carries will refuse the tree. PRISM's `.gitignore` for its packs lives outside the web
  tree because a `.gitignore` inside a served tree is itself a served file and moves the id. CORTEX learned the
  same lesson the hard way on 2026-12-14 with 104 packs.
- The source a generated file comes from must be **tracked and complete**. A pack generated from a `.json` that
  is missing a language ships a language with nothing behind it, and no id will tell you. Measured for CORTEX on
  2026-12-14: 104 languages offered in `i18n/index.json`, 104 pack `.json`, no orphans either way, none empty.

`tools/ci/lint-served-tree-declarations.mjs` is the check: every file in a served tree must be tracked or
ignored, and an undeclared file is named with what to do about it.

## A desktop artifact carries no identity inside it, and the hub's release publishes none beside it

Measured 2026-12-17 on `hub-v1.1.18`, because a person was about to install it and the question was what the
download surfaces actually serve.

- The APK carries its build identity at the one path the fleet ruled, `assets/version.json`. The field list lives
  in `tools/release/APK-IDENTITY-SCHEMA.md` and is not restated here - two lists of one schema disagree within a
  month. Reading it out of the file is the check: a file named 1.1.18 containing 1.1.17 is exactly the defect this
  section exists to catch.
  `assets/build-identity.json` is **not** that document. The schema lists it among the paths a reader accepts only
  to tell "this lane wrote the facts somewhere else" from "this lane wrote no facts". This line said it was the
  document until 2026-12-31, and a lane that read it built the second document the schema exists to prevent -
  measured by counting both paths across sixteen published APKs that morning.
- The desktop payloads carry **no** such document. Unpacked, `resources/app.asar` holds the app's
  `package.json` and the packaged page tree, and nothing else about the build. `desk-identity.mjs` exists to
  write the document a desktop release should publish *beside* its artifacts
  (`build-identity-<container>.json`, read by `desk-behind-fleet.sh`), not inside them - and
  `hub-v1.1.18` published no such document: its four assets are the Setup.exe, the AppImage, the .deb and
  the APK. So `desk-behind-fleet.sh` reports COULD-NOT-RUN for the hub, which is the honest verdict: the
  document does not exist to read.

What the identity check is on desktop, as it stands:

1. The packaged `package.json` `version` inside `resources/app.asar`.
2. The packaged `ui/app.js` hashed and compared with the `app.js` the deployed site serves. Byte-identical on
   the AppImage; identical after CRLF normalisation on the Windows payload, because that build checks the
   tree out with CRLF - comparing raw bytes there reports a difference that is line endings, not code.
3. The published `sha256` of the artifact against the one the download router serves.

Done that way on 2026-12-17, the AppImage and the Setup.exe both read `datum-hub 1.1.18` with the same page
code the site served (`da2e10b6…`), and both matched their published sha256. That is a weaker claim than the
APK's, and it is the claim the artifacts actually support: two facts read out of the payload rather than one
document written by the leg that built it. If a desktop identity document is worth having for the hub, that
is a decision for the release lane - this section describes what exists, not what would be nicer.

## A restamp is not a build, and one field proves it

A restamp writes the id onto an artefact the product build would have written. It is legitimate when the build
cannot run where the lane is - CORTEX's 5.162.6 was restamped because the lane's clone had no node_modules for
esbuild - but it has a trap that produces a file which looks right and describes a state that is not true.

Measured on 2026-12-17: a restamp that skipped the product build wrote `version.json` with `"version": null`,
because filling that field is the product build's job. The artefact then claims an id and names no version, and
nothing downstream is checking the second half.

Two things follow.

1. After any restamp, run the product build where it can run and compare. CORTEX 5.162.6 was checked this way:
the build refused the uncommitted tree ("this tree is not its commit"), so the patch was committed first, and
then the build produced `vebc445b` - the same id the restamp carried - and left the tree unchanged. That is
what "the restamp was right" looks like: identical id, identical bytes.
2. A build refuses an uncommitted tree on purpose. An id that describes uncommitted bytes describes nothing
anyone can check out, so the refusal is the instrument working, not an obstacle to route around.

## A stamp is not a version, and a check may only compare numbers of the same kind

Decided 2026-12-22, after Al-Hayat's desktop cut was nearly sent to close a gap that did not exist.

The desktop shell's version (`alhayat-desktop-v2.6.24`, the wrapper) and the page's stamp
(`alhayat-web-2.7.14`, the bytes it wraps) are two different kinds of number. So are the phone's version
line and the page's stamp. Comparing across those kinds produces a gap that no cut can close, and the
next person is sent to close it.

The rule:

- A parity or freshness check may compare numbers of the same kind only: a page stamp against a page
  stamp (`tools/release/check-install-current.mjs`, `apk-behind-fleet.sh`, `desk-behind-fleet.sh`), or a
  release version against the version its own family declares.
- Any number that is a stamp rather than a version is excluded from version comparisons **by name**, not
  by shape. Two numbers that happen to look alike (`2.7.14` as a phone version, `alhayat-web-2.7.14` as a
  page stamp) are the trap, and a shape test cannot tell them apart.
- The check that answers "is this install wrapping the page the site serves now" reads `shellStamp` from
  the package's build-identity and compares it to the live page's `<meta name="build">`. Nothing else.

`tools/release/products.json`'s `publish_mode` is a different question and does not settle this one: it
says whether the platforms *within one tag family* must all be on a release before it publishes, which
is why a phone family is "alone" and a desktop family is "together". It has never said that a product's
phone and desktop share a version line.

## A digest's carrier is the file that ships beside the artefact, never a log line

Measured 2026-12-23, twice in one night, in the same lane.

The first time: a device gate was dispatched with a sha256 taken from `grep` over the cut run's log.
The gate downloaded the asset, measured 7,858,447 bytes and `319bcdae...`, refused to test a file that
was not the one it was told to test, and recorded COULD-NOT-RUN on the release. The gate was right. The
number handed to it was not the artefact's.

The second time: the same value was read the right way - `gh release download ... --pattern
*.apk.sha256`, then read the file - and the sha matched the bytes the gate pulled.

The rule. A log is a rendering of a value. The `.sha256` that ships beside the artefact IS the value.
Wherever a digest is compared, the expectation comes from the shipped file and the measurement comes
from the bytes, and a log line is at most a hint about where to look. A log line that agrees with the
bytes is a coincidence of the moment; one that disagrees is a wrong instruction wearing the same shape.

This is the same class as the rest of that night's work: a number nobody re-read, believed because it
looked like the right shape. The difference is that a digest is load-bearing in the strongest way - it
is the only thing that says the bytes being tested are the bytes being shipped.

## The identity document: written where it is measured, published by the leg that publishes

Settled 2026-12-23, after FORGE published a release with no document at all and CORTEX's publish step
reported a document it had not written.

A release can say which page it wraps only if the value was measured where the page was fetched, and
carried to the step that publishes. There are exactly two shapes in the fleet, and a new product picks
one of them rather than inventing a third.

**Shape 1, one workflow with two jobs (FORGE, IDENT mac).** The job that builds exposes what it measured
as job outputs - the page's own build stamp read out of the fetched `index.html`, and the pack it came
from - written to `$GITHUB_OUTPUT` in the same step that fetched the page:

    printf 'shell_stamp=%s\npack_tag=%s\n' "$SHELL_STAMP" "$PACK" >> "$GITHUB_OUTPUT"

The publishing job reads `needs.<build job>.outputs.shell_stamp`, passes it to
`tools/release/desk-identity.mjs`, attaches `build-identity-<container>.json` with
`publish-release-asset.sh`, and re-reads the release's asset list to confirm the file is on it.

**Shape 2, one workflow per platform (CORTEX desktop).** The build leg writes the stamp to
`$GITHUB_OUTPUT` (`live_build`) and the publish step writes `build-identity-<container>.json` from it,
uploads it, and checks the release carries it.

Three rules hold for both shapes, and they are the whole point:

- **Carry mode says so.** A publish that did not build - it downloaded an earlier run's artifact - has no
  stamp, and it must print `COULD-NOT-RUN: this run did not build, so the page it wrapped is not known
  here and no identity document was written` rather than write a document with a blank page build. A
  document that names nothing is worse than no document: it satisfies a presence check and answers no
  question. Measured 2026-12-23 on forge-desktop-v1.0.59, which published in carry mode and correctly
  shipped no document.
- **The publish step re-reads the release.** Attaching a file and believing it attached is how a release
  ends up with a document nobody can download. The step greps the release's own asset list for the file
  it just uploaded and fails if it is not there.
- **A product with no document is named, not assumed.** `desk-identity-present.sh` keeps listing the
  releases cut before their lane was wired. That list is the honest record of which builds cannot say
  what they wrap; it shrinks by new cuts superseding old ones, never by adding a document to an old
  release after the fact - a document written by hand about a build that has already shipped is a claim
  with no measurement behind it.

## The order of a bump: bump, land the label, derive, stamp

Measured on 2026-12-24, twice in one evening, on LUCID's web tree. The derived id hashes the tree's bytes,
and `version.json`'s `version` field is one of those bytes (its `build` field is normalised out). So:

1. bump the package (`lucid-desk-src/package.json` for LUCID);
2. run the stamp once, which lands the new version in `version.json` - an id derived before this belongs to
   the OLD version's bytes;
3. derive the id: `python3 tools/release/build-id.py <product> --from-tree <tree>`;
4. stamp again with that id, and confirm the derivation reads the same id back.

Skipping step 2 is the shape that cost 1.10.158 its deploy and produced a hygiene red the same night:
carriers that all agreed on one id, a derivation that said another, and the two apart because the stamp
itself moved the version the id is computed from. `web-tree-stamp.mjs --tree <tree>` prints it as "every
carrier agrees on X and the tree's own bytes derive Y - they agree with each other and are wrong together".
A stamp is not a fix for that; the order is.
