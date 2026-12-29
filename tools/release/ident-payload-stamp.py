#!/usr/bin/env python3
"""Write the identity document the IDENT Android payload has never carried.

Every other product's APK says which build it is: LUCID's payload carries assets/version.json, Nur's carries
assets/www/build-stamp.json, and tools/release/apk-vs-site.py finds whichever it has. IDENT's payload carried
none of them - its assets/ was the page, the engine, the packs and two icons - so the apk-behind-site check
for IDENT was COULD-NOT-RUN rather than a pass or a fail. An APK that names no build looks exactly like one
that is behind, which is why this was invisible for as long as it was.

What it writes, and why each field is the one it is:

  product         "ident" - so a reader that finds several identity documents knows whose this is.
  build           the web build the payload's PAGE came from, read out of that page's own
                  <meta name="build">. This is the field apk-vs-site.py compares with the site, so it has to
                  be the site's kind of id. It is read, never written: a stamp this script invented would
                  claim the payload carries a build nobody checked, and the whole point of the row is to
                  notice when the payload is behind the site.
  payload         a content id over the payload's own bytes (sorted paths, version.json excluded, so writing
                  this file cannot change it). It names the artifact itself, which `build` deliberately does
                  not: `build` says which web build the page is, `payload` says which bytes are in the APK.
  version         the number this package ships under. For the channel APK that is one patch above the
                  product's own number, which is how 2.2.61's channel build came to call itself 2.2.62 - and
                  how, on 2026-12-17, an APK and a site both said 2.2.62 while their pages were four builds
                  apart. So `version` alone cannot answer "are these two the same release".
  product_version the product's own number, from the desk package, kept beside it (2026-12-17). On a store
                  build the two are equal; on a channel build this is the number the family was on when the
                  APK was cut, and it is the number a site's version.json also carries - so a reader compares
                  product_version with the site's version and gets a string equality that means something.
  source_commit   the commit the APK was cut from.
  id_def          the derivation definition `payload` was computed under, because an id without its
                  definition is not comparable with another one.

Refusals, because a document that cannot be checked is worse than none:
  - the page carries no <meta name="build">  -> nothing to say which web build it is;
  - the version source has no version       -> the document would carry a blank;
  - the commit is not a sha                  -> the document would name a branch, which is not a build.

  python3 tools/release/ident-payload-stamp.py --assets android/sentrix/assets \\
      --version-from sentrix-desk-src/package.json --commit "$GITHUB_SHA"
  python3 tools/release/ident-payload-stamp.py --assets android/sentrix/assets --show
"""
import argparse, hashlib, json, os, re, sys

STAMP = re.compile(r'<meta name="build" content="([^"]*)"')
ID = re.compile(r'^v[0-9a-z]+$')


def page_build(assets):
    page = os.path.join(assets, 'index.html')
    if not os.path.exists(page):
        sys.exit('FAIL: %s carries no index.html, so there is no page to name' % assets)
    with open(page, encoding='utf-8', errors='replace') as f:
        m = STAMP.search(f.read())
    if not m:
        sys.exit('FAIL: %s names no <meta name="build">, so which web build it is cannot be read - the payload '
                 'has to be built from a stamped page, not an unstamped one' % page)
    if not ID.match(m.group(1)):
        sys.exit('FAIL: %s carries a build %r that is not an id shape' % (page, m.group(1)))
    return m.group(1)


def payload_width():
    """The payload id's width, from the one declaration (tools/release/content-id.json).

    This function typed 7 until 2026-12-29, which is a second declaration of a fact the fleet keeps in one
    file. The cost of a typed width is on the record that morning: payload-check.sh typed 8 hex and refused
    EON's correct 12-hex stamp, so a correct artifact was refused for agreeing with the record. A
    declaration that cannot be read is a refusal here, not a guess."""
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'content-id.json')
    try:
        with open(path, encoding='utf-8') as f:
            doc = json.load(f)
    except Exception as e:
        raise SystemExit('FAIL: %s could not be read (%s), so the payload id\'s width is unknown and this '
                         'document would carry an id nothing declares' % (path, e))
    width = (doc.get('payload_products') or {}).get('ident', doc.get('payload_hex'))
    if not isinstance(width, int) or width < 4:
        raise SystemExit('FAIL: tools/release/content-id.json declares no usable payload width for ident '
                         '(got %r), so the payload id cannot be built' % (width,))
    return width


