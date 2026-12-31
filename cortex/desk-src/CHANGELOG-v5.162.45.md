# v5.162.45 — the desktop carries the site's number, and the settings panels stop printing "(s)"

## What shipped

This is the desktop cut of the CORTEX 5.162.45 tree. The app in this package is the site's own build at
`v4f1961160402`, copied file for file by `tools/release/desk-copy.mjs --sync` - 282 shared files, and
`PAYLOAD-STAMP.json` records which site build they came from, so a package can say what it contains.

- **One number, on both surfaces.** The desk package says 5.162.45, the same number `cortex/site-src/package.json`
  says, because `tools/release/products.json` records the decision that CORTEX is one family with one number owned
  by the site's package. Until this cut the desk sat on 5.162.35 while the site served 5.162.45, which is a
  product stating two numbers about itself.
- **The settings panels stop printing a count as "1 event(s)".** `tn(n, one, many)` picks the form for the count
  and translates the form it picked; six strings in the packages and cloud panels go through it, and the plural
  test no longer carries `app.js` as an exception - the bundle is held to the nouns instead.
- **Everything else in the 5.162.45 site build**, which is what this package contains: the keyboard normaliser
  reading the key's position, the Arabic and other locale packs as the site serves them, and the carriers
  restamped to the id the tree derives.

## What a person sees

The window says CORTEX 5.162.45, and the number under it is the number the site serves. The panels that used to
print `(s)` now print a sentence that agrees with its own count.

## Tests

`tools/release/desk-copy.mjs --check` passes against the site tree: the desktop's shared content is the site's
bytes at `v4f1961160402`, 282 files compared. The site suite that this package carries is green at 56 scripts, and
the plural fixture was proved able to fail before its pass counted - putting `update(s)` back into one call site
makes it red.

## What is not proved here

No pixel was looked at for this cut. The change is text and one number, and the package's own window is the same
window as the previous cut with different strings in it.

## Numbering

5.162.45 on the desktop and on the site, from this cut onward. The desktop's previous line (5.162.35) retires
rather than staying as a second truth: a person comparing the two surfaces should never have to work out which of
the product's numbers is real.
