# How IDENT's Android builds are numbered

Decided 2026-12-12, by the user's agent, because the Android lane could not cut a build at all.

## The rule

 store build versionName = the product's number (sentrix-desk-src/package.json)

**A number that moves changes every page that carries it, so regenerate them all in one command.**
Measured 2026-12-21: bumping IDENT to 2.2.79 left the desk console page stale, the deploy refused and
named it, that page was rebuilt, and the deploy refused again naming the APK's phone page - two round
trips for one bump, because each refusal names only the first copy it finds. `node
tools/release/generated-copies.mjs --update` regenerates every generated copy whose generator it
records (five of them, both IDENT pages among them) and prints what it wrote; run it after the bump and
before the push, then `node tools/release/generated-copies.mjs` to see 0 stale.
 channel build versionName = the product's number + one patch
 versionCode = major*10000 + minor*100 + patch, for each of those names
 the product's number therefore steps by TWO per Android release

Both numbers are derived inside `.github/workflows/ident-android.yml`. Nothing types them: a dispatch
that gives a different store number is refused, and a dispatch that gives a channel number at all is
refused because it is derived.

## The order that keeps them equal (added 2026-12-14)

A consequence of the rule above, not part of it. Because the channel build is the product's number plus
one patch, the desktop bump and the Android cut cannot be dispatched in the wrong order.

Cut Android while the desktop tree is at N: the channel build publishes at N+1. The desktop's next bump
is then to N+1, and that is the alignment point - desktop and the channel family read the same number
with no further Android cut.

Do not bump the desktop to N+1 and then dispatch an Android cut: that cut is for product N+1, so it
publishes the channel build at N+2 and the phone is one patch ahead again. That is the divergence this
rule exists to remove, reintroduced by a well-meaning bump.

A parity check compares the desktop against the channel family and never against the store build. The
store build is the product's number, so it sits one patch behind the channel build by design; a check
against it would report a permanent one-behind that is correct, and a gate that is permanently red is a
gate everyone learns to ignore.

## The other lane that carries the product number (added 2026-12-14)

macOS carries the product's number too. `.github/workflows/ident-mac-release.yml` takes the version as an
input, refuses it unless `sentrix-desk-src/package.json` already says it, and publishes
`ident-mac-v<version>`. Nothing dispatches it for you: it is a manual cut, so a desktop bump that skips it
leaves the mac build behind. On 2026-12-14 the desktop was at 2.2.46 and the mac was at 2.2.43, because the
last mac cut ran at 06:45 that morning and no cut was dispatched for 2.2.44, 2.2.45 or 2.2.46.

So a desktop bump is not finished until mac is cut at the same number. That is the platform nobody in this
house can test, which is exactly why it is the one that quietly falls behind.

A mac cut waits on a macOS runner, and it is now the third product whose cut waits on one. So between the
desktop cut and the mac cut, `/version/ident/mac` reports `document_behind: true` with `observed_tag` naming
the desktop tag. Measured 2026-12-14 18:03 EET: mac served 2.2.46, behind, observed ident-v2.2.47, while
windows and linux served 2.2.47 current. That is the feed reporting the truth about a cut that has not run
yet, not a fault in the feed or in the release, and it belongs here as one line of the plan rather than being
rediscovered at each gate.

## Why

Two APKs of one product, one for the store and one that updates itself, cannot share a versionName.
`vc_full` has to be above `vc_store` so either installs over the other, and `tools/check-versioncode.py`
requires each APK's versionCode to equal the derivation from its own versionName. With one shared
versionName both derive the same code, so the lane could satisfy one rule or the other and never both.

Before 2026-12-11 the lane took both versionNames as dispatch inputs and the operator typed the next
number; that is how 2.2.31 (Android), 2.2.24 (Windows and Linux) and 2.2.16 (macOS) existed at once.
The fix for that was to stop typing the number. The fix for the collision is to derive the channel
build's number from the product's, which is what this file records.

## What to expect

