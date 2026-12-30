#!/usr/bin/env bash
# Reads the asset list of the release NUR just published and refuses unless the versioned APK is there, the
# Nour.apk alias is there, and the two names carry the same bytes.
#
# WHY THIS EXISTS SEPARATELY FROM THE NAMING STEP. The naming step proves what the run WROTE. This proves what
# the release CARRIES, which is the thing a phone downloads and the thing a reader of the release page sees.
# The two can disagree - an upload that dropped an asset, a --clobber that replaced one name and not the other -
# and only a read of the release can see it. A fixture that asserts a name which never ships is worse than no
# fixture, because it reads as coverage.
#
# usage: nur-release-assets-check.sh --version X.Y.Z --assets-json FILE [--tag TAG]
#   --assets-json is the output of: gh release view TAG --json assets
#   --tag lets the check download the two APKs and compare them when the API gives no digest for them.
set -uo pipefail
VERSION=""; JSON=""; TAG=""
while [ $# -gt 0 ]; do case "$1" in
  --version) VERSION="${2:-}"; shift 2 ;;
  --assets-json) JSON="${2:-}"; shift 2 ;;
  --tag) TAG="${2:-}"; shift 2 ;;
  *) echo "usage: $0 --version X.Y.Z --assets-json FILE [--tag TAG]"; exit 2 ;;
esac; done
[ -n "$VERSION" ] && [ -n "$JSON" ] || { echo "usage: $0 --version X.Y.Z --assets-json FILE [--tag TAG]"; exit 2; }
[ -s "$JSON" ] || { echo "COULD-NOT-RUN: the asset list $JSON is empty or absent, so what the release carries was not read"; exit 3; }

# THE NAMES ARE READ OUT OF THE LIST, NOT GUESSED. Both the versioned name and the alias are looked up by what
# the release actually holds; a pattern that finds nothing says so instead of concluding the asset is missing.
out=$(python3 - "$JSON" "$VERSION" <<'PY'
import json, sys
path, version = sys.argv[1], sys.argv[2]
try:
    doc = json.load(open(path))
except Exception as e:
    print('COULD-NOT-RUN: %s does not parse as JSON (%s), so the assets were not read' % (path, e)); raise SystemExit(3)
assets = doc.get('assets') if isinstance(doc, dict) else doc
if not isinstance(assets, list):
    print('COULD-NOT-RUN: %s carries no asset list' % path); raise SystemExit(3)
names = [a.get('name') if isinstance(a, dict) else str(a) for a in assets]
want = ['Nour-Android-%s-release.apk' % version, 'Nour-Android-%s-debug.apk' % version]
found = [n for n in names if n in want]
alias = 'Nour.apk' if 'Nour.apk' in names else ''
if len(found) != 1:
    print('FAIL: the release carries %d versioned APKs for %s (%s) and it must carry exactly one' %
          (len(found), version, ', '.join(found) if found else 'none'))
    raise SystemExit(1)
if not alias:
    print('FAIL: the release carries %s but no Nour.apk alias, so a link or updater row that uses the old name finds nothing' % found[0])
    raise SystemExit(1)
print(found[0] + ' ' + alias)
PY
); rc=$?
[ "$rc" = 0 ] || { printf '%s\n' "$out"; exit "$rc"; }
VERSIONED=${out%% *}; ALIAS=${out##* }
[ -n "$VERSIONED" ] && [ -n "$ALIAS" ] || { echo "COULD-NOT-RUN: the asset list named no pair of files, so nothing was compared"; exit 3; }

digest_of() { # $1 = name
  python3 - "$JSON" "$1" <<'PY'
import json, sys
doc = json.load(open(sys.argv[1])); name = sys.argv[2]
assets = doc.get('assets') if isinstance(doc, dict) else doc
for a in assets:
    if isinstance(a, dict) and a.get('name') == name:
        d = a.get('digest') or ''
        print(d[7:] if d.startswith('sha256:') else d); break
PY
}
A=$(digest_of "$VERSIONED"); B=$(digest_of "$ALIAS")
if [ -n "$A" ] && [ -n "$B" ]; then
  [ "$A" = "$B" ] || { echo "FAIL: $VERSIONED is sha256 $A and $ALIAS is sha256 $B, so the alias is not the same build as the asset this release names"; exit 1; }
  echo "PASS: the release carries $VERSIONED and $ALIAS, and both are sha256 $A"
  exit 0
fi
# NO DIGEST IN THE LIST IS NOT A PASS: it is an unmeasured equality, so the bytes are fetched and compared.
[ -n "$TAG" ] || { echo "COULD-NOT-RUN: the asset list carries no digest for $VERSIONED and $ALIAS and no --tag was given, so whether the two names are the same bytes was not measured"; exit 3; }
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
for n in "$VERSIONED" "$ALIAS"; do
  gh release download "$TAG" --pattern "$n" --dir "$work/$n.d" --clobber >/dev/null 2>&1 || {
    echo "COULD-NOT-RUN: $n could not be downloaded from $TAG, so the two names were not compared"; exit 3; }
done
A=$(sha256sum "$work/$VERSIONED.d/$VERSIONED" | cut -d' ' -f1)
B=$(sha256sum "$work/$ALIAS.d/$ALIAS" | cut -d' ' -f1)
[ "$A" = "$B" ] || { echo "FAIL: $VERSIONED is sha256 $A and $ALIAS is sha256 $B, so the alias is not the same build as the asset this release names"; exit 1; }
echo "PASS: the release carries $VERSIONED and $ALIAS, and the bytes downloaded are sha256 $A for both"
