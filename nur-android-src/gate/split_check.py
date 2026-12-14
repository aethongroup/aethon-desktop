#!/usr/bin/env python3
"""Which recitations the package carries, and which the page tells a person it streams.

The package is the truth. Two subjects, one rule:

  artifact <apk>          the list the page loads (assets/www/data/audio-bundled.js, window.MK_BUNDLED)
                          against the recitations actually inside the APK. A key with no file is a play
                          button that produces silence; a file with no key is a recitation the page
                          refuses to play although it is right there.

  page <apk> <dump.xml>   the tags a story screen draws against that same list, verse by verse, from the
                          screen's own dump. A verse the list does not carry has to say so; a verse it
                          does carry must not.

Exit 0 pass, 1 fail, 3 could not read what it needed. Every failure names the verse or the key.
"""
# A cp1252 stdout raises UnicodeEncodeError on the Arabic paths and names these tools print, after the
# work is done and before the record is written. Importing the shared guard keeps the run alive and the
# log readable; tools/ci/lint-utf8-stdout.py fails a new tool that prints non-ASCII text without it.
import sys as _sys
for _stream in (_sys.stdout, _sys.stderr):
    try:
        _stream.reconfigure(encoding='utf-8', errors='backslashreplace')
    except Exception:
        pass
import html
import json
import re
import sys
import zipfile

LIST = 'assets/www/data/audio-bundled.js'
TAGS = ('بثّ', 'stream')
REF = re.compile(r'·\s*([0-9\u0660-\u0669]{1,3}):([0-9\u0660-\u0669]{1,3})')
ARABIC = str.maketrans('\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669', '0123456789')


def digits(s):
    return s.translate(ARABIC)


def key(k, a):
    return '%03d%03d' % (int(k), int(a))


def load_list(zf):
    """-> (dir, keys in file order) or a string saying what could not be read."""
    try:
        raw = zf.read(LIST).decode('utf-8', 'replace')
    except KeyError:
        return ('FAIL', 'the package carries no %s, so the page has no list and every verse says it '
                        'streams: a statement about the person\'s connection, not about the file' % LIST)
    m = re.search(r'window\.MK_BUNDLED\s*=\s*(\{.*\})\s*;?\s*$', raw, re.S)
    if not m:
        return ('FAIL', '%s does not assign window.MK_BUNDLED, so the page loads a list it cannot read' % LIST)
    try:
        obj = json.loads(m.group(1))
    except ValueError as e:
        return ('FAIL', '%s does not parse as JSON (%s), so the page cannot read its own list' % (LIST, e))
    keys = obj.get('keys')
    if not isinstance(keys, list) or not keys:
        return ('FAIL', '%s names no keys' % LIST)
    bad = [k for k in keys if not re.fullmatch(r'[0-9]{6}', str(k))]
    if bad:
        return ('FAIL', '%s carries %d key(s) that are not six digits, e.g. %r' % (LIST, len(bad), bad[0]))
    if obj.get('count') != len(keys):
        return ('FAIL', '%s says count=%r and lists %d keys' % (LIST, obj.get('count'), len(keys)))
    if len(set(keys)) != len(keys):
        return ('FAIL', '%s lists the same key twice (%d keys, %d distinct)' % (LIST, len(keys), len(set(keys))))
    d = obj.get('dir')
    if not d or not isinstance(d, str):
        return ('FAIL', '%s names no reciter folder, so no verse can be matched to a file' % LIST)
    prov = re.search(r'sha256\s+([0-9a-f]{64})', raw)
    return (d, [str(k) for k in keys], prov.group(1) if prov else None)


