#!/usr/bin/env python3
"""Is the newest published APK packaging the build the site is serving, now?

The failure this exists for (13 Dec): CORTEX's newest APK packaged web build v88298dc while the site had
been serving vc3ab7e9 since 14:26Z. The build-time comparison passed when the artifact was made and
nothing ever read it again - a check that grades once, at the moment of writing, is a receipt.

It reads the build id out of the artifact itself and compares it with the id the site serves right now.
A product names its build in different files and under different keys (Nur: assets/www/build-stamp.json,
"stamp"; every payload: assets/version.json, "build"; a build-identity.json carries the commit), so the
reader collects every id either side offers and compares like with like: stamps with stamps when both
have one, otherwise builds, otherwise whatever key they share. A key that says "null" is not an id.

  IN STEP       the APK packages the build the site serves                      exit 0
  AHEAD         the APK carries a build the site does not serve yet (printed)   exit 0
  BEHIND        the APK packages an older build than the site serves            exit 1
  BEHIND (order unreadable, version not bumped)  the ids differ and the versions do not order them  exit 1
  COULD-NOT-RUN either side could not be read                                   exit 3
  NO WEB BUILD  the artifact states, in its own identity document, that it has no web build at all   exit 4
                (web_build: "none"). Nothing to compare, and that is a fact about the product rather
                than a reader that could not find an id - the two must never print the same thing.

usage: apk-vs-site.py --apk FILE --site URL|FILE [--product NAME]
       apk-vs-site.py --doc FILE --site URL|FILE [--product NAME]
         --doc reads the identity from a published document instead of from inside an artifact. A desktop
         release cannot be opened without a container reader per format, and it should not need one: it
         publishes a small build-identity asset beside its artifacts, and that document is read here with the
         same pairing and the same verdicts as an APK. Two readers with two sets of words would drift apart
         exactly where they must agree.
       apk-vs-site.py --self-test      # the ten planted cases, then the suite proves it can fail
"""
import argparse, hashlib, json, os, re, shutil, subprocess, sys, tempfile, time, zipfile

# Every product names its build in its own place: Nur under assets/www/build-stamp.json as a stamp, the
# payload products under assets/version.json as a build, LUCID under assets/public/version.json, the
# identity file as a commit. So the reader does not carry a list of three paths and hope - it finds every
# identity document the package carries and uses the one the site can answer.
PACKAGED_PATTERN = re.compile(r'(^|/)(version|build-stamp|build-identity)\.json$')
SITE_DOCS = ['version.json', 'build.json']
# The document a site serves to describe the payload itself, when it offers one at a path. Checked before
# SITE_DOCS, because an app compared against a site's console is compared against the wrong surface.
PAYLOAD_DOCS = ['payload/version.json', 'payload/build.json']
# A page digest is the strongest pair this reader has: it says the APK packages the very bytes the site
# serves, not a build id that both sides agree to spell the same way. ALMAHDY is why it exists (14 Dec):
# its identity document carries pageStamp and pageMd5 beside the app's own commit, and the site's build.json
# carries the SITE tree's commit. Pairing commit against commit compared two different repositories and
# called a package that matched the served page byte for byte "behind". A page digest cannot be read by
# key name into that mistake, because a document only has one when it is talking about the page.
PAGE_MD5_KEYS = ['pageMd5', 'page_md5', 'pageMD5', 'pagemd5']


def page_md5_of_doc(doc):
    if not isinstance(doc, dict):
        return None
    for k in PAGE_MD5_KEYS:
        v = doc.get(k)
        if usable(v):
            return v.strip().lower()
    return None
# 'pageId' is the same fact 'id' used to spell on ALMAHDY's package: one APK described one page two ways,
# and the reader that pairs ids has to know the name the document now carries. 'id' stays in the list
# because other products' documents may still use it, and a list that dropped it would stop pairing them.
ID_KEYS = ['stamp', 'build', 'payload', 'id', 'pageId']


def usable(v):
    return isinstance(v, str) and v.strip() and v.strip().lower() not in ('null', 'undefined', 'none')


def ids_from(doc):
    out = {}
    if not isinstance(doc, dict):
        return out
    for k in ID_KEYS:
        if usable(doc.get(k)):
            out[k] = doc[k].strip()
    # The version a document names, under the name it has now or the one it had before CORTEX's package
    # identity gave the site's version a name of its own (2026-12-14): site_version and version land in the
    # same bucket, so a package made before that rename still compares with a site that publishes `version`.
    for k in ('version', 'site_version'):
        if usable(doc.get(k)):
            out['version'] = doc[k].strip()
            break
    if usable(doc.get('versionName')):
        out['versionName'] = doc['versionName'].strip()
    if usable(doc.get('commit')):
        out['commit'] = doc['commit'].strip()
    pm = page_md5_of_doc(doc)
    if pm:
        out['pageMd5'] = pm
    # The page a bundling package carries, named as a version rather than a digest: the Al-Hayat Room app writes
    # pageStamp beside its payload, and the site publishes the web version it serves. Kept out of ID_KEYS on
    # purpose - it is not one of the ids that can be paired freely, it is the answer to one specific question.
    if usable(doc.get('pageStamp')):
        out['pageStamp'] = doc['pageStamp'].strip()
    return out


def app_version(apk):
    """The APP's own versionName and versionCode, read from the artifact's AndroidManifest.xml.

    Why this exists: the row used to print `versionName <the payload's version>` and `versionCode unread`,
    because the only version it had was the web payload's, taken out of assets/version.json. Measured
    2026-12-23 on ORION: the gate reported "the APK is versionName 0.5.52 / versionCode unread" for an APK
    whose release notes say "app: versionName 0.6.8, versionCode 608" and whose payload was "web version
    0.5.52" - so the column named the web version as if it were the app's, for every product. Two numbers
    that answer two different questions (can this install over the one on the phone / which web build does
    it carry) must not be printed as one. tools/release/apk-versioncode.py already parses the binary
    manifest; this is the reader that uses it.
    """
    here = os.path.dirname(os.path.abspath(__file__))
    try:
        import importlib.util as _ilu
        spec = _ilu.spec_from_file_location('apk_versioncode', os.path.join(here, 'apk-versioncode.py'))
        mod = _ilu.module_from_spec(spec)
        spec.loader.exec_module(mod)
        _pkg, vc, vn = mod.read_apk(apk)
    except Exception:
        return None, None
    return (str(vn) if vn not in (None, '') else None,
            str(vc) if vc not in (None, '') else None)

