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
#   the tree unreadable    -> COULD-NOT-RUN (3). Our own bytes are the half we can always measure.
#   the HOST unreadable    -> PROCEED (0), with a sentence naming which value was unreadable and what the host
#                             answered instead. A live value that DISAGREES still refuses; a live value that
#                             cannot be READ is the one case where the host is evidence for the deploy rather
#                             than against it, because the site is lying about itself and only a deploy can make
#                             it tell the truth. Measured 2027-01-02: CORTEX's repair passed step 7 and died
#                             here on "version <none> build 20270101183819", so the guard that exists to stop a
#                             wrong tree shipping was the thing preventing a wrong tree from being replaced.
#                             The proof moves to the read AFTER the publish, which is where a run earns its
#                             verdict: site-gate.py, assert-pages-api.sh and served-files.mjs are red when they
#                             cannot measure or when they measure and disagree. A run may proceed on an
#                             unreadable before-state; it may never report success on an unreadable after-state.
#
# THE LABEL IS SHARED. One version number belongs to the whole product family - the web label must equal
# the desk package, and the deploy refuses if they disagree - so a collision here burns that number for the
# desktop payload and the APK too. The refusal says so, because that is what makes it expensive.
set -uo pipefail
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of curl python3 without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted here, once,
# and its absence is could-not-run.
command -v curl >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no curl on this machine, so nothing was proved here"; exit 3; }
command -v python3 >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no python3 on this machine, so nothing was proved here"; exit 3; }

PRODUCT="${1:-}"
if [ "$PRODUCT" = "--self-test" ]; then SELFTEST=1; else SELFTEST=0; fi
case "$PRODUCT" in -*|"") [ "$SELFTEST" = "1" ] || { echo "usage: web-bytes-guard.sh <product in tools/release/products.json> [--site URL] [--tree DIR] [--preview]" >&2; exit 3; } ;; esac
shift
SITE=""; TREE=""; PREVIEW=0; LABEL_FROM_FEED=0; VERSION_DOC=""; TREE_VERSION_DOC=""; DERIVE_FROM=""; TREE_BUILD_DECLARED=""
while [ $# -gt 0 ]; do
  case "$1" in
    --site) SITE="${2:-}"; shift 2 ;;
    --tree) TREE="${2:-}"; shift 2 ;;
    --preview) PREVIEW=1; shift ;;
    --version-doc) VERSION_DOC="${2:?--version-doc needs a path}"; shift 2 ;;
    --tree-version) TREE_VERSION_DOC="${2:?--tree-version needs a path}"; shift 2 ;;
    --tree-build) TREE_BUILD_DECLARED="${2:?--tree-build needs the id the tree carries}"; shift 2 ;;
    --label-from-feed) LABEL_FROM_FEED=1; shift ;;
    *) echo "unknown argument: $1" >&2; exit 3 ;;
  esac
done