def artifact(apk):
    try:
        zf = zipfile.ZipFile(apk)
    except (OSError, zipfile.BadZipFile) as e:
        print('COULD NOT RUN: the package could not be opened (%s)' % e)
        return 3
    got = load_list(zf)
    if got[0] == 'FAIL':
        print(got[1])
        return 1
    d, keys, prov = got
    # The package keeps its recitations flat under assets/www/audio (the wrapper answers a request for the
    # site's own /data/<reciter>/<file> path from that folder), so the file name is the key and the folder
    # in the list is which reciter the page has to be on for the key to count.
    files, where = {}, {}
    for n in zf.namelist():
        if n.startswith('assets/www/audio/') and n.endswith('.mp3'):
            base = n.rsplit('/', 1)[-1][:-4]
            files[base] = n
            where[n.rsplit('/', 1)[0]] = where.get(n.rsplit('/', 1)[0], 0) + 1
    if not files:
        print('FAIL: the list names %d recitation(s) for %s and the package carries no .mp3 under '
              'assets/www/audio at all' % (len(keys), d))
        return 1
    if len(where) > 1:
        print('FAIL: the package keeps recitations in %d folders (%s); the page asks for one path, so only one '
              'of them can ever be served' % (len(where), ', '.join(sorted(where))))
        return 1
    # A list naming a reciter the page cannot select would make every verse claim to stream.
    try:
        rec = zf.read('assets/www/data/reciters.js').decode('utf-8', 'replace')
    except KeyError:
        rec = None
    if rec is not None:
        dirs = set(re.findall(r'''\bdir\s*:\s*['"]([^'"]+)['"]''', rec))
        if dirs and d not in dirs:
            print('FAIL: the list says its recitations belong to %s, which is not one of the %d reciter(s) the '
                  'page offers (%s) - so no verse would ever match it and every verse would say it streams'
                  % (d, len(dirs), ', '.join(sorted(dirs)[:4])))
            return 1
    missing = [k for k in keys if k not in files]
    extra = sorted(k for k in files if k not in set(keys))
    print('the list: %d keys, folder %s%s' % (len(keys), d, (', measured on sha256 %s' % prov) if prov else ''))
    print('the package: %d recitation file(s) under %s, for the reciter %s'
          % (len(files), list(where)[0], d))
    if missing or extra:
        if missing:
            print('FAIL: %d key(s) in the list have no file in the package, e.g. %s - the page would offer a '
                  'play button that produces silence' % (len(missing), ', '.join(missing[:8])))
        if extra:
            print('FAIL: %d recitation file(s) in the package are not in the list, e.g. %s - the page would '
                  'tell the person it streams a verse it carries' % (len(extra), ', '.join(extra[:8])))
        return 1
    print('PASS: every key has a file and every file has a key (%d of %d), so the page and the package agree '
          'about what plays without a connection' % (len(keys), len(keys)))
    return 0


def stories(zf):
    """Every packaged story as its verse sequence, in the order the page draws them."""
    out = []
    for n in zf.namelist():
        if not (n.startswith('assets/www/data/s-') and n.endswith('.js')):
            continue
        try:
            t = zf.read(n).decode('utf-8', 'replace')
        except (KeyError, OSError):
            continue
        pairs = [key(k, a) for k, a in re.findall(r'"k"\s*:\s*(\d+)\s*,\s*"a"\s*:\s*(\d+)', t)]
        if pairs:
            out.append((n.rsplit('/', 1)[-1], pairs))
    return out