def read_packaged(apk):
    try:
        zf = zipfile.ZipFile(apk)
    except Exception as e:
        return None, 'the artifact could not be opened (%s)' % e
    found = []
    # A DOCUMENT THAT IS THERE AND NAMES NOTHING THIS READER PAIRS IS NOT A DOCUMENT THAT IS ABSENT.
    # Measured 2026-12-29 on ALMAHDY's package shape: a version.json carrying only the keys the product used
    # to spell its page with made this function drop the file and answer "it carries no version.json,
    # build-stamp.json or build-identity.json under assets/ or www/" - a sentence that is FALSE about the
    # package and sends a reader to look for a missing file when the file is right there with keys this
    # reader does not know. The refusal was already loud (exit 3); the sentence was the defect. It now names
    # the document it read, the keys that document carries, and the keys it looked for.
    unread = []
    # The payload is read wherever the wrapper puts it: assets/ for the Gradle-built apps, and www/ or
    # assets/public/ for a Capacitor shell. DATUM TV ships its web under www/, so a reader that only knew
    # assets/ reported it as unreadable and the family stayed NOT MEASURED with a build record sitting in
    # the APK. The pattern still decides which files are candidates.
    for name in zf.namelist():
        if not name.startswith(('assets/', 'www/')) or not PACKAGED_PATTERN.search(name):
            continue
        try:
            doc = json.loads(zf.read(name).decode('utf-8', 'replace'))
        except Exception:
            unread.append((name, 'not JSON'))
            continue
        ids = ids_from(doc)
        if ids:
            found.append((name, ids))
        else:
            unread.append((name, ', '.join(sorted(doc)) if isinstance(doc, dict) else type(doc).__name__))
    if not found:
        if unread:
            looked = ', '.join(['stamp', 'build', 'payload', 'id', 'pageId', 'version', 'versionName', 'pageStamp'])
            seen = '; '.join('%s (keys: %s)' % (n, k) for n, k in unread)
            return None, ('it carries %s, and none of them names anything this reader pairs - it looked for %s'
                          % (seen, looked))
        return None, 'it carries no version.json, build-stamp.json or build-identity.json under assets/ or www/, so the build inside it cannot be read'
    # ONE PACKAGE, MORE THAN ONE BUILD ID. Measured 2026-12-17 on FERRY 0.1.17: assets/build-identity.json says
    # build v352ceb4 (the commit the package was cut from) while the page inside it carries
    # <meta name="build" content="vf2a13d7"> (the site build the page came from). Both are true of different
    # things, and a reader that pairs them calls a correct package behind - the ALMAHDY mistake in a new place.
    # So the reader says which id it used and what else it saw, rather than choosing silently.
    page_ids = []
    for name in zf.namelist():
        if not name.endswith('index.html'):
            continue
        try:
            m = re.search(rb'<meta\s+name="build"\s+content="([^"]+)"', zf.read(name))
        except Exception:
            continue
        if m:
            page_ids.append((name, m.group(1).decode('utf-8', 'replace')))
    if page_ids:
        doc_ids = set()
        for _n, ids in found:
            for k in ('build', 'stamp', 'id', 'payload'):
                if usable(ids.get(k)) and kind(ids[k]) == 'fingerprint':
                    doc_ids.add(ids[k])
        other = [(n, v) for n, v in page_ids if doc_ids and v not in doc_ids]
        if other:
            print('note: this package names more than one build id, and they are ids of different things:')
            for n, ids in found:
                for k in ('build', 'stamp', 'id', 'payload'):
                    if usable(ids.get(k)) and kind(ids[k]) == 'fingerprint':
                        print('      %s -> %s %s (the id the package was built from)' % (n, k, ids[k]))
            for n, v in other:
                print('      %s -> <meta name="build" content="%s"> (the id of the page it carries)' % (n, v))
            print('      the comparison below uses the identity document, not the page meta: pairing a package')
            print('      build with a page stamp compares two different things and reports a correct package as')
            print('      behind. The page stamp is compared against the site by the page, not by this reader.')
    return found, None


def read_declaration(apk):
    """An artifact that STATES it has no web build, rather than omitting one.

    STASH is the case: its identity document carries web_build: "none", build: null, a note saying its
    assets are locales only, and a payload id for the bytes it does carry. Read as "no build id", that
    document is the same COULD-NOT-RUN as a product that simply failed to stamp itself - the shrug the
    document was written to end. So the declaration gets its own verdict, and it is deliberately narrow:
    only web_build exactly "none" counts, a missing web_build falls through to the ordinary read, and a
    document that says "none" and also names a web build contradicts itself and is not trusted."""
    try:
        zf = zipfile.ZipFile(apk)
    except Exception:
        return None, None, None
    for name in zf.namelist():
        if not name.startswith('assets/') or not PACKAGED_PATTERN.search(name):
            continue
        try:
            doc = json.loads(zf.read(name).decode('utf-8', 'replace'))
        except Exception:
            continue
        if not isinstance(doc, dict):
            continue
        wb = doc.get('web_build')
        if isinstance(wb, str) and wb.strip().lower() == 'none':
            if usable(doc.get('build')) or usable(doc.get('stamp')):
                return None, None, ('it declares web_build "none" and also names a web build (%s), so the '
                                    'document contradicts itself' % (doc.get('build') or doc.get('stamp')))
            note = doc.get('note')
            return name, (note.strip() if isinstance(note, str) else ''), None
    return None, None, None


