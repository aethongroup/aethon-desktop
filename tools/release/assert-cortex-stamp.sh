#!/usr/bin/env bash
# CORTEX's deploy gate. The rule and the exit codes live in assert-stamp.sh; this names CORTEX's
# carriers, its placeholder and the command that derives its id.
#
# Usage: tools/release/assert-cortex-stamp.sh [cortex/site-src] [--built]
#   (no flag)  commit mode: derives the id from the committed tree and compares the three carriers the repository
#              holds. Runs in a fresh clone, which is what lets somebody else re-run the claim.
#   --built    the post-build check: reads public/version.json, which a build wrote, and runs the four-carrier guard.
# Exit: 0 the tree can name itself; 1 it must not publish; 3 the check could not measure.
set -uo pipefail
DIR=""; MODE=""
for a in "$@"; do
  case "$a" in
    --built) MODE="--built" ;;
    *) DIR="$a" ;;
  esac
done
DIR=${DIR:-cortex/site-src}
# WHICH SUBTREE IS THE SERVED ONE IS A FACT ABOUT THE PRODUCT, so it lives in products.json next to the generator
# rather than in this file or in a caller's head. Measured 2026-12-31: deriving from the whole tree reds CORTEX,
# because its served subset is public/ and src/ and scripts/ are inputs to it - the right answer and the wrong
# question, and one nobody would remember a month later.
REPO=$(git -C "$DIR" rev-parse --show-toplevel 2>/dev/null || echo ".")
SUBTREE=$(python3 - "$REPO" <<'PYSUB'
import json,sys
root=sys.argv[1]
try:
    d=json.load(open(root+'/tools/release/products.json'))
    p=(d.get('products',d).get('cortex') or {})
    print(((p.get('web') or {}).get('build',{}).get('derive') or {}).get('tree') or 'public')
except Exception:
    print('public')
PYSUB
)
echo "stamp: the served subtree declared for cortex is '$SUBTREE' (products.json web.build.derive.tree)"
exec bash "$(dirname "$0")/assert-stamp.sh" \
  --dir "$DIR" \
  --id-file public/version.json --field build --placeholder vplaceholder \
  --guard 'node tools/guard-build-stamp.mjs' \
  --committed-carrier public/sw.js \
  --committed-carrier public/index.html \
  --committed-carrier public/manifest-files.json \
  $MODE \
  --derive "python3 $REPO/tools/release/build-id.py cortex --from-tree $SUBTREE"
