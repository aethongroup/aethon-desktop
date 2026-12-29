#!/usr/bin/env python3
"""Write the identity document STASH's APK has never carried.

The published STASH APK names no build: its assets/ is locales/ and nothing else, so
tools/release/apk-vs-site.py answers COULD-NOT-RUN for it rather than a verdict, and an APK that names no
build looks exactly like one that is behind.

STASH is the case the document has to state rather than leave out. LUCID, Nur and IDENT package a page, so
their stamp can name the web build that page came from. STASH packages no page at all - it is the downloader,
not a site in a shell - so there is no web build for it to be behind, and the difference between "no web
build" and "the build forgot the stamp" is exactly what a reader needs to be able to tell. So this writes
`"web_build": "none"` and says why in a note, instead of leaving the field out or filling it with a number
that would compare against a site page that does not exist.

What it writes:

  product         "stash".
  web_build       "none" - stated, not omitted, for the reason above.
  build           null, because there is no web build id to name. A reader that wants one gets null, not a
                  plausible-looking string this script made up.
  note            one line saying what STASH's payload is, so nobody has to guess why build is null.
  payload         a content id over the payload's own bytes, sorted paths with version.json left out, under
                  the same definition as tools/release/ident-payload-stamp.py (id_def 3).
  version         the versionName this build was given - the same VNAME the build script already refuses to
                  run without, so the document and the manifest cannot disagree.
  source_commit   the commit the APK was cut from.
  id_def          3, the payload-id derivation this file is comparable under.

Refusals, because a document that cannot be checked is worse than none: no version, a commit that is not a
sha, or an assets directory that does not exist all stop the build.

  python3 tools/release/stash-payload-stamp.py --assets stash-android-src/app/assets \\
      --version "$VNAME" --commit "$GITHUB_SHA"
  python3 tools/release/stash-payload-stamp.py --assets stash-android-src/app/assets --show
"""
import argparse, hashlib, json, os, re, sys


def payload_width():
    """The payload id's width, from the one declaration (tools/release/content-id.json).

    Typed 7 until 2026-12-29. A width carried in a writer is a second declaration of a fact the fleet keeps
    in one file, and the day the two disagree a correct artifact is refused for agreeing with the record -
    measured that morning on EON, where a reader typed 8 and the declaration said 12. A declaration that
    cannot be read is a refusal here, not a guess."""
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'content-id.json')
    try:
        with open(path, encoding='utf-8') as f:
            doc = json.load(f)
    except Exception as e:
        raise SystemExit('FAIL: %s could not be read (%s), so the payload id\'s width is unknown and this '
                         'document would carry an id nothing declares' % (path, e))
    width = (doc.get('payload_products') or {}).get('stash', doc.get('payload_hex'))
    if not isinstance(width, int) or width < 4:
        raise SystemExit('FAIL: tools/release/content-id.json declares no usable payload width for stash '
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
    ap.add_argument('--version')
    ap.add_argument('--commit')
    ap.add_argument('--show', action='store_true', help='print the document that is already there')
    a = ap.parse_args()

    if not os.path.isdir(a.assets):
        sys.exit('FAIL: %s is not a directory, so there is no payload to name' % a.assets)
    out = os.path.join(a.assets, 'version.json')
    if a.show:
        if not os.path.exists(out):
            sys.exit('FAIL: %s does not exist' % out)
        print(open(out, encoding='utf-8').read().rstrip())
        return

    if not a.version or not a.commit:
        sys.exit('FAIL: --version and --commit are both required: a document with no version or no commit '
                 'is the thing this exists to stop shipping')
    version = a.version.strip()
    if not re.fullmatch(r'[0-9A-Za-z._-]+', version):
        sys.exit('FAIL: --version %r is not a versionName this app can carry' % version)
    commit = a.commit.strip().lower()
    if not re.fullmatch(r'[0-9a-f]{7,40}', commit):
        sys.exit('FAIL: --commit %r is not a commit sha' % a.commit)

    doc = {
        'product': 'stash',
        'web_build': 'none',
        'build': None,
        'note': 'STASH packages no web page: its assets are locales only, so there is no web build for this '
                'APK to be behind. The payload id names the bytes it carries.',
        'payload': payload_id(a.assets),
        'version': version,
        'source_commit': commit,
        'id_def': 3,
    }
    with open(out, 'w', encoding='utf-8') as f:
        json.dump(doc, f, indent=2)
        f.write('\n')
    print('wrote %s' % out)
    for k in ('product', 'web_build', 'build', 'payload', 'version', 'source_commit', 'id_def'):
        print('  %-13s %s' % (k, doc[k]))


if __name__ == '__main__':
    main()
