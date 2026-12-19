#!/usr/bin/env bash
# Is the zip on the release the same content as the zip this job built?
#
# Why not a digest: a zip's sha256 carries the archive's own metadata - the mtime of every entry, the
# order the entries were written, the compression stream. Two builds of one tree, hours apart, give two
# digests and identical content. Measured 2026-12-18 on prism-web-vc92c1c2: the published asset and a
# rebuild of the same commit differed in digest and in nothing else but version.json's source_commit.
# A check that refuses on that digest refuses every honest rebuild, and a red that always means "rebuilt"
# is a red nobody reads.
#
# So the comparison is the content: every entry's name and its own sha256, plus the fields of version.json
# that say what this artifact is. A changed entry is a different artifact and refuses. A changed build,
# server or id_def refuses - those are the identity. A differing source_commit alone is accepted
# and printed as a divergence, because "the same build, produced later from a later commit" is a true
# thing to record and not a thing to refuse: the published asset's source line is the commit it was built
# from, and rewriting it to name a commit it was not built from would be the worse record.
#
# Usage: zip-same-content.sh <published-zip> <built-zip>
#   0 same content (a divergence in source_commit is printed), 1 different content (named), 3 could not
#   measure (an archive that cannot be read, or one with no version.json at the root).
set -uo pipefail

same_content() { # <published> <built>
  python3 - "$1" "$2" <<'PY'
import hashlib, json, sys, zipfile

pub, built = sys.argv[1], sys.argv[2]
IDENTITY = ('build', 'server', 'id_def')

def entries(path):
    z = zipfile.ZipFile(path)
    out = {}
    for i in z.infolist():
        if i.is_dir():
            continue
        out[i.filename] = hashlib.sha256(z.read(i.filename)).hexdigest()
    return out, z

try:
    a, za = entries(pub)
    b, zb = entries(built)
except (OSError, zipfile.BadZipFile) as e:
    print('CANNOT MEASURE: one of the two archives could not be read (%s), so nothing about their content was compared' % e)
    sys.exit(3)

only_a = sorted(set(a) - set(b))
only_b = sorted(set(b) - set(a))
if only_a or only_b:
    print('FAIL: the archives do not hold the same entries - only in the published one: %s; only in the built one: %s'
          % (', '.join(only_a[:5]) or 'none', ', '.join(only_b[:5]) or 'none'))
    sys.exit(1)

# version.json is compared by the fields that say what this artifact is, not by its bytes: a differing
# source_commit makes its bytes differ on every rebuild of an unchanged tree, and that is the case this
# file exists to stop refusing.
changed = sorted(k for k in a if k != 'version.json' and a[k] != b[k])
if changed:
    print('FAIL: %d entr%s changed content: %s' % (len(changed), 'y' if len(changed) == 1 else 'ies', ', '.join(changed[:5])))
    sys.exit(1)

if 'version.json' not in a:
    print('CANNOT MEASURE: neither archive carries version.json at its root, so what build this artifact is was not measured')
    sys.exit(3)

va = json.loads(za.read('version.json'))
vb = json.loads(zb.read('version.json'))
bad = [k for k in IDENTITY if va.get(k) != vb.get(k)]
if bad:
    print('FAIL: version.json disagrees on %s - published %s, built %s'
          % (', '.join(bad), {k: va.get(k) for k in bad}, {k: vb.get(k) for k in bad}))
    sys.exit(1)

# The version STAMP is a note, not a verdict. The build id is a hash of the web tree and version.json is
# excluded from it on purpose, so a label bump moves the version without moving the build: measured
# 2026-12-19, prism-web-va660efe was published with version 1.0.143 and the site advertised 1.0.144 on the
# same build. Refusing that compares the name we hang on the bytes with the bytes themselves, and fails the
# thing it was meant to protect. The id is what identifies the artifact; the stamp is printed so a reader can
# see the difference.
if va.get('version') != vb.get('version'):
    print('NOTE: the version stamp differs and that is not a failure - published %s, this build %s, on the same '
          'build %s. A published asset is never replaced, so the zip keeps the document it was published with; '
          'the next real change to the page is what makes the two agree.'
          % (va.get('version'), vb.get('version'), vb.get('build')))

if va.get('source_commit') != vb.get('source_commit'):
    print('DIVERGENCE: same content, same %s; source_commit differs - published %s, this build %s. '
          'The published line is the commit it was built from and stays.'
          % (', '.join(IDENTITY), va.get('source_commit'), vb.get('source_commit')))
print('PASS: %d entries, every name and every entry sha256 identical, and %s agree'
      % (len(a), ', '.join(IDENTITY)))
PY
}