A release reads like this:

| release | store build | channel build |
| --- | --- | --- |
| 1st | 2.2.32 / 20232 | 2.2.33 / 20233 |
| 2nd | 2.2.34 / 20234 | 2.2.35 / 20235 |

The next product number after a cut is the store build's number plus two. A person installing from
GitHub sees the channel build's number, which is one patch above the product's, and that is the only
place the two disagree.

## Next cut (recorded 2026-12-14)

 store 2.2.44 / 20244
 channel 2.2.45 / 20245

So the product's number must be **2.2.44** in `sentrix-desk-src/package.json` when this cut is dispatched,
and `ident-web` has to be re-stamped in the same commit: id definition 3 puts the product version inside the
web build id, so moving the number moves the id, and a tree left un-restamped is a tree whose carriers
disagree with its own bytes (which is what the whole-tree sweep reported on 13 December).

Why this cut exists rather than being folded into a cosmetic one: it is the first IDENT Android release whose
payload carries an identity document. Until 2026-12-14 the payload had neither `assets/build.txt` nor
`assets/version.json`, so `tools/release/gate/ident-verify.sh` refused every APK at "carries no
assets/build.txt" and `tools/release/apk-vs-site.py` could only answer COULD-NOT-RUN for IDENT - two checks
that had never executed, which looks exactly like two checks that pass. Both files are now written at build
time by `tools/release/ident-payload-stamp.py` and read back out of both finished APKs.

What to expect on the row after this cut: `apk-vs-site` will say BEHIND (order unreadable, version not bumped), because the page
inside the payload names web build `v5b6bcb4` while the web tree derives its current id. That is the row
working, not a regression: IDENT's payload page is a hand-woven assembly of the console page (a 3.4 KB bridge
script in ` `, `engine.js` and `catalog.js` inlined, `app.js`/`ota.js`/`sentrix-open.js` woven in) and
there is no generator for it, so it drifts from the web tree by construction. The fix is a payload builder
that takes `ident-web/index.html` as its input; until that exists, a BEHIND row is the true answer.

## A channel number and a product number can print the same string (found 2026-12-17)

Measured on the published APK and on the live site, not inferred:

  ident-android-v2.2.62 was cut at bccbfbb4, where the product's number was 2.2.61 - sentrix-desk-src/package.json
  and ident-web/version.json both say 2.2.61 there, and both pages carry build v6d8de90. The APK's channel
  number is 2.2.61 plus one patch, so its version.json says version 2.2.62 while the tree it was cut from says
  2.2.61 everywhere.

  Four hours later the web tree was bumped to 2.2.62 (bf10f8b) with a new page, build v8632401.

So the APK's 2.2.62 is a derived channel number and the site's 2.2.62 is the product's number, and the two
print the same string. The APK packaged a page at v6d8de90 while the site served v8632401, and every reader
that compares versions saw agreement. The fleet gate, pointed at the feed's zip document rather than at the
site, printed AHEAD - its verdict for a legitimate ship order - and exited 0 for four hours of drift.

  A channel number and a product number that print the same string are indistinguishable to every reader
  downstream. Nothing that compares versions can tell which of the two it is holding.

This is not a defect in the rule above; the rule is the reason both numbers exist. It is the cost of the
rule, written down so that no gate, parity check or person treats a version string as evidence that two
artifacts are the same release. Compare builds, which are the same kind of id on both sides, or compare
product_version with the product number - never channel version with product version.

What the ident lane did about it on the same day, so this is a record and not a request: ident-payload-stamp.py
now writes product_version beside version, so a channel build reads "version 2.2.62, product_version 2.2.61";
ident-android.yml refuses to cut an APK whose packaged page is not the build its tree derives, or whose label
is not the number the web tree carries; and the ident row in apk-behind-sites.tsv now names the site's own
version.json instead of the feed's zip document. Whether the numbering itself should change - and whether a
channel build should stop being indistinguishable from the next product number - is this document's call.