def page(apk, dump):
    try:
        zf = zipfile.ZipFile(apk)
    except (OSError, zipfile.BadZipFile) as e:
        print('COULD NOT RUN: the package could not be opened (%s)' % e)
        return 3
    got = load_list(zf)
    if got[0] == 'FAIL':
        print(got[1])
        return 1
    d, keys, _ = got
    bundled = set(keys)
    try:
        with open(dump, encoding='utf-8', errors='replace') as f:
            xml = f.read()
    except OSError as e:
        print('COULD NOT RUN: the screen dump could not be read (%s), so nothing was compared' % e)
        return 3
    refs, tags = [], []
    # A page answer, not a dump: the page names each row's verse from its own index and says whether the
    # row carries a stream tag, so nothing here is parsed out of text that could be a clock. The shape is
    # {"rows": [{"k": 2, "a": 30, "tag": false}, ...]} in the order the rows are drawn.
    page_rows = None
    if dump.endswith('.json'):
        try:
            page_rows = json.loads(xml).get('rows')
        except Exception as e:
            print('COULD NOT RUN: the page answer could not be read as JSON (%s), so nothing was compared' % e)
            return 3
        if not isinstance(page_rows, list):
            print('COULD NOT RUN: the page answer carries no rows, so nothing was compared')
            return 3
    if page_rows is not None:
        for r in page_rows:
            if r.get('k') is None or r.get('a') is None:
                print('COULD NOT RUN: a row on the screen names no verse (%r), so the tags could not be '
                      'paired with the verses they sit on' % (r.get('ref') or r))
                return 3
            refs.append(key(r['k'], r['a']))
            if r.get('tag'):
                tags.append(len(refs) - 1)
    # In document order: a verse reference, then whatever the verse's own row draws.
    for raw in ([] if page_rows is not None else re.findall(r'\btext="([^"]*)"', xml)):
        t = html.unescape(raw).strip()
        if not t:
            continue
        m = REF.search(digits(t))
        if m:
            refs.append(key(m.group(1), m.group(2)))
            continue
        if t in TAGS:
            tags.append(len(refs) - 1)
    if not refs:
        print('COULD NOT RUN: the dump carries no verse reference, so this screen is not a story and the '
              'split was not read (a home screen has nothing to compare)')
        return 3
    if -1 in tags:
        print('FAIL: the screen draws a stream tag before any verse, so the tag does not belong to a verse')
        return 1
    known = stories(zf)
    seen = refs
    match = None
    for name, seq in known:
        if seq[:len(seen)] == seen:
            if match is None or len(seq) < len(match[1]):
                match = (name, seq)
    if match is None:
        print('COULD NOT RUN: the %d verse(s) on the screen (%s) are not the opening of any story in the '
              'package, so the list could not be held against this screen'
              % (len(seen), ', '.join('%d:%d' % (int(r[:3]), int(r[3:])) for r in seen[:4])))
        return 3
    name, seq = match
    tagged = set(tags)
    wrong_tag, no_tag = [], []
    for i, k in enumerate(seen):
        carries = k not in bundled
        if i in tagged and not carries:
            wrong_tag.append(k)
        # The last verse on the screen may have been cut off mid-row by the dump; its absence of a tag is
        # not evidence, so only the verses above it are judged for a missing one.
        if i < len(seen) - 1 and carries and i not in tagged:
            no_tag.append(k)
    def f(k):
        return '%d:%d' % (int(k[:3]), int(k[3:]))
    print('%s: %d verse(s) on the screen, %d of them not in the package, %d stream tag(s) drawn'
          % (name, len(seen), sum(1 for k in seen if k not in bundled), len(tags)))
    if wrong_tag or no_tag:
        if wrong_tag:
            print('FAIL: %d verse(s) carry a stream tag although the package carries them: %s'
                  % (len(wrong_tag), ', '.join(f(k) for k in wrong_tag[:8])))
        if no_tag:
            print('FAIL: %d verse(s) the package does not carry are drawn without a stream tag, so the screen '
                  'offers a play that needs a connection and does not say so: %s'
                  % (len(no_tag), ', '.join(f(k) for k in no_tag[:8])))
        return 1
    print('PASS: every tag sits on a verse the package does not carry, and every such verse above the last '
          'one on the screen carries its tag - the split is on the glass, not only in the file')
    return 0


def main(argv):
    if len(argv) == 3 and argv[1] == 'artifact':
        return artifact(argv[2])
    if len(argv) == 4 and argv[1] == 'page':
        return page(argv[2], argv[3])
    print('usage: split_check.py artifact <apk> | split_check.py page <apk> <dump.xml>')
    return 3


if __name__ == '__main__':
    sys.exit(main(sys.argv))
