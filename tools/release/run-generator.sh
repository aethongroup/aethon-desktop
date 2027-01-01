#!/usr/bin/env bash
# run-generator.sh - run the generator a product declares, before a check that needs what it writes.
#
# WHY THIS EXISTS. CORTEX's payload could not be cut from a clean checkout: public/version.json is generated and
# untracked, `release-payload.yml` never runs build.mjs, and the version check then found no file to read and
# refused - correctly, for a reason the pack created. products.json already declares the command that writes it
# (`web.build.generator`); nothing ran it.
#
# A PRODUCT WITH NO DECLARED GENERATOR IS NOT A FAILURE: its carriers are committed, and there is nothing to
# write. That is five of the six products with stamped_in_tree true - lucid, forge, eon, ident and datum-tv carry
# their carriers in the repository. Only CORTEX declares a generator, and only CORTEX needed this step.
#
# Usage:  run-generator.sh --product cortex [--root .] [--tree cortex/site-src]
# Exit:   0 ran, or nothing to run; 1 the generator ran and failed (the job must fail loudly); 3 it ran and the
#         carrier is still absent, so the check that follows would refuse for a reason nobody can act on.
set -uo pipefail
PRODUCT=""; ROOT="."; TREE=""
while [ $# -gt 0 ]; do
  case "$1" in
    --product) PRODUCT=${2:-}; shift 2 ;;
    --root) ROOT=${2:-}; shift 2 ;;
    --tree) TREE=${2:-}; shift 2 ;;
    *) echo "usage: run-generator.sh --product NAME [--root .] [--tree DIR]" >&2; exit 2 ;;
  esac
done
[ -n "$PRODUCT" ] || { echo "usage: run-generator.sh --product NAME" >&2; exit 2; }

GEN=$(python3 - "$ROOT" "$PRODUCT" <<'PYGEN'
import json,sys
root, product = sys.argv[1], sys.argv[2]
try:
    d = json.load(open(root + '/tools/release/products.json'))
except Exception:
    print(''); raise SystemExit(0)
prods = d.get('products', d)
p = prods.get(product) or {}
print((p.get('web') or {}).get('build', {}).get('generator') or '')
PYGEN
)
if [ -z "$GEN" ]; then
  echo "generator: $PRODUCT declares none, so its carriers are the repository's and nothing was generated"
  exit 0
fi

echo "generator: $PRODUCT declares '$GEN' - running it before the check that reads what it writes"
if ! ( cd "$ROOT" && bash -c "$GEN" ); then
  echo "FAIL: the generator '$GEN' failed, so the tree this run would pack does not carry what the check needs. That is a real failure, not a missing file."
  exit 1
fi

# THE CARRIER THE GENERATOR EXISTS FOR. A generator that succeeds and writes nothing leaves the next step to
# refuse with "no file to read", which is the sentence this whole change is here to stop.
if [ -n "$TREE" ] && [ ! -f "$ROOT/$TREE/public/version.json" ]; then
  echo "COULD-NOT-RUN: '$GEN' exited 0 and $ROOT/$TREE/public/version.json is still absent, so the check that follows would refuse for a reason the generator created. A generator that writes nothing is a broken generator, not a missing file."
  exit 3
fi
echo "generator: done; $ROOT/${TREE:-.}/public/version.json is present"
exit 0