def cache_busted(url):
    """A served document read without a cache-buster is a guess about the past, and on 2026-12-19 that guess
    reddened a build that was right: the FORGE Android gate compared its payload against a site document an
    edge was still holding and refused a payload the site had been serving since the deploy forty seconds
    later. max-age=0 and must-revalidate are what the host claims; a query nobody has asked for before is
    what makes the answer this run's. Every site read this reader makes goes through here."""
    sep = '&' if '?' in url else '?'
    return url + sep + 'cb=' + str(int(time.time()))


LAST_URL = None


def fetch(url):
    """curl, not urllib: the sites sit behind Cloudflare, which answers urllib's own user agent with 403
    and would have made this check report that a product serves no build. curl is on every runner and in
    the tooling everywhere else."""
    global LAST_URL
    url = cache_busted(url)
    LAST_URL = url
    try:
        r = subprocess.run(['curl', '-fsSL', '--max-time', '25', url],
                           capture_output=True, timeout=40)
        if r.returncode != 0:
            return None
        return r.stdout
    except Exception:
        return None


def doc_url(u):
    """A site value that names ONE document, rather than a base to hang version.json on.

    IDENT is why (2026-12-14): its console host publishes no version.json and no build.json at all, and the
    identity of its web platform is a route on the feed, /version/ident/web. A row has to be able to name that
    document directly - otherwise the only way to watch the product is to point the gate at a route that does
    not exist, which reads as a product with no identity when it is a reader looking in the wrong place."""
    rest = u.split('://', 1)[1] if '://' in u else u
    return '/' in rest and rest.split('/', 1)[1].strip('/') != ''


def read_site(site, want_page=False):
    """EVERY identity document the site serves, merged, not the first one that answers.

    ORION is why: its build.json carries stamp orion-web-v562 and its version.json carries build
    b9d5d3d88de4. Reading only the first document that answered compared the APK's stamp against the site's
    build - two things of different kinds deciding a question, which is the rule this file exists to keep.
    Merging lets the best pair win: a stamp against a stamp when both sides have one, exactly as the
    docstring above promises. The documents that answered are printed either way, so a site whose two
    documents disagree is visible rather than averaged away.

    Returns (ids, where, page_digest). The page digest comes from a document that carries one, or - only when
    the caller says the artifact has one to compare against (want_page) - from the bytes of the page the site
    serves at its root. That fetch is not made otherwise: a digest nothing can be paired with is a request
    that only makes the run slower and the site's logs longer."""
    if site.startswith('http://') or site.startswith('https://'):
        if doc_url(site):
            raw = fetch(site)
            if not raw:
                return None, 'the document %s could not be read' % site, None
            try:
                parsed = json.loads(raw.decode('utf-8', 'replace'))
            except Exception:
                return None, 'the document %s is not JSON' % site, None
            ids = ids_from(parsed)
            page = page_md5_of_doc(parsed)
            if not ids and page is None:
                return None, 'the document %s names no build id' % site, None
            return ids, site, page
        # A site that offers the payload itself answers this first, and then it answers alone. The console
        # on sentrix.aethongroup.workers.dev is a different surface from the page the APK packages; pairing
        # the app against the console compares unlike things in one direction only, and the console's own
        # version id would ride along and make the row read behind for no reason. When the payload document
        # answers, the row names it as the thing it paired against.
        for doc in PAYLOAD_DOCS:
            url = site.rstrip('/') + '/' + doc
            raw = fetch(url)
            if not raw:
                continue
            try:
                parsed = json.loads(raw.decode('utf-8', 'replace'))
            except Exception:
                continue
            page = page_md5_of_doc(parsed)
            if page is None:
                continue
            return ids_from(parsed), '%s [%s: the payload the site offers]' % (site.rstrip('/'), doc), page
        merged, docs = {}, []
        page = None
        for doc in SITE_DOCS:
            url = site.rstrip('/') + '/' + doc
            raw = fetch(url)
            if not raw:
                continue
            try:
                parsed = json.loads(raw.decode('utf-8', 'replace'))
            except Exception:
                continue
            if page is None:
                page = page_md5_of_doc(parsed)
            ids = ids_from(parsed)
            if not ids:
                continue
            docs.append(doc)
            for k, v in ids.items():
                merged.setdefault(k, v)
        if want_page and page is None:
            raw = fetch(site.rstrip('/') + '/')
            if raw:
                page = hashlib.md5(raw).hexdigest()
                docs.append('the served page')
        if not merged and page is None:
            return None, 'it served neither version.json nor build.json with a build id in it', None
        return merged, '%s [%s]' % (site.rstrip('/'), ' + '.join(docs) or 'the served page'), page
    try:
        with open(site, encoding='utf-8') as f:
            parsed = json.load(f)
        return ids_from(parsed), site, page_md5_of_doc(parsed)
    except Exception as e:
        return None, 'the file could not be read (%s)' % e, None


def kind(v):
    """What KIND of thing an id is, because two ids of different kinds must never decide a question.

    This file already learned it once with an 8-hex id against a 16-hex fingerprint. ORION is the second
    lesson: its APK carries "build": "orion-web-v280" - a stamp, whatever the key is called - while its site
    answers "build": "b9d5d3d88de4" in version.json and "stamp": "orion-web-v562" in build.json. Comparing by
    key name put a stamp against a fingerprint; comparing by shape pairs the two stamps, which is the only
    pair that can be ordered."""
    s = (v or '').strip()
    if re.fullmatch(r'v?[0-9a-fA-F]{7,40}', s):
        return 'fingerprint'
    if re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9._-]*-v[0-9A-Za-z.]+', s):
        return 'stamp'
    if re.fullmatch(r'\d+(\.\d+)*', s):
        return 'version'
    return 'other'


def vparts(v):
    out = []
    for piece in (v or '').replace('-', '.').split('.'):
        out.append(int(piece) if piece.isdigit() else 0)
    return out or [0]


def order(pv, sv):
    if not pv or not sv:
        return 'same'
    a, b = vparts(pv), vparts(sv)
    n = max(len(a), len(b))
    a += [0] * (n - len(a)); b += [0] * (n - len(b))
    return 'behind' if a < b else ('ahead' if a > b else 'same')




