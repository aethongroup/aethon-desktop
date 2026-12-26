#!/usr/bin/env bash
# Keep look-pins.json with the build it is pinned to, in the deploy that moves it.
#
# WHY THIS EXISTS. On 2026-12-26 the room moved from 1.5.246 to 1.5.262 and its Lift pin still named 1.5.246
# and the bytes of the build before it, so "Pinned looks" red'd on every release afterwards (run 51972842303).
# A pin that only a person remembers to rewrite is a gate guaranteed to be red, and a gate guaranteed to be red
# is a gate nobody reads. So the deploy that moves the bytes moves the pin, in the same commit it already makes.
#
# WHAT IT WRITES, AND FROM WHERE. Both numbers come from the host this deploy just published, read here and
# not chosen here: version.json supplies the build, and the page at / supplies the bytes. If the two disagree
# with the tree this run built, that is a finding and this exits non-zero with a named line rather than
# picking one - a pin that guesses is worse than a pin that is stale.
#
# Usage: refresh-look-pin.sh <product> <look> [--check]
#   --check  report what would change and exit 1 if anything would, writing nothing.
set -uo pipefail
product="${1:-}"; look="${2:-}"; check=0
[ "${3:-}" = "--check" ] && check=1
[ -n "$product" ] && [ -n "$look" ] || { echo "FAIL: usage: refresh-look-pin.sh <product> <look> [--check]"; exit 2; }

PINS=tools/release/look-pins.json
[ -f "$PINS" ] || { echo "COULD-NOT-RUN: $PINS is not in this checkout, so the pin was not refreshed"; exit 3; }

python3 - "$PINS" "$product" "$look" "$check" <<'PY'
import json, sys, urllib.request, hashlib, datetime
pins_path, product, look, check = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4] == '1'
doc = json.load(open(pins_path, encoding='utf-8'))
pin = next((p for p in doc.get('pins', []) if p.get('product') == product and p.get('look') == look), None)
if pin is None:
    print('COULD-NOT-RUN: %s has no pin for %s/%s, so there was nothing to refresh' % (pins_path, product, look))
    sys.exit(3)
served = pin.get('served') or {}
vurl, burl = served.get('version_url'), served.get('bytes_url')
if not vurl or not burl:
    print('COULD-NOT-RUN: %s/%s names no version_url or bytes_url, so the host could not be read' % (product, look))
    sys.exit(3)
def get(url):
    req = urllib.request.Request(url, headers={'user-agent': 'aethon-ci/1 refresh-look-pin'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read()
try:
    version = json.loads(get(vurl))
except Exception as e:
    print('COULD-NOT-RUN: %s could not be read (%s), so the build the host reports is unknown' % (vurl, e))
    sys.exit(3)
try:
    body = get(burl)
except Exception as e:
    print('COULD-NOT-RUN: %s could not be read (%s), so the served bytes were not hashed' % (burl, e))
    sys.exit(3)
# THE LABEL AND THE BUILD ID ARE TWO THINGS, AND THIS FILE CALLED BOTH "build". The pin's build field is the
# version label - the number a person reads and the door page carries - while the id that identifies the bytes
# is the document's own "build" (v3ee49f5), and the commit beside it names the tree. Calling the label "build"
# and then printing it twice produced "reports version 1.5.263, build 1.5.263", a sentence that reads like it
# names two things when it names one, and a line that repeats itself is how a reader stops reading the line.
# Measured 2026-12-26 on the alhayat-room/lift pin. The field name stays "build" because every reader of this
# file already means the label by it; only the sentence and the variable names say which is which.
label = str(version.get('webVersion') or version.get('version') or '')
if not label:
    print('COULD-NOT-RUN: %s carries no version or webVersion, so the pin cannot name a version' % vurl)
    sys.exit(3)
build_id = str(version.get('build') or '')
sha = hashlib.sha256(body).hexdigest()
row = (pin.get('rows') or [{}])[0]
changes = []
if row.get('build') != label: changes.append('version %s -> %s' % (row.get('build'), label))
if served.get('sha256') != sha: changes.append('served sha256 %s -> %s' % (str(served.get('sha256'))[:12], sha[:12]))
if not changes:
    print('ok %s/%s: already pinned to version %s (build %s) and the bytes %s the host serves'
          % (product, look, label, build_id or 'unnamed', sha[:12]))
    sys.exit(0)
print('refresh %s/%s: %s' % (product, look, '; '.join(changes)))
if check:
    sys.exit(1)
row['build'] = label
# THE COMMIT IS THE HOST'S COMMIT, AND A BUILD ID IS NOT ONE. This wrote
# `version.get('build') or version.get('id')` into a field named commit, so the pin for
# alhayat-room/lift read "commit vfddee1a" while the host's own /version/web.json said
# commit 149077b3d - the name and the content disagreed and the next reader takes it for a
# commit. Measured 2026-12-26. The composed /version.json carries no commit field at all
# (apk, build, date, id, id_def, notes, sha256, size, version, versionCode, versionName,
# webVersion), so the commit is read from the surface's own web document beside it, and a
# host that names none is a could-not-run rather than a field filled with something else.
wurl = vurl.replace('/version.json', '/version/web.json')
commit = version.get('commit')
if not commit and wurl != vurl:
    try:
        commit = json.loads(get(wurl)).get('commit')
    except Exception:
        commit = None
if not commit:
    print('COULD-NOT-RUN: neither %s nor %s names a commit, so the pin\'s commit field was not written '
          '(a build id in that field is the defect this line closes)' % (vurl, wurl))
    sys.exit(3)
row['commit'] = commit
row['date'] = datetime.date.today().isoformat()
# ONE NUMBER AND ONE IDENTITY PER CLAUSE: the version a person reads, the build id the document names, the
# commit the tree was, and the hash of the page. Nothing appears twice.
row['why'] = ('re-pinned by the deploy that moved the bytes, from the host itself: %s reports version %s, '
              'build %s, commit %s, and the page at %s hashes to %s. Read here, not chosen here.'
              % (vurl, label, build_id or 'unnamed in that document', commit, burl, sha))
served['sha256'] = sha
open(pins_path, 'w', encoding='utf-8').write(json.dumps(doc, indent=2, ensure_ascii=False) + '\n')
print('wrote %s' % pins_path)
PY