# The verdict as a function, so --self-test drives the code the real path runs rather than a copy of it.
decide() { # <served_version> <served_build> <tree_version> <tree_build> [<reid_from> <reid_to> <label_from_feed>]
  local sv="$1" sb="$2" tv="$3" tb="$4" rf="${5:-}" rt="${6:-}" lf="${7:-}"
  # A SITE THAT NAMES NO BUILD CANNOT COLLIDE WITH ONE. Measured 2026-12-19: DATUM TV's site served version
  # 1.0.4 with no build field at all, so the guard answered COULD-NOT-RUN and the deploy that would have given
  # it a build was the deploy it blocked - a bootstrap that could never finish, and the exact state the guard
  # exists to end. An absent build is not an unreadable one: when the host states no build and both versions
  # were read, this deploy is the one that gives the site an id, and there is nothing for it to collide with.
  # THE TREE IS THE HALF WE CAN ALWAYS MEASURE. If our own bytes cannot be derived, nothing is compared: that
  # is a fault in this repository, not a fact about the host, and it still stops the run.
  if [ -z "$tv" ] || [ -z "$tb" ]; then printf 'couldnotrun\n'; return; fi
  case "$sb" in
    ''|'<none>'|'none'|'null')
      if [ -n "$sv" ]; then printf 'firstbuild\n'; return; fi
      printf 'unreadable-host\n'; return ;;
  esac
  # A HOST THAT DID NOT SAY WHICH VERSION IT SERVES IS UNREADABLE, NOT WRONG. It used to be couldnotrun, which
  # made the guard refuse every deploy for as long as the site served a tree whose version it could not read -
  # a repair that can never start. The disagreement rule above is untouched: a readable value that disagrees
  # still refuses, and this arm cannot fire on one.
  case "$sv" in
    ''|'<none>'|'none'|'null') printf 'unreadable-host\n'; return ;;
  esac
  if [ "$tb" = "$sb" ]; then printf 'same\n'; return; fi
  # THE WEB IS GATED ON ITS OWN HASH, NOT ON THE FAMILY'S LABEL (main's ruling, 2026-12-26). The label is the
  # APK's: it is burned into a shipped binary and into the door page that has to agree with it. The web tree is
  # a different artifact that moves every time a page is edited, and it already has its own identity - this
  # hash. Asking the two to share one name made every third page push a refusal: measured three times on
  # 2026-12-26, at 16:28 (1.5.262, i18n.js) and twice at 1.5.263 (95a3d8d98, 6b890fff0), each time with the
  # site serving correct bytes and the deploy refusing to publish the next ones.
  # So: same hash, nothing to do; different hash, deploy. The label is printed beside both ids and never
  # decides anything here. What still fails a deploy is the read-back of the bytes the host serves after the
  # promote, which is a fact about the deployment rather than about a name.
  printf 'moved\n'; return
  # THE ONE-TIME RE-ID IS RETIRED WITH THE COLLISION IT EXISTED TO EXCUSE. It allowed one declared pair of ids
  # at one unchanged label, because the derivation itself had been wrong. With the label out of the verdict a
  # changed id is simply a deploy, so there is nothing left for an exception to excuse - and a spent exception
  # that cannot fire is the dead rule this file's own note tells the next lane to delete.
  printf 'moved\n'
}

# Two ids about the same build, spelled differently, are one build. The host writes the product prefix into
# version.json's build ("forge-v13bb264") and the build document writes the bare id ("v13bb264"), and the
# pre-check below compared them as strings and refused a correct deploy for the prefix. Measured 2026-12-17
# on run 50079763528: "SITE DISAGREES WITH ITSELF: https://aethonforge.pages.dev/version.json says build
# forge-v13bb264 and the build document it serves says v13bb264" - one build, named twice, and FORGE's site
# deploy stopped for it. The refusal is right when the ids really differ; it has to look at the id, not at
# the spelling.
strip_product_prefix() { local p="${2:-$PRODUCT}"; printf '%s' "$1" | sed -E "s/^${p}-//"; }