# ---------------------------------------------------------------------------------------------------
# The cases. They live here, not only in a workflow, because this file is a gate: the fixture-coverage
# rule is that a refusal without a case that makes it fail has never been seen working. Each case plants
# an artifact and a site document and requires one of the four verdicts.
def _app_manifest(vcode, vname, pkg='dev.example.fixture'):
    """A real (binary) AndroidManifest.xml for a fixture APK, built by the reader that parses it."""
    import importlib.util as _ilu
    here = os.path.dirname(os.path.abspath(__file__))
    spec = _ilu.spec_from_file_location('apk_versioncode_fx', os.path.join(here, 'apk-versioncode.py'))
    mod = _ilu.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod._fixture(vcode, vname, pkg)


CASES = [
    # name, apk bytes (zip members), site doc, expected exit, a word the output must carry
    ('in step', {'assets/version.json': '{"product":"x","build":"vAAAA","version":"1.0.0"}'},
     '{"product":"x","build":"vAAAA","version":"1.0.0"}', 0, 'IN STEP'),
    # THE PAGE QUESTION, both directions (2026-12-16). The Al-Hayat Room package states the page it bundled as
    # pageStamp, and its site publishes the web version it serves; the site's versionName names the APK it hands
    # out, which is what this reader used to pair and call IN STEP while the packaged page was a release behind.
    ('the packaged page is the page the site serves',
     {'assets/build-identity.json': '{"product":"room","pageStamp":"1.5.16","versionName":"1.5.16","commit":"e8a2be91d59b"}'},
     '{"version":"1.5.16","versionName":"1.5.16","versionCode":10516}', 0, 'packaged page: 1.5.16'),
    ('the packaged page matches the page stamp the site publishes',
     {'assets/build-identity.json': '{"product":"hayat","pageStamp":"2.7.7","versionName":"2.7.7","commit":"e8a2be91d59b"}'},
     '{"versionName":"2.7.7","pageStamp":"2.7.7","versionCode":20707}', 0, 'packaged page: 2.7.7'),
    ('the packaged page is one release behind the page the site serves',
     {'assets/build-identity.json': '{"product":"room","pageStamp":"1.5.16","versionName":"1.5.16","commit":"e8a2be91d59b"}'},
     '{"version":"1.5.17","versionName":"1.5.16","versionCode":10516}', 1, 'packages page 1.5.16'),
    # The shape CORTEX's package carries from 2026-12-14: the site's version named site_version, and the
    # app's own version beside it. The site still publishes `version`, and the two have to compare - so the
    # case carries no build id at all, because with one the comparison would be made on the build and this
    # would prove nothing about the rename.
    ('in step with the site version named', {'assets/version.json': '{"product":"x","site_version":"1.0.0","package":{"name":"x","version":"9.9.9","versionCode":999}}'},
     '{"product":"x","version":"1.0.0"}', 0, 'IN STEP'),
    ('behind, with the site version named', {'assets/version.json': '{"product":"x","site_version":"1.0.0","package":{"name":"x","version":"9.9.9","versionCode":999}}'},
     '{"product":"x","version":"1.0.2"}', 1, 'BEHIND'),
    # Measured 2026-12-19 on datum-tv: the package names a version and nothing else, the site names a build.
    # This used to pair version against version and print IN STEP, which is a green about a comparison nobody
    # made. It is a cannot-say, with the sentence saying which side had nothing to compare with.
    ('the package names no build and the site does', {'assets/www/version.json': '{"version":"1.0.4"}'},
     '{"version":"1.0.4","build":"v9d5d24b"}', 3, 'artifact names none'),
    ('behind by version', {'assets/version.json': '{"product":"x","build":"vAAAA","version":"1.0.0"}'},
     '{"product":"x","build":"vCCCC","version":"1.0.2"}', 1, 'BEHIND'),
    ('ahead by version', {'assets/version.json': '{"product":"x","build":"vBBBB","version":"1.0.1"}'},
     '{"product":"x","build":"vAAAA","version":"1.0.0"}', 0, 'AHEAD'),
    ('same version, different build - and the line names the fault as a version that was not bumped',
     {'assets/version.json': '{"product":"x","build":"vAAAA","version":"1.0.0"}'},
     '{"product":"x","build":"vDDDD","version":"1.0.0"}', 1, 'order unreadable, version not bumped'),
    ('a stamp against a stamp', {'assets/www/build-stamp.json': '{"stamp":"nur-web-v239","build":"null"}'},
     '{"stamp":"nur-web-v239","build":"82ba5229"}', 0, 'comparing stamp'),
    # ORION's shape: the APK calls its stamp "build", the site answers a fingerprint under "build" and the
    # stamp under "stamp". Comparing by key name put a stamp against a fingerprint; by shape it pairs the two
    # stamps, which is the only pair that can be ordered.
    ('a stamp named build against a site that splits its ids',
     {'assets/www/version.json': '{"build":"orion-web-v280","version":"0.3.3"}'},
     '{"stamp":"orion-web-v562","build":"b9d5d3d88de4","version":"0.3.16"}', 1, 'against the site\'s stamp'),
    # STASH's shape: a document that states it has no web build. The verdict is its own, and the same
    # document with the declaration removed must still be COULD-NOT-RUN - otherwise the branch would swallow
    # a product that simply failed to stamp itself.
    ('an artifact that declares it has no web build',
     {'assets/version.json': '{"product":"stash","web_build":"none","build":null,"payload":"pe3b0c44","version":"1.0.14","note":"STASH packages no web page: its assets are locales only"}'},
     '{"build":"vAAAA"}', 4, 'NO WEB BUILD'),
    ('the same document with no web_build declaration',
     {'assets/version.json': '{"product":"stash","build":null,"payload":"pe3b0c44","version":"1.0.14"}'},
     '{"build":"vAAAA"}', 3, 'COULD-NOT-RUN'),
    ('a document that declares no web build and also names one',
     {'assets/version.json': '{"web_build":"none","build":"vAAAA","version":"1.0.0"}'},
     '{"build":"vAAAA"}', 3, 'contradicts itself'),
    # A published identity document instead of an artifact: the same pairing, the same verdicts.
    ('a document that names an older build', {'__doc__': '{"product":"x","build":"vAAAA","version":"1.0.0","container":"mac"}'},
     '{"build":"vCCCC","version":"1.0.2"}', 1, 'BEHIND'),
    ('a site that names no build', {'assets/version.json': '{"product":"x","build":"vAAAA","version":"1.0.0"}'},
     '{"product":"x"}', 3, 'COULD-NOT-RUN'),
    ('an artifact that names no build', {'assets/notes.txt': 'hello'},
     '{"product":"x","build":"vAAAA","version":"1.0.0"}', 3, 'COULD-NOT-RUN'),
    # THE CASE THIS READER GOT WRONG, measured 2026-12-29: the document is there and carries keys this reader
    # does not pair. The refusal was already exit 3; the sentence said the package carried no document at all.
    ('a document that is there and names none of the keys this reader pairs',
     {'assets/version.json': '{"b":"almahdy-1.0.50"}'},
     '{"build":"vAAAA","version":"1.0.0"}', 3, 'none of them names anything this reader pairs'),
    ('a document that is there and is not JSON at all',
     {'assets/version.json': '{oops'}, '{"build":"vAAAA","version":"1.0.0"}', 3, 'assets/version.json (keys: not JSON)'),
    ('a site that is not there', {'assets/version.json': '{"product":"x","build":"vAAAA","version":"1.0.0"}'},
     None, 3, 'COULD-NOT-RUN'),
    # The three ways a published identity document can fail to name anything. Each is its own refusal and its
    # own sentence, because "the document is broken" and "the document says there is nothing to compare" lead a
    # reader to different next steps, and the second one is a pass-shaped fact that must not read as a failure.
    ('a document that is not JSON at all', {'__doc__': 'this is not json'},
     '{"build":"vAAAA"}', 3, 'could not be read'),
    ('a document that is a JSON array, not an object', {'__doc__': '[1, 2, 3]'},
     '{"build":"vAAAA"}', 3, 'not a JSON object'),
    ('a document that names no build at all', {'__doc__': '{"product":"x","container":"mac"}'},
     '{"build":"vAAAA"}', 3, 'names no build'),
    # ALMAHDY's shape (14 Dec): the artifact names the page it packaged, the site's document names its own
    # tree's commit, and pairing those two commits called a matching package behind. The page digest decides
    # it, and the same package against a different served page must still go red.
    ('the APK packages the page the site is serving',
     {'assets/build-identity.json': '{"product":"almahdy","commit":"94e655c54faa393dd32583daa6cf90388a344f2f","version":"1.0.24","pageStamp":"t270-shell-list","pageMd5":"1720b29aed179caf250138888677e0f8"}'},
     '{"commit":"8ba9824b957fa087d76dda8661e130666f61d345","pageMd5":"1720b29aed179caf250138888677e0f8"}', 0, 'byte for byte'),
    # AL-HAYAT Room's shape (17 Dec): the package states the page it carries AND the web build it bundled, and
    # the site serves a page with the same stamp from a different build. The stamps agree, so the page-stamp
    # branch says IN STEP; the build ids do not, so this case requires the new rule to answer instead.
    ('the package bundles a web build the site is not serving',
     {'assets/build-identity.json': '{"product":"alhayat","pageStamp":"1.5.16","versionName":"1.5.16","build":"v01d1234","commit":"eeda7a1f6f57"}'},
     '{"product":"alhayat-room","version":"1.5.16","build":"v0e79876"}', 1, 'BEHIND'),
    ('the APK packages a page the site is not serving',
     {'assets/build-identity.json': '{"product":"almahdy","commit":"94e655c54faa393dd32583daa6cf90388a344f2f","version":"1.0.24","pageStamp":"t270-shell-list","pageMd5":"1720b29aed179caf250138888677e0f8"}'},
     '{"commit":"94e655c54faa393dd32583daa6cf90388a344f2f","pageMd5":"0badc0ffee0ddf00d0badc0ffee0ddf"}', 1, 'page bytes differ, no version to order them'),
    # THE APP'S NUMBER IS THE APP'S. Measured 2026-12-23 on ORION: the row read "versionName 0.5.52 /
    # versionCode unread" for an APK whose manifest says versionName 0.6.8 / versionCode 608 and whose web
    # payload was 0.5.52 - the web version printed as if it were the app's, for every product. This APK's
    # manifest and its payload disagree on purpose: the row must read the manifest.
    ('the app version is the APK\'s own, not its web payload\'s',
     {'AndroidManifest.xml': _app_manifest(999, '9.9.9'),
      'assets/version.json': '{"product":"orion","build":"vWEBPAY","version":"1.0.0"}'},
     '{"product":"orion","build":"vSITE01","version":"2.0.0"}', 1, 'app 9.9.9 (versionCode 999)'),
]


