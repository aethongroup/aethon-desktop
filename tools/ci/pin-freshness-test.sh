#!/bin/sh
# Does the pin-freshness check fail when a consumer's pin carries a rule main no longer publishes?
#
# Six cases, each one a shape that has happened or must be caught:
#
#   1. the pin's table carries every product and the consumer's own entry -> ok, exit 0
#   2. a product added since the pin (the hub case, eon pinned at aa69a28) -> FAIL naming the product
#   3. no product added, but the consumer's own entry changed since the pin -> FAIL naming the field
#   4. no pin in the consumer's file                       -> COULD-NOT-RUN, exit 3, never a pass
#   5. the pin's table cannot be read                      -> COULD-NOT-RUN, exit 3
#   6. a record with no consumers                          -> COULD-NOT-RUN, exit 3 (a check with
#                                                             nothing to read must not pass by emptiness)
set -u
CHECK=${1:-tools/ci/pin-freshness.py}
T=$(mktemp -d)
FAIL=0
A40=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
B40=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
mkdir -p "$T/repo/tools/release" "$T/local/consumer/.github/workflows" "$T/local/_aethon-desktop-$A40/tools/release"
git -C "$T/repo" init -q
git -C "$T/repo" config user.email ci@aethongroup.local
git -C "$T/repo" config user.name "AETHON CI"

# the table main publishes: eon + hub, and eon's entry carries the current id rule
printf '%s' '{"_why":"x","eon":{"web":{"build":{"id_def":4,"fingerprint":true}}},"hub":{"web":{"build":{"id_def":4,"fingerprint":true}}}}' \
  > "$T/repo/tools/release/products.json"
git -C "$T/repo" add -A
git -C "$T/repo" -c commit.gpgsign=false commit -q -m "the table main publishes"

# a pin that carries the table main publishes, before any case runs
cp "$T/repo/tools/release/products.json" "$T/local/_aethon-desktop-$A40/tools/release/products.json"

cat > "$T/pins.json" <<JSON
{"consumers":[{"consumer":"consumer","repo":"aethongroup/consumer","path":".github/workflows/site-deploy.yml","regex":"^\\\\s+ref: ([0-9a-f]{40})\\\\s*\$","product":"eon"}]}
JSON
printf '%s' '{"consumers":[]}' > "$T/pins-empty.json"

pin() { printf 'jobs:\n  d:\n    steps:\n      - uses: actions/checkout@v4\n        with:\n          ref: %s\n' "$1" \
          > "$T/local/consumer/.github/workflows/site-deploy.yml"; }

run() { # name expect_exit pins must_say
  name=$1; wexit=$2; pins=$3; say=$4
  out=$(python3 "$CHECK" --root "$T/repo" --table "$T/repo/tools/release/products.json" \
        --pins "$T/$pins" --local "$T/local" 2>&1)
  code=$?
  ok=1
  [ "$code" = "$wexit" ] || ok=0
  printf '%s' "$out" | grep -q "$say" || ok=0
  if [ "$ok" = "1" ]; then echo "ok   $name"; else echo "FAIL $name (exit $code)"; printf '%s\n' "$out" | sed 's/^/       /'; FAIL=1; fi
}

pin $A40
run "a pin carrying the current table passes" 0 pins.json "ok: all 1 consumer pin(s) carry the table"

# the hub case: the pin's table predates a product
printf '%s' '{"_why":"x","eon":{"web":{"build":{"id_def":4,"fingerprint":true}}}}' \
  > "$T/local/_aethon-desktop-$A40/tools/release/products.json"
run "a product added since the pin fails, naming it" 1 pins.json "never heard of: hub"

# the same products, but the consumer's own entry moved
cp "$T/repo/tools/release/products.json" "$T/local/_aethon-desktop-$A40/tools/release/products.json"
python3 - "$T/local/_aethon-desktop-$A40/tools/release/products.json" <<'PY'
import json,sys
p=sys.argv[1]; d=json.load(open(p))
d["eon"]["web"]["build"]["id_def"]=2
json.dump(d,open(p,"w"))
PY
run "a rule that fell behind fails, naming the product and both numbers" 1 pins.json "eon id_def 2 at the pin, 4 on main"

# no pin at all
printf 'jobs:\n  d:\n    steps:\n      - uses: actions/checkout@v4\n        with:\n          ref: main\n' \
  > "$T/local/consumer/.github/workflows/site-deploy.yml"
run "a missing pin is could-not-run, never a pass" 3 pins.json "no pin matching"

# the pin's table cannot be read
pin $B40
run "an unreadable pinned table is could-not-run" 3 pins.json "no pinned table at"

# a record with no consumers
run "an empty record is could-not-run" 3 pins-empty.json "names no consumers"

rm -rf "$T"
if [ "$FAIL" = "1" ]; then echo "PIN FRESHNESS TEST FAILED"; exit 1; fi
echo "PIN FRESHNESS OK: all 6 cases passed"
