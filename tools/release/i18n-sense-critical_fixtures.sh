#!/bin/sh
# The sense-critical gate, on fixtures: a plausible-but-wrong word has to go red, a missing pin and a pin
# with no provenance have to refuse to run, and a clean pack has to pass. The wrong word is the real one
# from 2026-12-20 - German "Salz" (salt) where a discount badge belongs - so the fixture fails for the
# reason the gate exists rather than for a string I made up.
#   sh tools/release/i18n-sense-critical_fixtures.sh
set -u
GATE=i18n-sense-critical.mjs
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
fail=0

spec() { # spec <dir> <pinned-json> <verified-json> <carried-json>
  mkdir -p "$1/tools/release"
  cp tools/release/$GATE "$1/tools/release/"
  printf '{"_note":"fixture","enforced":["de"],"keys":{"SALE":{"sense":"a price cut","pinned":%s,"verified":%s,"carried":%s}}}' \
    "$2" "$3" "$4" > "$1/tools/release/i18n-sense-critical.json"
}
pack() { # pack <dir> <sale-value>
  mkdir -p "$1"
  printf '{"SALE":"%s","Settings":"Einstellungen"}' "$2" > "$1/de.json"
}
run() { # run <name> <wanted> <cwd> <packs-dir> [extra]
  extra=${5:-}
  out=$( cd "$3" && node tools/release/$GATE --packs "$4" $extra 2>&1 ); code=$?
  if [ "$code" = "$2" ]; then printf 'ok   %-42s exit %s\n' "$1" "$code"
  else printf 'FAIL %-42s exit %s, wanted %s\n' "$1" "$code" "$2"; printf '%s\n' "$out" | tail -2; fail=1; fi
}

OK='{"de":"ANGEBOT"}'; VER='["de"]'; CAR='[]'

# 1. No pack directory at all.
spec "$tmp/c1" "$OK" "$VER" "$CAR"
run "no pack directory" 3 "$tmp/c1" "$tmp/nothing"

# 2. A pack directory with no pack in it.
spec "$tmp/c2" "$OK" "$VER" "$CAR"; mkdir -p "$tmp/empty"
run "empty pack directory" 3 "$tmp/c2" "$tmp/empty"

# 3. The pack carries the key and nothing is pinned for it.
spec "$tmp/c3" '{}' '[]' '[]'; pack "$tmp/p3" "ANGEBOT"
run "key carried, no pin" 3 "$tmp/c3" "$tmp/p3"

# 4. A pin that does not say where its word came from.
spec "$tmp/c4" "$OK" '[]' '[]'; pack "$tmp/p4" "ANGEBOT"
run "pin with no provenance" 3 "$tmp/c4" "$tmp/p4"

# 5. The real defect: a plausible word that means salt.
spec "$tmp/c5" "$OK" "$VER" "$CAR"; pack "$tmp/p5" "Salz"
run "plausible-but-wrong word" 1 "$tmp/c5" "$tmp/p5"

# 6. The same pack in report mode: it says so and does not block.
run "wrong word, --report" 0 "$tmp/c5" "$tmp/p5" "--report"

# 7. A carried pin is enforced like a verified one.
spec "$tmp/c7" "$OK" '[]' "$VER"; pack "$tmp/p7" "Salz"
run "carried pin still enforced" 1 "$tmp/c7" "$tmp/p7"

# 8. The control.
spec "$tmp/c8" "$OK" "$VER" "$CAR"; pack "$tmp/p8" "ANGEBOT"
run "approved word" 0 "$tmp/c8" "$tmp/p8"

exit $fail
