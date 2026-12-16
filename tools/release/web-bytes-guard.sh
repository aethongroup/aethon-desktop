#!/usr/bin/env bash
# A product's web tree may not serve new bytes under a version that did not move.
#
#   bash tools/release/web-bytes-guard.sh lucid
#   bash tools/release/web-bytes-guard.sh cortex
#   bash tools/release/web-bytes-guard.sh prism --preview
#
# WHY THIS EXISTS. On 2026-12-16 LUCID's deploy refused a push: the tree's bytes derived vdb5bc68, the site
# already served vc3144b7, and both were labelled 1.10.65. An installed app compares versions, so a payload
# cut at 1.10.65 would have been refused by its own guard and reached nobody - the release would have been
# stranded two steps later, at the APK, with nothing pointing at this deploy as the cause. The rule belongs
# at the site's edge because the site is what a payload is packed against.
#
# WHY IT IS ONE SCRIPT AND NOT THREE. CORTEX's and PRISM's deploy paths live in this repository next to
# LUCID's (deploy-cortex.sh, deploy-prism.sh, lucid-web-deploy.yml) and already share tools/release, so this
# is one file with three callers rather than three copies of one comparison. A copy is how one of them keeps
# a rule the other two lost.
#
# WHAT IT COMPARES, AND WHY THOSE TWO THINGS. The served build is read from THE HOST, not from a record:
# a record is exactly what goes stale, and LUCID's collision was two records agreeing with each other and
# both wrong. The tree's build is derived from the tree's own bytes by build-id.py, the one derivation.
#   same build            -> nothing moves, pass.
#   different build, same version -> the bytes moved under a label that did not: FAIL.
#   different build, different version -> a release being named: pass. That is the normal path.
#   anything unreadable   -> COULD-NOT-RUN (3). A guard that could not look has not answered.
#
# THE LABEL IS SHARED. One version number belongs to the whole product family - the web label must equal
# the desk package, and the deploy refuses if they disagree - so a collision here burns that number for the
# desktop payload and the APK too. The refusal says so, because that is what makes it expensive.
set -uo pipefail

PRODUCT="${1:-}"
if [ "$PRODUCT" = "--self-test" ]; then SELFTEST=1; else SELFTEST=0; fi
case "$PRODUCT" in -*|"") [ "$SELFTEST" = "1" ] || { echo "usage: web-bytes-guard.sh <product in tools/release/products.json> [--site URL] [--tree DIR] [--preview]" >&2; exit 3; } ;; esac
shift
SITE=""; TREE=""; PREVIEW=0; VERSION_DOC=""; TREE_VERSION_DOC=""
while [ $# -gt 0 ]; do
  case "$1" in
    --site) SITE="${2:-}"; shift 2 ;;
    --tree) TREE="${2:-}"; shift 2 ;;
    --preview) PREVIEW=1; shift ;;
    --version-doc) VERSION_DOC="${2:?--version-doc needs a path}"; shift 2 ;;
    --tree-version) TREE_VERSION_DOC="${2:?--tree-version needs a path}"; shift 2 ;;
    *) echo "unknown argument: $1" >&2; exit 3 ;;
  esac
done

# The verdict as a function, so --self-test drives the code the real path runs rather than a copy of it.
decide() { # <served_version> <served_build> <tree_version> <tree_build>
  local sv="$1" sb="$2" tv="$3" tb="$4"
  if [ -z "$sv" ] || [ -z "$sb" ] || [ -z "$tv" ] || [ -z "$tb" ]; then printf 'couldnotrun\n'; return; fi
  if [ "$tb" = "$sb" ]; then printf 'same\n'; return; fi
  if [ "$tv" != "$sv" ]; then printf 'moved\n'; return; fi
  printf 'collision\n'
}

decide_commit() { # <served_version> <served_commit> <tree_version> <tree_commit>
  local sv="$1" sc="$2" tv="$3" tc="$4"
  if [ -z "$sv" ] || [ -z "$sc" ] || [ -z "$tv" ] || [ -z "$tc" ]; then printf 'couldnotrun\n'; return; fi
  if [ "$tv" != "$sv" ]; then printf 'moved\n'; return; fi
  if [ "$sc" = "$tc" ]; then printf 'same\n'; return; fi
  printf 'collision\n'
}

