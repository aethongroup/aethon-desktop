#!/bin/sh
# The script-mismatch gate on fixtures. The planted case is the real one: a Kazakh pack answering
# "Subtitle" with "QShortcut", a Qt class name, which no other gate can see.
#   sh tools/release/i18n-script-mismatch_fixtures.sh
set -u
GATE=i18n-script-mismatch.mjs
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
fail=0
printf '{"cells":{}}' > "$tmp/none.json"
printf '{"cells":{"kk::Subtitle":{"reason":"no reader for Kazakh yet; English source-language fallback","marked":"2026-12-21"}}}' > "$tmp/decl.json"
mkdir -p "$tmp/leak" "$tmp/clean" "$tmp/brand" "$tmp/same" "$tmp/declared"
printf '{"Subtitle":"QShortcut","Settings":"Баптаулар"}' > "$tmp/leak/kk.json"
printf '{"Subtitle":"Субтитр","Settings":"Баптаулар"}' > "$tmp/clean/kk.json"
printf '{"Subtitle":"PRISM","Settings":"Баптаулар"}' > "$tmp/brand/kk.json"
printf '{"Subtitle":"Subtitle"}' > "$tmp/same/kk.json"
printf '{"Subtitle":"Subtitle"}' > "$tmp/declared/kk.json"
printf '{"Subtitle":"Subtitle"}' > "$tmp/en.json"
run() { # run <name> <wanted> <packs> <declared> [extra]
  extra=${5:-}
  out=$( node tools/release/$GATE --packs "$3" --declared "$4" $extra 2>&1 ); code=$?
  if [ "$code" = "$2" ]; then printf 'ok   %-46s exit %s\n' "$1" "$code"
  else printf 'FAIL %-46s exit %s, wanted %s\n' "$1" "$code" "$2"; printf '%s\n' "$out" | tail -2; fail=1; fi
}
run "no pack directory" 3 "$tmp/nope" "$tmp/none.json"
run "no declaration file" 3 "$tmp/leak" "$tmp/nope.json"
run "planted leak: Subtitle -> QShortcut" 1 "$tmp/leak" "$tmp/none.json"
run "same cell declared as English" 0 "$tmp/declared" "$tmp/decl.json"
run "native script" 0 "$tmp/clean" "$tmp/none.json"
run "brand name" 0 "$tmp/brand" "$tmp/none.json"
run "identical to the key, with --en" 0 "$tmp/same" "$tmp/none.json" "--en $tmp/en.json"
run "leak under --report" 0 "$tmp/leak" "$tmp/none.json" "--report"
out=$( node tools/release/$GATE --packs "$tmp/same" --declared "$tmp/none.json" --en "$tmp/en.json" 2>&1 )
if printf '%s' "$out" | grep -q 'identical to the English key'; then printf 'ok   %-46s\n' "identical counted, not failed"; else printf 'FAIL %-46s\n' "identical counted, not failed"; fail=1; fi
exit $fail
