# APK identity: one document, one path, five fields

Ruled 2026-12-18 09:33 EET, after reading all seventeen Android rows out of their own packages. Half the
fleet had no field to compare: the same facts were written under `pageId`, `pageStamp`, `source_commit` or
not at all, three packages carried no document, and six documents named a version without a build. A
document that cannot be compared is a document that will drift unnoticed, so the fix is the schema, not
one row at a time.

## The document

Every Android APK carries **`assets/version.json`** - that exact path, one JSON object:

```json
{
  "product": "eon",
  "version": "1.12.28",
  "build": "e6e5cffc",
  "commit": "630b1123c9a4...",
  "payload": "pe3b0c44"
}
```

| field | meaning | rule |
| --- | --- | --- |
| `product` | the product's feed key, lowercase | must equal the row it is published under |
| `version` | the product version the package carries | the number a person sees, not the build id |
| `build` | the content-addressed build id of the payload the package carries | `null` only for a product that packages no web payload, and then `note` says so in words |
| `commit` | the source commit the package was built from | full sha, the one the build actually used |
| `payload` | the id of the payload bytes, when the product has one | `null` when the product has no payload concept |
| `pageTag` | the page label a page-packaging product wraps, e.g. `almahdy-1.0.47` | optional; a product that packages a page names it here, so the package can say which version's page it carries |
| `pageId` | the page's own content id, e.g. `v836a098` | optional; the id the site's `version.json` publishes for the page the package wraps |

A product that packages no web page (STASH today) writes `build: null` plus a `note` that says why, and `payload`
follows the same rule as of 2027-01-02: `payload: null` is allowed only with the reason in the same `note`. Nine of
nineteen live rows were missing `payload` entirely, and writing a bare null into each of them would have produced nine
nulls nobody can read - a product with no payload concept and a writer that forgot the field look identical forever.
The reader refuses a bare null as `NULL-PAYLOAD-WITHOUT-REASON`, and `tools/release/identity-doc.py` will not write one. That is
a stated absence and it passes this schema; a null with no reason does not, because the next reader cannot
tell a shrug from a fact.

## `version` and `product_version` are not meant to be equal

A package may carry a second number beside `version`, and IDENT's does:

```json
{ "version": "2.2.76", "product_version": "2.2.75", ... }
```

`version` is the number the package ships under. `product_version` is the product's own number, which is
also the number the site's version.json carries. On a **store** build the two are equal. On a **channel**
build - the one with the in-app updater - `version` is the product's number plus one patch, so the two
differ by exactly one patch, every time, by construction.

That difference is the field's whole purpose. On 2026-12-17 IDENT's channel build shipped as 2.2.62 while
the product was 2.2.61, and four hours later the web tree was bumped to 2.2.62 with a different page. Both
documents said 2.2.62 and neither was wrong on its own terms, so nothing downstream could tell which number
it was holding. `product_version` makes that visible.

So a reader compares:

| read this | against | and expects |
| --- | --- | --- |
| `product_version` | the site's `version` | equal - the same product number |
| `version` | the package's own versionName | equal - the number Android enforces |
| `build` | the site's `build` | equal - the same web build |

Never `version` against `product_version`, and never one formula for every product: on 2026-12-21 two
correct fields were each reported as defects because a checker assumed one rule for the whole fleet - this
one, and LUCID's versionCode derivation, which is major*10000 + minor*1000 + patch rather than the fleet's
major*10000 + minor*100 + patch, recorded in tools/published-versioncode.txt.

## What is not the schema

`assets/build-identity.json`, `assets/build-stamp.json`, `assets/www/version.json` and
`assets/www/build.json` are read by `tools/release/apk-identity-schema.py` only so it can tell "this lane
wrote the facts somewhere else" from "this lane wrote no facts". Neither is compliant: the point of one
path is that a reader does not have to know which lane produced the package.

## The site side

A package can only be compared with its site if the site publishes a build id. Where a site's document
carries a version and no build, the site gets a build id - the same content-addressed one the payload
derives - so the comparison has two sides. A site that publishes a version alone is half a document.

## How it is checked

    python3 tools/release/apk-identity-schema.py            # every android row in the live feed
    python3 tools/release/apk-identity-schema.py --apk X.apk
    python3 tools/release/apk-identity-schema.py --selftest

It reads the document out of the published APK itself (a range request into the zip's central directory,
no full download) and prints one line per product with the verdict and the file it read. Verdicts: `OK`,
`DOC-AT-WRONG-PATH`, `WRONG-NAME` (the fact is present under another key), `FIELD-MISSING`, `NOT-JSON`,
`NULL-BUILD-WITHOUT-REASON`, `PRODUCT-DISAGREES`, `NO-DOCUMENT`, `COULD-NOT-READ`.

`--selftest` plants a document for every verdict and proves each one can fire, including the two that are
easiest to conflate: a missing field and the same fact under a different name.

## Measured 2026-12-18, feed 07:20:37Z

| verdict | count | products |
| --- | --- | --- |
| `NO-DOCUMENT` | 3 | ferry, hub, redline |
| `WRONG-NAME` | 8 | alhayat, alhayat-room, almahdy, cortex, cortex-full, forge, ident, stash |
| `FIELD-MISSING` | 6 | datum-tv, eon, lucid, nur, orion, prism |
| `OK` | 0 | - |

Nothing in the fleet meets the schema yet. The producers that must change are the Android legs in
`.github/workflows/` (enumerated by `tools/ci/android-identity.py`) plus FERRY and REDLINE, which write no
document at all, and the site documents that publish a version with no build id.

## `pageTag` and `pageId`, and why they are not `b` and `id`

ALMAHDY's package wrote its page label as `b` and its page id as `id` until 2026-12-29, while the
`build-identity.json` in the same APK called the same two facts `pageTag` and `pageId`. One APK described
one page two ways, and only the gate that read it knew the short names. The document and that gate moved
together, and the gate now refuses a package that still spells the label `b` by name rather than reading it -
a reader that quietly accepted both spellings would let the old one come back.

A field name is part of the contract, not a preference: the cost of two names for one fact is a reader that
looks for the one this product happens not to write.

## `b` in the store's `version.json` is a permanent alias

The store document (built by `almahdy-store-src/build.py`) carries `b` beside `version`, and it keeps it.
The APK's own document renamed that fact to `pageTag` on 2026-12-29 because the package's
`build-identity.json` already spelled it that way; the store's document did not, because its reader is a
browser nobody can redeploy: `404.html` reads `if (!j.b) return;` on the served document, in the person's
own tab.

Measured on https://almahdy-store.pages.dev: `/` and `/version.json` answer `cache-control: public,
max-age=0, must-revalidate`, and a missing path answers 404 with `no-store`. There is therefore no cache
window a drop date could wait out - the only thing still reading `b` after a deploy is a tab left open, and
no date bounds an open tab. Keeping the alias costs one line; removing it costs a shop PC its update check.