def _fixtures(tmp):
    made = []
    for i, (name, members, site, want_rc, want_word) in enumerate(CASES):
        apk = os.path.join(tmp, 'apk-%d.apk' % i)
        if '__doc__' in members:
            with open(apk, 'w', encoding='utf-8') as f:
                f.write(members['__doc__'])
        else:
            with zipfile.ZipFile(apk, 'w') as zf:
                for member, body in members.items():
                    zf.writestr(member, body)
        site_path = os.path.join(tmp, 'site-%d.json' % i)
        if site is not None:
            with open(site_path, 'w', encoding='utf-8') as f:
                f.write(site)
        else:
            site_path = os.path.join(tmp, 'no-such-site.json')
        made.append((name, apk, site_path, want_rc, want_word,
                     '--doc' if '__doc__' in members else '--apk'))
    return made


def suite(script, tmp):
    """Run every case against one script. Returns (passed, failed) lists of names."""
    passed, failed = [], []
    for name, apk, site, want_rc, want_word, flag in _fixtures(tmp):
        r = subprocess.run([sys.executable, script, flag, apk, '--site', site, '--product', 'x'],
                           capture_output=True, text=True, timeout=120)
        out = (r.stdout or '') + (r.stderr or '')
        if r.returncode == want_rc and want_word in out:
            passed.append(name)
        else:
            failed.append('%s (wanted exit %d and %r, got exit %d: %s)'
                          % (name, want_rc, want_word, r.returncode, out.strip().splitlines()[-1:] or ''))
    return passed, failed