if [ "$SELFTEST" = "1" ]; then
  F=0
  want() { # <wanted> <sv> <sb> <tv> <tb>
    got=$(decide "$2" "$3" "$4" "$5")
    if [ "$got" = "$1" ]; then echo "PASS self-test: served $2/$3 vs tree $4/$5 -> $got"
    else echo "SELF-TEST FAIL: served $2/$3 vs tree $4/$5 wanted $1, got $got"; F=$((F+1)); fi
  }
  want same       1.10.65 vc3144b7 1.10.65 vc3144b7   # nothing moved
  want collision  1.10.65 vc3144b7 1.10.65 vdb5bc68   # the LUCID case this was written for
  want moved      1.10.65 vc3144b7 1.10.66 va20d303   # a release being named
  want couldnotrun ''      ''       1.10.66 va20d303   # the host said nothing
  want couldnotrun 1.10.65 vc3144b7 ''      ''         # the tree could not be derived
  want couldnotrun 1.10.65 ''       1.10.65 vc3144b7   # a build id nobody could read
  # The interim comparison, driven the same way: the verdict is a function, and these are the four states
  # it can be in. The collision case is the shape of 1.5.19 and of 1.10.66 - one version, two commits.
  wantc() { # <wanted> <sv> <sc> <tv> <tc>
    got=$(decide_commit "$2" "$3" "$4" "$5")
    if [ "$got" = "$1" ]; then echo "PASS self-test: served $2@$3 vs tree $4@$5 -> $got"
    else echo "SELF-TEST FAIL: served $2@$3 vs tree $4@$5 wanted $1, got $got"; F=$((F+1)); fi
  }
  wantc collision   1.5.19 3911b7dd 1.5.19 4e12a64d   # same label, different commit: refuse
  wantc same        1.5.19 3911b7dd 1.5.19 3911b7dd   # the commit being shipped is the one served
  wantc moved       1.5.19 3911b7dd 1.5.20 4e12a64d   # a release being named
  wantc couldnotrun 1.5.19 ''       1.5.19 4e12a64d   # the document names no commit
  [ "$F" = 0 ] && { echo "self-test: 10 of 10 outcomes correct, and a collision is one of them in both comparisons"; exit 0; }
  echo "self-test: $F outcome(s) wrong"; exit 1
fi

if [ "$PREVIEW" = "1" ]; then
  echo "NOT CHECKED (preview): a preview deploys beside production under its own alias, so it is not held to the production version"
  exit 0
fi

spec=$(python3 - "$PRODUCT" <<'PY' 2>/dev/null
import json,sys
p=sys.argv[1]
d=json.load(open('tools/release/products.json',encoding='utf-8'))
s=d.get(p)
if not isinstance(s,dict): sys.exit(1)
web=s.get('web') or {}
print(web.get('dir') or '')
print(s.get('site') or '')
print((s.get('desktop') or {}).get('dir') or '')
print(web.get('build_kind') or 'derived')
print(web.get('version_doc') or 'version.json')
print(web.get('tree_version_doc') or '')
PY
)
TREE_FROM_SPEC=$(printf '%s' "$spec" | sed -n 1p)
SITE_FROM_SPEC=$(printf '%s' "$spec" | sed -n 2p)
DESK_FROM_SPEC=$(printf '%s' "$spec" | sed -n 3p)
BUILD_KIND=$(printf '%s' "$spec" | sed -n 4p)
VERSION_DOC_FROM_SPEC=$(printf '%s' "$spec" | sed -n 5p)
TREE_VERSION_DOC_FROM_SPEC=$(printf '%s' "$spec" | sed -n 6p)
[ -n "$BUILD_KIND" ] || BUILD_KIND=derived
[ -n "$VERSION_DOC_FROM_SPEC" ] || VERSION_DOC_FROM_SPEC=version.json
[ -n "$VERSION_DOC" ] || VERSION_DOC="$VERSION_DOC_FROM_SPEC"
[ -n "$TREE_VERSION_DOC" ] || TREE_VERSION_DOC="$TREE_VERSION_DOC_FROM_SPEC"
[ -n "$TREE" ] || TREE="$TREE_FROM_SPEC"
[ -n "$SITE" ] || SITE="$SITE_FROM_SPEC"