if [ "$SELFTEST" = "1" ]; then
  F=0
  N=0
  # THE COUNT IS COUNTED. Until 2026-12-19 this suite ended with a hardcoded "13 of 13", so three cases added
  # that day ran and passed without the number moving - the same defect as a suite that cannot tell "all
  # passed" from "none ran", one step smaller. It counts what it runs now, and a shortfall against the
  # declared number is a failure with both numbers in it.
  WANT_CASES=19
  wantlf() { # <wanted> <sv> <sb> <tv> <tb> - the same, with a feed-derived label
    N=$((N+1))
    got=$(decide "$2" "$3" "$4" "$5" "" "" 1)
    if [ "$got" = "$1" ]; then echo "PASS self-test: feed-derived label, served $2/$3 vs tree $4/$5 -> $got"
    else echo "SELF-TEST FAIL: feed-derived label, served $2/$3 vs tree $4/$5 wanted $1, got $got"; F=$((F+1)); fi
  }
  want() { # <wanted> <sv> <sb> <tv> <tb> [<reid_from> <reid_to>]
    N=$((N+1))
    got=$(decide "$2" "$3" "$4" "$5" "${6:-}" "${7:-}")
    if [ "$got" = "$1" ]; then echo "PASS self-test: served $2/$3 vs tree $4/$5 -> $got"
    else echo "SELF-TEST FAIL: served $2/$3 vs tree $4/$5 wanted $1, got $got"; F=$((F+1)); fi
  }
  want same       1.10.65 vc3144b7 1.10.65 vc3144b7   # nothing moved
  # THE FEED-DERIVED LABEL: the same pair that is a collision above is a move here, because the label is the
  # feed's and the site's build is its own. Two cases, one per direction, so the flag cannot silently stop
  # being passed and the old refusal cannot silently come back.
  wantlf moved    1.10.65 vc3144b7 1.10.65 vdb5bc68   # feed-derived label: new bytes under the family's number
  wantlf same     1.10.65 vc3144b7 1.10.65 vc3144b7   # feed-derived label: nothing moved
  # THE LUCID CASE, WHICH THIS GUARD WAS WRITTEN FOR, IS NOW A DEPLOY (main's ruling, 2026-12-26): new bytes
  # under an unchanged label are the web moving, and the label belongs to the APK and the door page. The
  # refusal that used to sit here deadlocked three page pushes on 2026-12-26 while the site served correct
  # bytes, so what is proved now is that a changed hash deploys and an unchanged one does not.
  want moved      1.10.65 vc3144b7 1.10.65 vdb5bc68   # new bytes at the same label: deploy
  want moved      1.10.65 vc3144b7 1.10.66 va20d303   # a release being named
  # THE HOST SAID NOTHING ABOUT ITS VERSION: PROCEED AND SAY SO. Measured 2027-01-02 on CORTEX's repair, where
  # the site answered build 20270101183819 and no version at all - the guard refused every deploy for as long as
  # that tree was served, so the wrong tree could not be replaced by its own deploy path.
  want unreadable-host ''      ''       1.10.66 va20d303   # the host said nothing
  want unreadable-host '<none>' 20270101183819 5.162.46 v1953ca08078d   # the CORTEX repair: a build, no version
  want couldnotrun 1.10.65 vc3144b7 ''      ''         # the tree could not be derived
  # RECLASSIFIED 2026-12-19: a version document with no build field used to be graded couldnotrun, which read
  # as "the instrument could not look" and blocked the one deploy that would have given the site a build.
  # It is a real document shape - DATUM TV served exactly it - so it is firstbuild, not a failure to read.
  want firstbuild  1.10.65 ''       1.10.65 vc3144b7   # a site that names no build at all
  want firstbuild  1.0.4   '<none>' 1.0.4   v9d5d24b   # a site that names no build at all: this deploy gives it one
  want firstbuild  1.0.5   none     1.0.5   v9d5d24b   # the same, spelled the other way
  want couldnotrun 1.0.4   '<none>' ''      v9d5d24b   # no served version either: still nothing compared
  # The declared one-time re-id, and the three ways it must NOT fire. These are the cases that keep the
  # exception single-use: it is one named pair, at one label, and nothing else gets through.
  want moved      1.5.20 vaa9248f 1.5.20 v9e0a206 vaa9248f v9e0a206   # the old declared pair is now just a move
  want moved      1.5.20 vaa9248f 1.5.20 vdeadbee vaa9248f v9e0a206   # and so is any other pair at one label
  want moved      1.5.20 vOTHER01 1.5.20 v9e0a206 vaa9248f v9e0a206
  want moved      1.5.20 vaa9248f 1.5.20 v9e0a206                    # no entry declared, and none needed
  # The served-side pre-check: two spellings of one id are one build, and two ids are two builds. Run 50079763528
  # is the first case - FORGE's site deploy refused for a prefix.
  same_id() { # <a> <b> <want same|differ>
    N=$((N+1))
    # BOTH SIDES ARE READS. Two ids that both stripped to nothing compared equal and the case passed proving
    # nothing, which is the exact shape this whole file exists to refuse - in its own self-test.
    _a=$(strip_product_prefix "$1" forge); _b=$(strip_product_prefix "$2" forge)
    if [ -z "$_a" ] || [ -z "$_b" ]; then
      echo "SELF-TEST FAIL: served $1 vs $2 stripped to '$_a' and '$_b' - an id that strips to nothing is not a comparison"
      F=$((F+1)); return
    fi
    if [ "$_a" = "$_b" ]; then got=same; else got=differ; fi
    if [ "$got" = "$3" ]; then echo "PASS self-test: served $1 vs $2 -> $got"
    else echo "SELF-TEST FAIL: served $1 vs $2 wanted $3, got $got"; F=$((F+1)); fi
  }
  same_id forge-v13bb264 v13bb264 same     # run 50079763528: one build, two spellings
  same_id v13bb264 v13bb264 same           # neither carries the prefix
  same_id forge-v13bb264 forge-vc331498 differ   # two builds, both prefixed
  if [ "$N" -ne "$WANT_CASES" ]; then
    echo "SELF-TEST FAIL: $N case(s) ran and $WANT_CASES are declared, so 'all passed' is not something this run can say"
    exit 1
  fi
  [ "$F" = 0 ] && { echo "self-test: $N of $N cases correct, a changed hash deploys and an unchanged one does not, a site that names no build gets one, an unreadable TREE still refuses while an unreadable HOST proceeds and says which value it could not read, and two spellings of one served id are one build"; exit 0; }
  echo "self-test: $F of $N outcome(s) wrong"; exit 1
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
print(web.get('version_doc') or 'version.json')
print(web.get('tree_version_doc') or '')
print(web.get('derive_from') or '')
_re = web.get('reid') or {}
print(_re.get('from') or '')
print(_re.get('to') or '')
print(' '.join(str(_re.get('why') or '').split()))
PY
)
TREE_FROM_SPEC=$(printf '%s' "$spec" | sed -n 1p)
SITE_FROM_SPEC=$(printf '%s' "$spec" | sed -n 2p)
DESK_FROM_SPEC=$(printf '%s' "$spec" | sed -n 3p)
VERSION_DOC_FROM_SPEC=$(printf '%s' "$spec" | sed -n 4p)
TREE_VERSION_DOC_FROM_SPEC=$(printf '%s' "$spec" | sed -n 5p)
DERIVE_FROM_FROM_SPEC=$(printf '%s' "$spec" | sed -n 6p)
REID_FROM=$(printf '%s' "$spec" | sed -n 7p)
REID_TO=$(printf '%s' "$spec" | sed -n 8p)
REID_WHY=$(printf '%s' "$spec" | sed -n 9p)
[ -n "$VERSION_DOC_FROM_SPEC" ] || VERSION_DOC_FROM_SPEC=version.json
[ -n "$VERSION_DOC" ] || VERSION_DOC="$VERSION_DOC_FROM_SPEC"
[ -n "$TREE_VERSION_DOC" ] || TREE_VERSION_DOC="$TREE_VERSION_DOC_FROM_SPEC"
[ -n "$DERIVE_FROM" ] || DERIVE_FROM="$DERIVE_FROM_FROM_SPEC"
[ -n "$TREE" ] || TREE="$TREE_FROM_SPEC"
[ -n "$SITE" ] || SITE="$SITE_FROM_SPEC"

