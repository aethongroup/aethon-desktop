#!/usr/bin/env bash
# The worker that answers at datum-tr is deployed from its owner's repository, and this refuses a pinned
# tree that cannot do what the running one does: write the per-product spend rows, stop at a cap, and
# refuse a caller that carries no credential or names no product.
#
# The last two were added on 2026-12-15, the day the ingest path was closed. Measured then: the pinned
# tree at b55e1286 carries /spend, chargeOrRefuse and DAY_MAX_NEURONS, and carries neither x-spend-token
# nor product_required. So a dispatch of translation-worker-deploy.yml would have passed every rule this
# file held, deployed that tree over the running one, and reopened the hole - and the verification at the
# end of that job would have answered 200 to a request carrying the credential, because the unguarded
# route answers 200 to anything. A rollback wearing a pass is the failure this file exists to refuse. Both were missing from a copy of this worker once, and neither absence failed anything - the
# translations kept working, the spend merged into one unattributable pile, and the shared pool lost its
# only brake. A deploy that cannot be told apart from a good one is what this exists to prevent.
#
# Usage:
#   tools/release/assert-worker-source.sh <dir> [--self-test]
# Exit: 0 the tree can do both, 1 it cannot, 3 the tree is not there to read.
set -uo pipefail

DIR="${1:-}"
if [ -z "$DIR" ] || [ ! -f "$DIR/worker.js" ] || [ ! -f "$DIR/wrangler.toml" ]; then
  echo "COULD-NOT-RUN: $DIR does not hold both worker.js and wrangler.toml, so nothing here read the source that would be deployed."
  exit 3
fi

# check <dir> -> 0 when every rule holds, 1 with a line per rule that does not.
check() {
  local d="$1" bad=0
  grep -q 'url\.pathname === "/spend"' "$d/worker.js" \
    || { echo "FAIL: $d/worker.js carries no /spend route, so a call site outside the worker cannot book its spend"; bad=1; }
  grep -qE '\benv\.SPEND_ANALYTICS\b' "$d/worker.js" \
    || { echo "FAIL: $d/worker.js never names SPEND_ANALYTICS, so a spend row it wrote would have nowhere to go"; bad=1; }
  grep -q 'dataset = "ai_spend"' "$d/wrangler.toml" \
    || { echo "FAIL: $d/wrangler.toml binds no ai_spend dataset, so the binding the rows need is not in the deploy"; bad=1; }
  grep -q 'chargeOrRefuse' "$d/worker.js" \
    || { echo "FAIL: $d/worker.js has no chargeOrRefuse, so the shared allowance has no brake in this deploy"; bad=1; }
  grep -q 'DAY_MAX_NEURONS' "$d/worker.js" \
    || { echo "FAIL: $d/worker.js has no DAY_MAX_NEURONS, so the per-day ceiling is not in this deploy"; bad=1; }
  grep -q 'x-spend-token' "$d/worker.js" \
    || { echo "FAIL: $d/worker.js never reads x-spend-token, so /spend takes a body from any caller and the ingest path is open"; bad=1; }
  grep -q 'product_required' "$d/worker.js" \
    || { echo "FAIL: $d/worker.js has no product_required refusal, so a body that names no product is booked under nothing"; bad=1; }
  return "$bad"
}

if [ "${2:-}" = "--self-test" ]; then
  # A guard nobody has seen refuse is a guard that may not work. Each rule is planted as a tree that
  # breaks it, and this fails unless that tree is refused.
  T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
  fails=0
  if check "$DIR" > /tmp/awsc.out 2>&1; then
    echo "PASS: the real tree passes the guard"
  else
    echo "FAIL: the real tree does not pass its own guard, so nothing below proves anything:"; sed -n '1,6p' /tmp/awsc.out; fails=$((fails+1))
  fi
  plant() { # plant <name> <sed expression> <file>
    local name="$1" expr="$2" file="$3" d="$T/$1"
    mkdir -p "$d"; cp "$DIR/worker.js" "$DIR/wrangler.toml" "$d/"
    sed -i -E "$expr" "$d/$file"
    if cmp -s "$DIR/$file" "$d/$file"; then
      echo "FAIL: $name - the plant changed nothing in $file, so this case proves nothing"; fails=$((fails+1)); return
    fi
    if check "$d" > /tmp/awsc.out 2>&1; then
      echo "FAIL: $name - a tree with that rule broken passed the guard"; fails=$((fails+1))
    else
      echo "PASS: $name - $(grep -m1 '^FAIL: ' /tmp/awsc.out | cut -c1-140)"
    fi
  }
  plant "no-spend-route"      's|url\.pathname === "/spend"|url.pathname === "/spend-removed"|' worker.js
  plant "no-spend-dataset"    's|SPEND_ANALYTICS|SPEND_ANALYTICS_REMOVED|' worker.js
  plant "no-binding"          's|dataset = "ai_spend"|dataset = "ai_spend_removed"|' wrangler.toml
  # The /g matters: without it the plant rewrote only the first occurrence on each line, the rule still
  # found one of the others, and this case reported "a tree with that rule broken passed the guard" - a
  # self-test failing for its own reason rather than the tree's. Measured 2026-12-15.
  plant "no-cap-charge"       's|chargeOrRefuse|chargeNothing|g' worker.js
  plant "no-day-ceiling"      's|DAY_MAX_NEURONS|DAY_CEILING|g' worker.js
  plant "no-spend-credential" 's|x-spend-token|spend-credential-header|' worker.js
  plant "no-product-check"    's|product_required|product_optional|' worker.js
  if [ "$fails" != "0" ]; then echo "worker source guard: FAILED ($fails)"; exit 1; fi
  echo "worker source guard: the real tree passes and seven planted trees are refused"
  exit 0
fi

check "$DIR"