# The cases this file has. The suite counts them as it runs them and fails when the two disagree, so this
# number is checked by the run rather than believed: tools/ci/lint-fixture-coverage.py reads it as the file's
# claim and refuses a declaration that nothing backs.
CASES_DECLARED = 28


def self_test():
    tmp = tempfile.mkdtemp()
    try:
        passed, failed = suite(os.path.abspath(__file__), tmp)
        ran = len(passed) + len(failed)
        print('CASES RUN: %d' % ran)
        if ran != CASES_DECLARED:
            print('selftest FAIL: the declaration says %d case(s) and the run executed %d'
                  % (CASES_DECLARED, ran))
            return 1
        # A site value that names one document, rather than a base to hang version.json on: IDENT's console
        # publishes no version.json at all, and its web identity is a route on the feed.
        docurl = (doc_url('https://aethon-dl.aethongroup.workers.dev/version/ident/web')
                  and not doc_url('https://nur-bpc.pages.dev')
                  and not doc_url('https://nur-bpc.pages.dev/'))
        print(('selftest ok' if docurl else 'selftest FAIL') +
              ': a site that names one document is told apart from a site base')
        if not docurl:
            return 1
        # Every site document this reader asks for carries a cache-buster, so a held copy cannot be compared
        # as if it were live. The case is here rather than in CASES because the cases plant local documents
        # and this is a fact about the URL the reader builds.
        # fetch() is called, not just cache_busted(): a case that only proved the helper works would pass
        # with the helper taken out of the one function that reads a site, which is the failure mode this
        # file's own suite is built to refuse. The URL is unroutable on purpose - what is asserted is the
        # command the reader built, not the answer.
        fetch('https://127.0.0.1:1/version.json')
        busted = LAST_URL or ''
        busted_q = cache_busted('https://x.test/version.json?a=1')
        if not (busted.startswith('https://127.0.0.1:1/version.json?cb=') and '&cb=' in busted_q):
            print('selftest FAIL: a site document is read without a cache-buster, so a stale copy held at an '
                  'edge would be compared as if it were what the site serves')
            return 1
        print('selftest ok: every site document read carries a cache-buster')
        for n in passed:
            print('selftest ok: %s' % n)
        for n in failed:
            print('selftest FAIL: %s' % n)
        # The suite proves itself: with the BEHIND refusal taken out, the behind case must go red. A case
        # that passes against a script whose refusal is gone was never testing the refusal.
        neutered = os.path.join(tmp, 'neutered.py')
        src = open(os.path.abspath(__file__), encoding='utf-8').read()
        stripped = src.replace(
            """is on the web and not in this APK.' % (label, apk_say, site_say, S))
        return 1""",
            """is on the web and not in this APK.' % (label, apk_say, site_say, S))
        return 0""")
        open(neutered, 'w', encoding='utf-8').write(stripped)
        _, nfailed = suite(neutered, tmp)
        if not nfailed:
            print('selftest FAIL: with the BEHIND refusal removed every case still passed, so the case '
                  'never tested the refusal')
            return 1
        print('selftest ok: with the BEHIND refusal removed the behind case goes red, so the case tests it')
        if failed:
            print('selftest FAIL: %d case(s) wrong' % len(failed))
            return 1
        print('PASS self-test: %d cases, and the suite fails when the refusal it proves is taken out' % len(passed))
        return 0
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def main():
    if '--self-test' in sys.argv[1:]:
        return self_test()
    ap = argparse.ArgumentParser()
    ap.add_argument('--apk')
    ap.add_argument('--doc')
    ap.add_argument('--site', required=True)
    ap.add_argument('--product', default='')
    a = ap.parse_args()
    if not a.apk and not a.doc:
        print('usage: apk-vs-site.py (--apk FILE | --doc FILE) --site URL|FILE')
        return 2
    label = a.product or 'this product'

    if a.doc:
        # The published document is the artifact's own statement about itself, so it is read exactly as a
        # document inside an APK is read - including the no-web-build declaration, which a desktop release can
        # make for the same reason a phone package can.
        try:
            with open(a.doc, encoding='utf-8') as f:
                doc = json.load(f)
        except Exception as e:
            print('COULD-NOT-RUN %s: the identity document could not be read (%s)' % (label, e))
            return 3
        if not isinstance(doc, dict):
            print('COULD-NOT-RUN %s: the identity document is not a JSON object, so it names no build' % label)
            return 3
        wb = doc.get('web_build')
        if isinstance(wb, str) and wb.strip().lower() == 'none':
            if usable(doc.get('build')) or usable(doc.get('stamp')):
                print('COULD-NOT-RUN %s: it declares web_build "none" and also names a web build (%s), so the '
                      'document contradicts itself' % (label, doc.get('build') or doc.get('stamp')))
                return 3
            print('NO WEB BUILD: %s declares web_build "none" in %s - there is nothing for it to be behind'
                  % (label, a.doc))
            return 4
        ids = ids_from(doc)
        if not ids:
            print('COULD-NOT-RUN %s: the identity document names no build, stamp, payload or version, so there '
                  'is nothing to compare' % label)
            return 3
        cands, why = [(a.doc, ids)], None
    else:
        decl, note, contradiction = read_declaration(a.apk)
        if contradiction:
            print('COULD-NOT-RUN %s: %s' % (label, contradiction))
            return 3
        if decl:
            print('NO WEB BUILD: %s declares web_build "none" in %s - there is nothing for this APK to be '
                  'behind, and that is the artifact saying so rather than a reader failing to find an id.%s'
                  % (label, decl, ' ' + note if note else ''))
            return 4

        cands, why = read_packaged(a.apk)
        if cands is None:
            print('COULD-NOT-RUN %s: %s' % (label, why))
            return 3
    sids, ssrc, s_page = read_site(a.site, want_page=any(ids.get('pageMd5') for _s, ids in cands))
    if sids is None:
        print('COULD-NOT-RUN %s: %s, so the build the site is serving was not read' % (label, ssrc))
        return 3

    # The page digest, when both sides have one, decides the question on its own and before anything else.
    # It is the only pair here that compares bytes rather than ids: ALMAHDY's identity document names the
    # page it packaged (pageStamp + pageMd5) while its site's build.json names the SITE tree's commit, so a
    # commit against commit paired two different repositories and reported a package that matched the served
    # page byte for byte as behind (measured 2026-12-14). A digest cannot be paired into that mistake.
    p_page = next((ids['pageMd5'] for _s, ids in cands if ids.get('pageMd5')), None)
    if p_page and s_page:
        if p_page == s_page:
            print('packaged page: %s  [byte for byte the page the site serves]' % p_page)
            print('IN STEP: %s packages the page its site is serving (%s), and the bytes agree, so what he '
                  'installs is what the page shows.' % (label, p_page))
            return 0
        print('BEHIND (page bytes differ, no version to order them): %s packages a page whose md5 is %s, and '
              'the site is serving a page whose md5 is %s. No version orders the two pages, so nothing '
              'downstream can tell which is newer - and an APK that packages different bytes from the page '
              'the site serves is the CORTEX 5.16.24 shape whatever the order.' % (label, p_page, s_page))
        return 1

    # THE WEB BUILD A PACKAGE BUNDLED DECIDES IT WHEN BOTH SIDES NAME ONE. Narrow on purpose (2026-12-17):
    # it fires only for a package that states the page it carries (pageStamp) AND the web build it bundled
    # (build), against a site that names a build of the same kind. It sits beside the page-stamp branch below
    # rather than replacing it, because that branch answers a different question and its own case is real: a
    # package whose page stamp is 1.5.16 against a site serving 1.5.17 IS behind, and reordering the branch
    # would have thrown that away. What the stamp cannot see is the page moving after the cut with no bump:
    # AL-HAYAT Room at 1.5.26 packaged commit eeda7a1f while the room host served ea738be5, and the stamps
    # agreed, because a stamp is a version and versions agree whenever someone wrote the same number twice.
    # A build id is the tree's own derivation, so it moves when the bytes do. Only the room family states both,
    # so no other product's pairing changes.
    p_build = next(((src, ids['build']) for src, ids in cands
                    if ids.get('pageStamp') and usable(ids.get('build')) and kind(ids['build']) == 'fingerprint'),
                   None)
    s_build = sids.get('build') if usable(sids.get('build')) and kind(sids.get('build')) == 'fingerprint' else None
    if p_build and s_build:
        print('packaged web build: %s  [%s]' % (p_build[1], p_build[0]))
        print('site web build:     %s  [%s]' % (s_build, ssrc))
        print('comparing the web build the package bundled against the one the site serves')
        if p_build[1] == s_build:
            print('IN STEP: %s packages web build %s, which is the build its site is serving.' % (label, s_build))
            return 0
        print('BEHIND (the web build ids differ): %s packages web build %s and the site is serving %s. The '
              'page inside the package is a different build from the one the site serves, and no version '
              'orders them, so nothing downstream can tell which is newer - the CORTEX 5.16.24 shape, and the '
              'one case a page stamp cannot see because the two stamps agree.' % (label, p_build[1], s_build))
        return 1

    # THE PAGE QUESTION WINS WHEN THE ARTIFACT NAMES THE PAGE IT PACKAGED. A package that bundles its web - the
    # Al-Hayat Room app ships assets/app.html beside assets/content.json - states the page it carries as
    # pageStamp, and the site publishes the web version it serves. Comparing anything else answers a different
    # question: until 2026-12-16 this reader paired versionName with versionName for that family and said IN STEP
    # while the packaged page was 1.5.16 and the site was serving 1.5.17. The person who matters runs the
    # packaged page, because the whole point of the package is that it opens with the network off; if it is a
    # release behind, they read something different from someone online, and no other check would notice.
    # Both sides have to be versions: ALMAHDY's pageStamp is a shell stamp (t270-...), and a shell stamp against a
    # web version is not a comparison - it is two different questions, so it falls through to the pairs below.
    p_stamp = next(((src, ids['pageStamp']) for src, ids in cands if ids.get('pageStamp')), None)
    # The site side of the page question, in the order it can be trusted: the site's own pageStamp when it has one
    # (AL-HAYAT's pointer carries the stamp of the page inside its APK), otherwise the web version it serves.
    s_web, s_web_key = None, None
    for k in ('pageStamp', 'version'):
        if usable(sids.get(k)) and kind(sids[k]) == 'version':
            s_web, s_web_key = sids[k], k
            break
    if p_stamp and s_web and kind(p_stamp[1]) == 'version':
        pstamp, pstamp_src = p_stamp[1], p_stamp[0]
        print('packaged page: %s  [%s]' % (pstamp, pstamp_src))
        print('site page:     %s  [%s %s]' % (s_web, ssrc, s_web_key))
        print('comparing the page inside the package against the page the site serves')
        if pstamp == s_web:
            print('IN STEP: %s packages the page its site is serving (%s), so what he reads offline is what '
                  'the page shows.' % (label, pstamp))
            return 0
        po = order(pstamp, s_web)
        if po == 'ahead':
            print('AHEAD: %s packages page %s and the site still serves page %s. The package carries a page '
                  'the site does not serve yet - a legitimate ship order, printed so nobody reads it as in '
                  'step.' % (label, pstamp, s_web))
            return 0
        if po == 'behind':
            print('BEHIND: %s packages page %s and the site serves page %s, so an install that opens with the '
                  'network off reads a page one release behind the one online.' % (label, pstamp, s_web))
            return 1
        print('BEHIND (order unreadable, version not bumped): %s packages page %s and the site serves page %s. '
              'The two pages differ and no version orders them, so nothing downstream can tell which is '
              'newer - and a package carrying a different page from the one the site serves is the CORTEX '
              '5.16.24 shape whatever the order.' % (label, pstamp, s_web))
        return 1

    # Like with like, chosen by SHAPE first and key name second. Every id either side offers is a candidate,
    # and the pair that wins is the one whose two values are the same kind of thing - two stamps, or two
    # fingerprints - preferring the same key name when there is a choice. A pair of different kinds is used
    # only when nothing else exists, and then the line says so, because that comparison cannot be ordered.
    ORDER = ['stamp', 'build', 'payload', 'commit', 'version', 'versionName']
    best, best_score = None, None
    for pk in ORDER:
        for src, ids in cands:
            if pk not in ids:
                continue
            for sk in ORDER:
                if sk not in sids:
                    continue
                # A pair under two different key names is allowed only when both values are a stamp or a
                # fingerprint - the two kinds whose shape is the thing being matched. Two "other" values
                # under different names (a payload against a build, say) are not a comparison, they are two
                # different questions, and pairing them invents a verdict.
                if pk != sk and kind(ids[pk]) not in ('stamp', 'fingerprint'):
                    continue
                same_kind = kind(ids[pk]) == kind(sids[sk])
                score = (0 if same_kind else 1,
                         0 if kind(ids[pk]) in ('stamp', 'fingerprint') else 1,
                         0 if pk == sk else 1,
                         ORDER.index(pk), ORDER.index(sk))
                if best is None or score < best_score:
                    best, best_score = (pk, sk, ids[pk], sids[sk], src), score
            break
    if best is None:
        named = '; '.join('%s names %s' % (src, sorted(ids)) for src, ids in cands)
        print('COULD-NOT-RUN %s: the artifact (%s) and the site (%s) share no build id, so nothing was '
              'compared' % (label, named, sorted(sids) or 'no id'))
        return 3

    pk, sk, P, S, psrc = best
    pids = dict(next(ids for src, ids in cands if src == psrc))
    pver, sver = pids.get('version') or pids.get('versionName'), sids.get('version') or sids.get('versionName')
    print('packaged: %s%s%s  [%s]' % (P, ' (version %s)' % pver if pver else '',
                                      ' from commit %s' % pids['commit'] if pids.get('commit') else '', psrc))
    print('site:     %s%s  [%s]' % (S, ' (version %s)' % sver if sver else '', ssrc))
    if pk == sk:
        print('comparing %s (%s against %s)' % (pk, kind(P), kind(S)))
    else:
        print('comparing the artifact\'s %s against the site\'s %s - the only pair of the same kind (%s against %s)'
              % (pk, sk, kind(P), kind(S)))

    # ONE SIDE NAMES A BUILD AND THE OTHER NAMES NONE. Measured 2026-12-19: datum-tv's APK carried
    # {"version": "1.0.4"} and nothing else, and its site had just been given build v9d5d24b. Pairing version
    # against version answered IN STEP - "what he installs is what the page shows" - for a package that cannot
    # name the build it holds. That is exactly the silence the ordering check exists to end: a row that reads
    # green because there was nothing to compare. When both sides name no build, comparing versions is the
    # honest comparison and it still happens; when only one does, this cannot say and says so.
    def names_a_build(groups):
        return any(kind(v) in ('build', 'stamp', 'fingerprint') for ids in groups for v in ids.values())
    p_build = names_a_build([ids for _src, ids in cands])
    s_build = names_a_build([sids])
    if p_build != s_build:
        print('COULD-NOT-RUN %s: %s, so whether they are the same build was not measured - the other side has '
              'no build id to compare with.' % (
                  label,
                  'the artifact names a build and the site names none' if p_build
                  else 'the site names a build and the artifact names none'))
        return 3

    if P == S:
        print('IN STEP: %s packages the build its site is serving (%s). What he installs is what the page shows.' % (label, P))
        return 0

    o = order(pver, sver)
    # THE SENTENCE NAMES TWO DIFFERENT THINGS, because it used to name them as one. It read
    # "packages 5.162.7 (version v1409286)", which looks like an app version beside a build id and was read
    # that way more than once. The pair being compared here is the ARTIFACT'S PAGE BUILD against the SITE'S
    # PAGE BUILD; the versions beside them are the site versions those builds belonged to, and the APK's own
    # versionName and versionCode are a third thing that this comparison never touched. Printed separately so
    # a reader can tell which number they are being asked to change.
    # THE APP'S NUMBER AND THE WEB'S NUMBER ARE TWO DIFFERENT FACTS, so they are printed as two. The app's
    # come from the artifact's own manifest; the web version is the payload's, named as the web's. Before this,
    # `versionName` was the payload's version and `versionCode` was never read at all - see app_version().
    app_vn, app_vc = app_version(a.apk)
    apk_vn = app_vn or 'unread'
    apk_vc = app_vc or 'unread'
    apk_say = 'the APK is app %s (versionCode %s), carrying web build %s (web version %s)' % (
        apk_vn, apk_vc, P, pver or 'unstated')
    site_say = 'the site serves page build %s (site version %s)' % (S, sver or 'unstated')
    if o == 'behind':
        print('BEHIND: %s: %s; %s. The page builds are the pair compared here - everything shipped since %s '
              'is on the web and not in this APK.' % (label, apk_say, site_say, S))
        return 1
    if o == 'ahead':
        print('AHEAD: %s: %s; %s. This APK carries a page build the site does not serve yet - a legitimate '
              'ship order, printed so nobody reads it as in step.' % (label, apk_say, site_say))
        return 0
    print('BEHIND (order unreadable, version not bumped): %s packages %s and the site serves %s, and both '
          'say version %s. A new build shipped under an unchanged version, so nothing downstream can tell '
          'which is newer - and an APK packaging a different build from the one the site serves is the '
          'CORTEX 5.16.24 shape whatever the order.' % (label, P, S, pver or 'unknown'))
    return 1


if __name__ == '__main__':
    sys.exit(main())
