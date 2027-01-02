"""What kind of name identifies a product's page, and which field carries it.

THREE COMPARISONS, THREE IDEAS OF WHAT A PRODUCT IS. On 2027-01-02 the same defect was found three times in one
day, in three files: page-vs-site.py, check-package-matches-deployment.py and the finalize copy of the same
question. Each decided for itself whether a page is named by a display stamp or by a content id, and each got it
wrong in its own way, so each was fixed on its own and a fourth was one file away. The decision belongs in one
place, and this is it: every comparison asks this module instead of deciding.

THE TWO KINDS, and the fields that carry them:
  content-id  the page's <meta name="build"> is the build id, and the document carries it under build or
              buildDigest (ORION, EON, MAKTAB, ALHAYAT-ROOM)
  display     the page names a stamp (nur-web-v324) or a version, and the document carries the page's own name in
              webVersion, then stamp; version is the app's number and is the last resort, because a product whose
              page build really does carry its version (maktab-library) is named by it
"""
# pageStamp is ALHAYAT's field: its version.json is an APK pointer (versionCode, versionName, apk, sha256, size)
# whose only statement about the page is pageStamp, and a guard that did not know the field read the document as
# naming nothing at all - measured 2027-01-02, "names no version" about a document that names its page in
# pageStamp. A field a product uses is part of the identity record, not a thing each comparison discovers.
FIELDS = ('webVersion', 'stamp', 'pageStamp', 'version')


def page_name(record):
    """(field, value) for a display-kind page, in the order a document can carry its page's name.

    Returns ('', '') when the record names nothing, so the caller can say which declaration is missing rather
    than comparing an empty string with a page and calling it a mismatch.
    """
    for f in FIELDS:
        v = str((record or {}).get(f) or '').strip()
        if v:
            return f, v
    return '', ''


def content_id(record):
    """(field, value) for a content-addressed page: build first, then buildDigest."""
    for f in ('build', 'buildDigest'):
        v = str((record or {}).get(f) or '').strip()
        if v:
            return f, v
    return '', ''


def names_page(record, stamp):
    """Does this document name the page whose build stamp is `stamp`, and under which field?

    THE PACKAGE'S OWN DOCUMENT NAMES THE PAGE IN WHATEVER FIELD ITS PRODUCT USES. tools/desktop/assemble.mjs
    writes renderer/version.json with `build` = the packaged page's <meta name="build">, so a NUR package names
    nur-web-v324 under build and carries no stamp at all - measured 2027-01-02, nur-desktop finalize exit 3 on a
    correct package because the display branch looked only at stamp and webVersion. Asking every field the
    identity record knows, in one place, is what makes a correct package passable without loosening anything:
    a page passes only when the document carries its own name, whichever field that is.
    """
    stamp = str(stamp or '').strip()
    if not stamp:
        return '', False
    for f in ('build', 'buildDigest', 'stamp', 'webVersion', 'pageStamp'):
        v = str((record or {}).get(f) or '').strip()
        if v and (v == stamp or v in stamp or stamp in v):
            return f, True
    return '', False


def kind_from_workflow_text(text):
    """The kind a desktop workflow declares for its product, or '' when it declares none (a display stamp)."""
    import re
    m = re.search(r"kind:\s*'?([a-z-]+)'?", text or '')
    return m.group(1) if m else ''