if [ "${1:-}" = "--self-test" ]; then
  T=$(mktemp -d); F=0
  ok()  { echo "PASS self-test: $*"; }
  bad() { echo "SELF-TEST FAIL: $*"; F=$((F+1)); }
  mk() { # <dir> <build> <source> <extra-entry>
    rm -rf "$1"; mkdir -p "$1"; printf 'page\n' > "$1/index.html"
    printf '{"product":"prism","build":"%s","version":"1.0.138","server":"vddca025","id_def":4,"source_commit":"%s"}\n' "$2" "$3" > "$1/version.json"
    [ -n "${4:-}" ] && printf 'extra\n' > "$1/$4"
    ( cd "$1" && zip -qry "$1.zip" . )
  }
  mk "$T/a" vc92c1c2 4cf6dd56d0f281e7bfce360b3603b0aa74ffe6c9
  mk "$T/b" vc92c1c2 4cf6dd56d0f281e7bfce360b3603b0aa74ffe6c9
  out=$(same_content "$T/a.zip" "$T/b.zip"); rc=$?
  [ "$rc" = 0 ] && ok "the same content twice is accepted" || bad "identical archives wanted 0, got $rc: $out"

  # A label bump moves the version without moving the build. That must pass, and it must say so.
  mk "$T/c" vc92c1c2 4cf6dd56d0f281e7bfce360b3603b0aa74ffe6c9
  sed -i 's/1\.0\.138/1.0.144/' "$T/c/version.json"
  ( cd "$T/c" && zip -qry "$T/c.zip" . )
  out=$(same_content "$T/a.zip" "$T/c.zip"); rc=$?
  [ "$rc" = 0 ] && printf '%s' "$out" | grep -q 'NOTE: the version stamp differs' \
    && ok "a version-only difference passes and names itself" \
    || bad "version-only difference wanted 0 with a NOTE, got $rc: $out"

  # A different build is a different artifact and must still fail.
  mk "$T/d" vdeadbeef 4cf6dd56d0f281e7bfce360b3603b0aa74ffe6c9
  out=$(same_content "$T/a.zip" "$T/d.zip"); rc=$?
  [ "$rc" = 1 ] && printf '%s' "$out" | grep -q 'disagrees on build' \
    && ok "a different build still fails, naming the field" \
    || bad "different build wanted 1 naming build, got $rc: $out"
  mk "$T/c" vc92c1c2 a9907481e3380f0f72648ca87c7cf0317f0a18b1
  out=$(same_content "$T/a.zip" "$T/c.zip"); rc=$?
  if [ "$rc" = 0 ] && printf '%s' "$out" | grep -q '^DIVERGENCE: same content'; then
    ok "the same tree rebuilt later from a different commit is accepted, and the divergence is printed"
  else bad "a differing source_commit wanted 0 and a DIVERGENCE line, got $rc: $out"; fi
  mk "$T/d" vc92c1c2 4cf6dd56d0f281e7bfce360b3603b0aa74ffe6c9 extra.txt
  out=$(same_content "$T/a.zip" "$T/d.zip"); rc=$?
  if [ "$rc" = 1 ] && printf '%s' "$out" | grep -q 'extra.txt'; then ok "an entry only one archive holds refuses and names it"
  else bad "a missing entry wanted 1 naming it, got $rc: $out"; fi
  mk "$T/e" vc92c1c2 4cf6dd56d0f281e7bfce360b3603b0aa74ffe6c9
  printf 'different page\n' > "$T/e/index.html"; ( cd "$T/e" && rm -f "$T/e.zip" && zip -qry "$T/e.zip" . )
  out=$(same_content "$T/a.zip" "$T/e.zip"); rc=$?
  if [ "$rc" = 1 ] && printf '%s' "$out" | grep -q 'index.html'; then ok "a changed entry refuses and names it"
  else bad "a changed entry wanted 1 naming it, got $rc: $out"; fi
  mk "$T/f" vc92c1c3 4cf6dd56d0f281e7bfce360b3603b0aa74ffe6c9
  out=$(same_content "$T/a.zip" "$T/f.zip"); rc=$?
  if [ "$rc" = 1 ] && printf '%s' "$out" | grep -q 'build'; then ok "a different build id refuses - identity, not provenance"
  else bad "a changed build wanted 1 naming it, got $rc: $out"; fi
  printf 'not a zip\n' > "$T/g.zip"
  out=$(same_content "$T/a.zip" "$T/g.zip"); rc=$?
  if [ "$rc" = 3 ] && printf '%s' "$out" | grep -q 'CANNOT MEASURE'; then ok "an archive that cannot be read answers 3, not a verdict"
  else bad "an unreadable archive wanted 3, got $rc: $out"; fi
  rm -rf "$T"
  if [ "$F" = 0 ]; then echo "selftest passed: 6 cases"; exit 0; fi
  echo "SELF-TEST FAIL: $F case(s)"; exit 1
fi

[ $# -eq 2 ] || { echo "usage: zip-same-content.sh <published-zip> <built-zip> | --self-test"; exit 3; }
same_content "$1" "$2"
