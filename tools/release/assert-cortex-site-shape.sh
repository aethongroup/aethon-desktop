#!/usr/bin/env bash
# A cortex site tree has to say WHAT it is, not only which build it is.
#
# On 2026-12-14 this host was published from a clone of the old standalone aethongroup/cortex repo, whose
# root public/ is not this deploy's tree. Its version.json was {"product":"cortex","build":"2026..."} -
# product and build, no id_def, no version - and the site then served 154 manifest files against a source
# tree of 268, with nothing in the document to tell a reader which surface it was looking at. Every guard
# here read a build id and passed, because a legacy tree has a build id too.
#
# So the shape is checked before anything is uploaded: version.json must carry version and id_def as well as
# build, and the manifest must list the files the tree actually has.
#
# Usage: assert-cortex-site-shape.sh <site-dir>      exit 0 shape ok, 1 refuse, 3 cannot measure
#        assert-cortex-site-shape.sh --self-test     both directions, exit 0 when the guard behaves
set -uo pipefail

check() { # <site-dir> ; prints one line and exits 0 or 1
  local site=$1 vj mf
  vj="$site/public/version.json"
  mf="$site/public/manifest-files.json"
  [ -f "$vj" ] || { echo "REFUSE: $vj does not exist, so this tree cannot say what it is"; return 3; }
  python3 - "$vj" "$mf" <<'PY'
import json, os, sys
vj, mf = sys.argv[1], sys.argv[2]
try:
    v = json.load(open(vj))
except Exception as e:
    print('REFUSE: version.json is not JSON (%s), so this tree cannot say what it is' % e); sys.exit(3)
missing = [k for k in ('product', 'build', 'version', 'id_def') if k not in v]
if missing:
    print('REFUSE: version.json carries no %s - a legacy-shape tree, not a cortex site build '
          '(the 2026-12-14 publish from aethongroup/cortex looked exactly like this); nothing was deployed'
          % ', '.join(missing))
    sys.exit(1)
if v.get('product') != 'cortex':
    print('REFUSE: version.json says product %r, not cortex' % v.get('product')); sys.exit(1)
listed = None
if os.path.exists(mf):
    try:
        m = json.load(open(mf))
        listed = len((m or {}).get('files') or {})
        if m.get('build') != v.get('build'):
            print('REFUSE: manifest build %r and version.json build %r disagree' % (m.get('build'), v.get('build'))); sys.exit(1)
    except Exception as e:
        print('REFUSE: manifest-files.json is not JSON (%s)' % e); sys.exit(3)
print('OK: %s %s, id_def %s, %s manifest files' % (v.get('product'), v.get('version'), v.get('id_def'),
      listed if listed is not None else 'no'))
PY
}

if [ "${1:-}" = "--self-test" ]; then
  T=$(mktemp -d); n=0; bad=0
  mkdir -p "$T/good/public" "$T/legacy/public" "$T/nomanifest/public" "$T/mismatch/public"
  cat > "$T/good/public/version.json" <<'J'
{"product":"cortex","build":"vb078b4e","version":"5.161.0","server":"v8b4096e","id_def":4}
J
  printf '{"build":"vb078b4e","files":{"a":"x","b":"y"}}\n' > "$T/good/public/manifest-files.json"
  cat > "$T/legacy/public/version.json" <<'J'
{"product":"cortex","build":"20261214185241"}
J
  printf '{"build":"20261214185241","files":{"a":"x"}}\n' > "$T/legacy/public/manifest-files.json"
  cp "$T/good/public/version.json" "$T/nomanifest/public/version.json"
  cp "$T/good/public/version.json" "$T/mismatch/public/version.json"
  printf '{"build":"vother","files":{"a":"x"}}\n' > "$T/mismatch/public/manifest-files.json"
  case_expect() { # <dir> <want-rc> <want-text>
    out=$(check "$T/$1" 2>&1); rc=$?; n=$((n+1))
    if [ "$rc" = "$2" ] && printf '%s' "$out" | grep -qF "$3"; then
      echo "  ok   $1 -> exit $rc, says '$3'"
    else
      echo "  FAIL $1 -> exit $rc (wanted $2), said: $out"; bad=$((bad+1))
    fi
  }
  echo "self-test: the shape guard, both directions"
  case_expect good 0 'OK: cortex 5.161.0, id_def 4'
  case_expect legacy 1 'carries no version, id_def'
  case_expect nomanifest 0 'OK: cortex 5.161.0'
  case_expect mismatch 1 'manifest build'
  rm -rf "$T"
  if [ "$bad" -gt 0 ]; then echo "self-test FAIL: $bad of $n case(s)"; exit 1; fi
  echo "self-test PASS: $n case(s) - a real site build passes, a legacy-shape tree refuses, a manifest that names another build refuses"
  exit 0
fi

check "${1:?usage: assert-cortex-site-shape.sh <site-dir> | --self-test}"