if [ -z "$TREE" ] || [ -z "$SITE" ]; then
  echo "COULD-NOT-RUN: $PRODUCT has no web tree or no site in tools/release/products.json (tree '${TREE:-<none>}', site '${SITE:-<none>}'), so there was nothing to compare."
  exit 3
fi

served_json=$(curl -sS --max-time 20 "$SITE/$VERSION_DOC" 2>/dev/null || true)
SERVED_VERSION=$(printf '%s' "$served_json" | python3 -c "import json,sys
try: print(json.load(sys.stdin).get('version') or '')
except Exception: print('')" 2>/dev/null)
SERVED_BUILD=$(printf '%s' "$served_json" | python3 -c "import json,sys
try: print(json.load(sys.stdin).get('build') or '')
except Exception: print('')" 2>/dev/null)
# A version.json from before the build field existed still names its build in the service worker, which is
# the carrier the id is read out of. Read it there rather than calling the site unreadable.
if [ -z "$SERVED_BUILD" ]; then
  SERVED_BUILD=$(python3 tools/release/build-id.py "$PRODUCT" "$SITE/sw.js" 2>/dev/null | tail -1)
fi

# The served side has to agree with itself before it can be held against the tree.
#
# Measured live on 2026-12-16: aethonforge.pages.dev served a page stamped vc331498 while its version.json
# and /api/health both said forge-v13bb264. One host, two ids, and the version document was the stale one -
# so a guard that treats version.json as the truth about what is served would refuse a CORRECT deploy, and
# would do it for a reason that has nothing to do with the tree. That is not a deploy to refuse: the site is
# already lying about itself, and the only useful thing to do is name both ids and stop.
SERVED_BUILD_JSON=""
served_build_json=$(curl -sS --max-time 20 "$SITE/build.json" 2>/dev/null || true)
if [ -n "$served_build_json" ]; then
  SERVED_BUILD_JSON=$(printf '%s' "$served_build_json" | python3 -c "import json,sys
try: print(json.load(sys.stdin).get('build') or '')
except Exception: print('')" 2>/dev/null)
fi
if [ -z "$SERVED_BUILD_JSON" ]; then
  SERVED_BUILD_JSON=$(curl -sS --max-time 20 "$SITE/api/health" 2>/dev/null \
    | python3 -c "import json,sys
try: print(json.load(sys.stdin).get('build') or '')
except Exception: print('')" 2>/dev/null)
fi
if [ -n "$SERVED_BUILD" ] && [ -n "$SERVED_BUILD_JSON" ] && [ "$SERVED_BUILD" != "$SERVED_BUILD_JSON" ]; then
  echo "SITE DISAGREES WITH ITSELF: $SITE/$VERSION_DOC says build $SERVED_BUILD and the build document it serves says $SERVED_BUILD_JSON."
  echo "  This is not this tree's fault and nothing here was compared: the host is serving two answers about which"
  echo "  build it is, so any verdict about a new tree would be a verdict about the wrong one. Redeploy the site,"
  echo "  or fix whichever of the two documents is stale, then run this again."
  exit 3
fi

# The label a payload would carry: the tree's own version.json when it names one, otherwise the package the
# family is held to. PRISM's tree says "unstamped" and its number lives in the desk package.
TREE_VERSION=$(python3 - "$TREE" "${DESK_FROM_SPEC:-}" <<'PY' 2>/dev/null
import json,sys,os,re
tree,desk=sys.argv[1],sys.argv[2]
def xyz(v): return bool(v) and bool(re.match(r'^\d+\.\d+\.\d+$',str(v)))
v=''
try: v=json.load(open(os.path.join(tree,'version.json'),encoding='utf-8')).get('version') or ''
except Exception: pass
if not xyz(v):
    try: v=json.load(open(os.path.join(tree,'package.json'),encoding='utf-8')).get('version') or ''
    except Exception: pass
# CORTEX's web tree is public/ inside site-src/, and the label its deploy publishes is the package one level
# up: the tree itself carries no version.json and no package.json.
if not xyz(v):
    try: v=json.load(open(os.path.join(tree,'..','package.json'),encoding='utf-8')).get('version') or ''
    except Exception: pass
if not xyz(v) and desk:
    try: v=json.load(open(os.path.join(desk,'package.json'),encoding='utf-8')).get('version') or ''
    except Exception: pass
print(v if xyz(v) else '')
PY
)
# INTERIM, and named so nobody mistakes it for the real thing.
#
# The room's web document names its build from the version ("alhayat-room-web-1.5.19"), not from the bytes,
# so a derived-id comparison against it can never agree - it would refuse every correct deploy - and a
# name-against-name comparison agrees even when the bytes moved, which is the case this guard exists for.
# What the document does carry is the commit it was built from, and two commits under one version is exactly
# the collision: 1.10.66 and 1.5.19 were both that shape. So for a family whose document has no content id,
# the comparison is version-against-version and commit-against-commit, and it is replaced the day build.sh
# derives an id (products.json's web.build_kind goes back to derived and this branch goes away).
if [ "$BUILD_KIND" = "commit" ]; then
  SERVED_COMMIT=$(printf '%s' "$served_json" | python3 -c "import json,sys
try: print(json.load(sys.stdin).get('commit') or '')
except Exception: print('')" 2>/dev/null)
  if [ -n "$TREE_VERSION_DOC" ]; then
    TREE_VERSION=$(python3 -c "import json,sys
try: print(json.load(open(sys.argv[1],encoding='utf-8')).get('version') or '')
except Exception: print('')" "$TREE_VERSION_DOC" 2>/dev/null)
  fi
  TREE_COMMIT=$(git rev-parse HEAD 2>/dev/null || true)
  case "$(decide_commit "$SERVED_VERSION" "$SERVED_COMMIT" "$TREE_VERSION" "$TREE_COMMIT")" in
    same)
      echo "$PRODUCT: the site already serves $SERVED_VERSION from commit ${SERVED_COMMIT:0:8} and this tree is that commit; nothing moves"
      exit 0 ;;
    moved)
      echo "$PRODUCT: the version moves with the bytes: $SERVED_VERSION (${SERVED_COMMIT:0:8}) -> $TREE_VERSION (${TREE_COMMIT:0:8})"
      exit 0 ;;
    collision)
      echo "FAIL: $PRODUCT's site serves $SERVED_VERSION from commit ${SERVED_COMMIT:0:8} and this tree would ship $TREE_VERSION from ${TREE_COMMIT:0:8}."
      echo "      The label does not move and the tree does, which is the one state an installed app cannot recover from:"
      echo "      it compares versions, so it would be handed new bytes under a number it already has. Bump the version."
      exit 1 ;;
    *)
      echo "COULD-NOT-RUN: $PRODUCT compares by commit and one side is unreadable (served version '$SERVED_VERSION', served commit '${SERVED_COMMIT:-}', tree version '$TREE_VERSION', tree commit '${TREE_COMMIT:-}'), so nothing was compared."
      exit 3 ;;
  esac
fi

TREE_BUILD=$(python3 tools/release/build-id.py "$PRODUCT" --from-tree "$TREE" 2>/dev/null | tail -1)

case "$(decide "$SERVED_VERSION" "$SERVED_BUILD" "$TREE_VERSION" "$TREE_BUILD")" in
  same)
    echo "$PRODUCT: this tree is the bytes the site already serves ($TREE_BUILD, $TREE_VERSION); nothing moves"
    exit 0 ;;
  moved)
    echo "$PRODUCT: the bytes move and the version moves with them: $SERVED_BUILD/$SERVED_VERSION -> $TREE_BUILD/$TREE_VERSION"
    exit 0 ;;
  collision)
    echo "FAIL: $PRODUCT's web tree derives $TREE_BUILD and $SITE already serves $SERVED_BUILD, and both are labelled $TREE_VERSION."
    echo "      An installed app compares versions, so a payload cut at $TREE_VERSION would be refused by its own guard and this"
    echo "      release would reach nobody - and $TREE_VERSION is one number for the whole $PRODUCT family, so it is burned for the"
    echo "      desktop payload and the APK too. Bump the web label and the desk package, re-stamp, then deploy."
    exit 1 ;;
  *)
    echo "COULD-NOT-RUN: $SITE said version '${SERVED_VERSION:-<none>}' build '${SERVED_BUILD:-<none>}', this tree says version '${TREE_VERSION:-<none>}' build '${TREE_BUILD:-<none>}'. Not every value was read, so nothing was compared."
    exit 3 ;;
esac