def payload_id(assets):
    """A hash of the payload's own bytes: every file, sorted, with version.json left out (it is this
    document, and a document that hashed itself could not be written)."""
    h = hashlib.sha256()
    for rel in sorted(os.listdir(assets)):
        p = os.path.join(assets, rel)
        if not os.path.isfile(p) or rel == 'version.json':
            continue
        h.update(rel.encode('utf-8') + b'\0')
        with open(p, 'rb') as f:
            h.update(hashlib.sha256(f.read()).hexdigest().encode('ascii') + b'\0')
    return 'p' + h.hexdigest()[:payload_width()]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--assets', required=True)
    ap.add_argument('--version-from')
    ap.add_argument('--commit')
    ap.add_argument('--product-version')
    ap.add_argument('--show', action='store_true', help='print the document that is already there')
    a = ap.parse_args()

    out = os.path.join(a.assets, 'version.json')
    if a.show:
        for path in (out, os.path.join(a.assets, 'build.txt')):
            if not os.path.exists(path):
                sys.exit('FAIL: %s does not exist' % path)
            print('== %s' % path)
            print(open(path, encoding='utf-8').read().rstrip())
        return

    if not a.version_from or not a.commit:
        sys.exit('FAIL: --version-from and --commit are both required: a document with no version or no commit '
                 'is the thing this exists to stop shipping')
    with open(a.version_from, encoding='utf-8') as f:
        version = (json.load(f) or {}).get('version') or ''
    if not version:
        sys.exit('FAIL: %s carries no version' % a.version_from)
    if not re.fullmatch(r'[0-9a-f]{7,40}', a.commit.strip().lower()):
        sys.exit('FAIL: --commit %r is not a commit sha' % a.commit)
    product_version = (a.product_version or version).strip()
    if not re.fullmatch(r'\d+(\.\d+)*', product_version):
        sys.exit('FAIL: --product-version %r is not a version number' % product_version)

    doc = {
        'product': 'ident',
        'build': page_build(a.assets),
        'payload': payload_id(a.assets),
        'version': version,
        'product_version': product_version,
        'source_commit': a.commit.strip().lower(),
        'id_def': 3,
    }
    with open(out, 'w', encoding='utf-8') as f:
        json.dump(doc, f, indent=2)
        f.write('\n')
    print('wrote %s' % out)
    for k in ('product', 'build', 'payload', 'version', 'product_version', 'source_commit', 'id_def'):
        print('  %-13s %s' % (k, doc[k]))
    # build.txt is the other half, and it is what tools/release/gate/ident-verify.sh reads back out of the
    # finished APK: the build line plus the sha256 of the page actually inside the package. Without it the
    # verify step refuses the APK outright ("carries no assets/build.txt"), and with it the package can be
    # proved to carry the page its own build line names.
    page_sha = hashlib.sha256(open(os.path.join(a.assets, 'index.html'), 'rb').read()).hexdigest()
    txt = os.path.join(a.assets, 'build.txt')
    with open(txt, 'w', encoding='utf-8') as f:
        f.write('build=%s\nsha256=%s\n' % (doc['build'], page_sha))
    print('wrote %s' % txt)
    print('  build=%s' % doc['build'])
    print('  sha256=%s' % page_sha)
    print('the payload carries web build %s; the site it is compared with serves its own version.json, and '
          'apk-vs-site.py compares these two build ids' % doc['build'])


if __name__ == '__main__':
    main()