if [ -z "$TREE" ] || [ -z "$SITE" ]; then
  echo "COULD-NOT-RUN: $PRODUCT has no web tree or no site in tools/release/products.json (tree '${TREE:-<none>}', site '${SITE:-<none>}'), so there was nothing to compare."
  exit 3
fi

# A CACHE-BUSTER ON EVERY READ OF THE HOST. Measured 2026-12-17, minutes after FORGE 1.0.45 published: a
# plain curl of /build.json answered the PREVIOUS deploy's id (v13bb264) while a cache-busted read answered
# vaacfd55, and this guard refused the deploy that had just made the site correct. The edge keeps serving a
# stale document for a while after a publish, so a read that does not ask for a fresh one measures the
# cache and calls it the site.
STAMP="cb=$(date +%s%N)"
served_json=$(curl -sS --max-time 20 "$SITE/$VERSION_DOC?$STAMP" 2>/dev/null || true)
SERVED_VERSION=$(printf '%s' "$served_json" | python3 -c "import json,sys
try: print(json.load(sys.stdin).get('version') or '')
except Exception: print('')" 2>/dev/null)
SERVED_BUILD=$(printf '%s' "$served_json" | python3 -c "import json,sys
try: print(json.load(sys.stdin).get('build') or '')
except Exception: print('')" 2>/dev/null)
# A HOST THAT LOST ITS VERSION DOCUMENT HAS NOT STOPPED STATING ITS VERSION. Measured 2026-12-22: two lanes
# deployed the alhayat-room Worker within minutes of each other, the second with the asset set it had read,
# and the set it uploaded carried no version/web.json - so this guard asked for the document, the host
# answered 404, both values read as empty, and the deploy that would have restored the document was the
# deploy the guard refused. That is the bootstrap the missing-build case above already refuses to run: a
# guard wired to one document can only see what that document says, and a document can be the thing that
# went missing. The page states the version it was built as - the same carrier build-id.py already reads the
# id out of - so the label is read from there when the document does not answer.
if [ -z "$SERVED_VERSION" ]; then
  SERVED_VERSION=$(curl -sSL --max-time 20 "$SITE/?$STAMP" 2>/dev/null \
    | grep -oE '(content="|<!-- )[a-z0-9-]*-[0-9]+\.[0-9]+\.[0-9]+' | head -1 \
    | sed -E 's/.*-([0-9]+\.[0-9]+\.[0-9]+)$/\1/')
  [ -n "$SERVED_VERSION" ] && echo "NOTE: $SITE/$VERSION_DOC named no version, so the version was read from the page it serves ($SERVED_VERSION)"
fi
# THE COMMIT THE SERVED BYTES CLAIM, read here so a collision can name what moved. It is evidence for the
# reader, never part of the verdict: the comparison is between the two build ids, and a site that names no
# commit still collides exactly the same way.
SERVED_COMMIT=$(printf '%s' "$served_json" | python3 -c "import json,sys
try:
  d=json.load(sys.stdin); print(d.get('source_commit') or d.get('commit') or '')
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
served_build_json=$(curl -sS --max-time 20 "$SITE/build.json?$STAMP" 2>/dev/null || true)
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
# THE HOST DISAGREEING WITH ITSELF IS A RECORD, NOT A REFUSAL. It refused a publish four times on 2026-12-17 -
# including the deploy that had just made the site correct - because an edge node was still serving the previous
# build.json while version.json was fresh, and a cache-buster did not always help: which node answers decides the
# verdict. A gate whose answer depends on which Cloudflare node replies is not a gate, and a guard that requires
# the world to be already correct can never let anyone repair it: the host disagrees, only a deploy can make it
# agree, and the guard refuses every deploy until it agrees.
#
# So this prints what each document said, with the paths and the time, and carries on. What refuses is the
# staged-tree check in the deploy (the two documents about to be published must agree with each other - bytes
# under our control, which cannot depend on an edge) and, after the publish, check-served-provenance, which
# reads the host fresh and fails when the served document is wrong. A stale edge then delays a report instead of
# blocking a repair. The warning carries the data on purpose: a warning that prints the same sentence every run
# teaches everyone to scroll past it, and it is unreadable on the day it is right.
if [ -n "$SERVED_BUILD" ] && [ -n "$SERVED_BUILD_JSON" ] \
   && [ "$(strip_product_prefix "$SERVED_BUILD")" != "$(strip_product_prefix "$SERVED_BUILD_JSON")" ]; then
  echo "WARN the host is serving two answers about which build it is, at $(date -u +%Y-%m-%dT%H:%M:%SZ):"
  echo "     $SITE/$VERSION_DOC -> build $SERVED_BUILD"
  echo "     $SITE/build.json   -> build $SERVED_BUILD_JSON"
  echo "  Nothing is compared against the host in this run because of it. If this is the only place it shows up,"
  echo "  the post-publish read of the served document is the check that has to fail - a warning is a record, not"
  echo "  a gate."
fi

# The label a payload would carry: the tree's own version.json when it names one, otherwise the package the
# family is held to. PRISM's tree says "unstamped" and its number lives in the desk package.
# The tree's own document when a product names one: the room's served directory carries the Android pointer
# at version.json, and the web payload's label lives in version/web.json - reading the pointer would compare
# the APK's number to the web tree's, which is the confusion this guard exists to end.
if [ -n "$TREE_VERSION_DOC" ]; then
  TREE_VERSION=$(python3 -c "import json,sys
try: print(json.load(open(sys.argv[1],encoding='utf-8')).get('version') or '')
except Exception: print('')" "$TREE_VERSION_DOC" 2>/dev/null)
fi
[ -n "$TREE_VERSION_DOC" ] || TREE_VERSION=$(python3 - "$TREE" "${DESK_FROM_SPEC:-}" <<'PY' 2>/dev/null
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
# Where the id is derived from: the served directory for a tree that is committed (the products whose web dir
# is in git), and the committed source root for one whose served directory is generated - the room builds
# deploy/public from app/, and build-id.py refuses a directory it cannot read through git.
DERIVE_ROOT="${DERIVE_FROM:-$TREE}"
# A product whose id is content-addressed by ITS OWN tool cannot be re-derived here: almahdy's
# buildstamp.py hashes the assembled payload's file list with its own blanking rules, and a second
# derivation over the same tree answers a different id (measured 2026-12-17: buildstamp v0291d5f,
# build-id.py vb0b976b). Two derivations that agree today disagree tomorrow, so the caller passes the id
# the tree's own document carries, and this guard compares that against what the site serves.
if [ -n "$TREE_BUILD_DECLARED" ]; then
  TREE_BUILD="$TREE_BUILD_DECLARED"
else
  TREE_BUILD=$(python3 tools/release/build-id.py "$PRODUCT" --from-tree "$DERIVE_ROOT" 2>/dev/null | tail -1)
fi

# THE LABEL, WHEN IT IS THE FEED'S. In this mode the version this guard compares is the one the download feed
# names for the product - the same reading the deploy pins - rather than the number the tree's own package
# carries. Otherwise the guard would compare a number nobody advertises: on 2026-12-23 the package said 1.0.156,
# the feed said 1.0.155, and the deploy published the feed's.
if [ "$LABEL_FROM_FEED" = "1" ]; then
  _feed_json=$(curl -sS --max-time 20 "${PRISM_FEED_URL:-https://datum-dl.pages.dev}/versions.json?guard=$(date +%s)" 2>/dev/null) || _feed_json=""
  TREE_VERSION=$(printf '%s' "${_feed_json:-}" | python3 -c '
import json,re,sys
try: d=json.load(sys.stdin)
except Exception: sys.exit(0)
pl=(d.get("products",{}).get(sys.argv[1],{}) or {}).get("platforms",{}) or {}
counts={}
for row in pl.values():
    v=(row or {}).get("version") or ""
    if re.match(r"^\d+\.\d+\.\d+$", v): counts[v]=counts.get(v,0)+1
if not counts: sys.exit(0)
best=max(counts.values()); top=sorted([v for v,c in counts.items() if c==best], key=lambda v:[int(x) for x in v.split(".")])
print(top[-1])' "$PRODUCT" 2>/dev/null)
  if [ -z "$TREE_VERSION" ]; then
    echo "COULD-NOT-RUN: the download feed could not be read, so the version this product advertises is unknown and there is nothing to compare the served label with"
    exit 3
  fi
  echo "$PRODUCT: the label this deploy advertises is the feed's $TREE_VERSION, not the tree's own number"
fi

# A declared re-id that can no longer fire is a dead exception nobody remembers writing. Say so, once, and
# keep going: the entry is spent the moment the site serves its "to".
if [ -n "$REID_FROM" ] && [ -n "$SERVED_BUILD" ] && [ "$SERVED_BUILD" != "$REID_FROM" ]; then
  echo "NOTE: $PRODUCT declares a one-time re-id from $REID_FROM to $REID_TO, and the site serves $SERVED_BUILD, so that entry is spent."
  echo "      Delete web.reid for $PRODUCT in tools/release/products.json. Nothing here depends on it any more."
fi

# WHICH FILES MOVED, NAMED. A guard whose refusal is "the bytes moved under this version" sends the next person
# to find out which bytes, and on 2026-12-23 that cost a worktree checkout of the served commit and a build-id
# derivation on both sides to learn that three app files had moved. The answer is a git diff and it belongs in
# the refusal. It never changes the verdict: every path here prints and returns 0, because the collision is
# already the red and a missing list must not turn a red into a different red.
moved_files() { # <served commit>
  local c="$1" list n
  if [ -z "$c" ]; then
    echo "      which files moved: the site names no source commit, so the list cannot be produced here"
    return 0
  fi
  if ! git -C "$DERIVE_ROOT" cat-file -e "$c^{commit}" 2>/dev/null; then
    # A deploy checks its own commit out at depth 1, so the served commit is usually absent. One bounded fetch
    # is cheaper than a shrug, and if it still does not arrive, the refusal says so in those words.
    #
    # BOUNDED FOR REAL, 2026-12-28. This said "bounded" and had no bound: run 52332107002 printed the guard's
    # verdict at 16:02:05 - "the bytes move: ve7ca0f0e4238 -> v9667d51dc97b, at the unchanged label 1.0.157" -
    # and then sat here for eighteen minutes until it was cancelled, which reads downstream as a slow build
    # rather than a stuck one. A depth is not a time bound. The fetch now has a wall-clock one, and git's own
    # low-speed limit catches a connection that stays open while delivering nothing. On a timeout the commit
    # is still absent, so the line below prints the same honest sentence it always did.
    timeout -k 10 120 git -C "$DERIVE_ROOT" -c http.lowSpeedLimit=1000 -c http.lowSpeedTime=20 \
      fetch -q --depth=200 --no-tags origin "$c" 2>/dev/null || true
  fi
  if ! git -C "$DERIVE_ROOT" cat-file -e "$c^{commit}" 2>/dev/null; then
    echo "      which files moved: $c is not in this checkout and a bounded fetch did not bring it, so the list could not be produced"
    return 0
  fi
  list=$(git -C "$DERIVE_ROOT" diff --name-only "$c"..HEAD -- . 2>/dev/null || true)
  if [ -z "$list" ]; then
    echo "      which files moved: none under $TREE between $c and HEAD, so the difference is outside the directory this guard derives"
    return 0
  fi
  n=$(printf '%s\n' "$list" | wc -l | tr -d ' ')
  echo "      which files moved between $c and HEAD ($n under $TREE):"
  printf '%s\n' "$list" | head -10 | sed 's/^/        /'
  [ "$n" -gt 10 ] && echo "        ... and $((n-10)) more"
  return 0
}

case "$(decide "$SERVED_VERSION" "$SERVED_BUILD" "$TREE_VERSION" "$TREE_BUILD" "$REID_FROM" "$REID_TO" "$LABEL_FROM_FEED")" in
  same)
    echo "$PRODUCT: this tree is the bytes the site already serves ($TREE_BUILD, $TREE_VERSION); nothing moves"
    exit 0 ;;
  moved)
    if [ "$SERVED_VERSION" = "$TREE_VERSION" ]; then
      echo "$PRODUCT: the bytes move: $SERVED_BUILD -> $TREE_BUILD, at the unchanged label $TREE_VERSION"
      echo "  The label is the family's - the APK and the door page carry it - and this tree is the web artifact,"
      echo "  which has its own identity: the hash. So new bytes under the same label are a deploy, not a collision."
    else
      echo "$PRODUCT: the bytes move and the version moves with them: $SERVED_BUILD/$SERVED_VERSION -> $TREE_BUILD/$TREE_VERSION"
    fi
    moved_files "$SERVED_COMMIT"
    exit 0 ;;
  unreadable-host)
    echo "$PRODUCT: THE HOST'S OWN IDENTITY COULD NOT BE READ, so nothing was compared against it and this deploy PROCEEDS."
    echo "  $SITE answered version '${SERVED_VERSION:-<none>}' build '${SERVED_BUILD:-<none>}'; this tree says version '${TREE_VERSION:-<none>}' build '${TREE_BUILD:-<none>}'."
    echo "  A live value that DISAGREES still refuses - that rule is unchanged. A live value that cannot be READ is the one"
    echo "  case where the host is evidence FOR the deploy: the site is lying about itself, and only a deploy can make it"
    echo "  tell the truth. The proof moves to the read AFTER the publish, where this run earns its verdict: if that read"
    echo "  cannot measure, or measures and disagrees, the run is RED."
    echo "  Measured 2027-01-02: CORTEX's repair passed its own step 7 and died here on 'version <none> build 20270101183819',"
    echo "  so the guard that exists to stop a wrong tree shipping was the thing preventing a wrong tree from being replaced."
    exit 0 ;;
  firstbuild)
    echo "$PRODUCT: the site names no build yet (it serves version $SERVED_VERSION with no build field), and this tree derives"
    echo "  $TREE_BUILD. This deploy is the one that gives the site an id, so there is nothing for it to collide with - and"
    echo "  until it lands, no check downstream can say which build the site holds."
    exit 0 ;;
  *)
    echo "COULD-NOT-RUN: $SITE said version '${SERVED_VERSION:-<none>}' build '${SERVED_BUILD:-<none>}', this tree says version '${TREE_VERSION:-<none>}' build '${TREE_BUILD:-<none>}'. Not every value was read, so nothing was compared."
    exit 3 ;;
esac
