#!/bin/sh
# The source-language fallback rule on fixtures: English declared passes, English silent fails, and a
# key that the English source does not carry is named rather than quietly counted as translated.
#   sh tools/release/i18n-source-fallback_fixtures.sh
set -u
GATE=i18n-source-fallback.mjs
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
fail=0
run() { # run <name> <wanted> <packs> <en> <declared> [extra]
  extra=${6:-}
  out=$( node tools/release/$GATE --packs "$3" --en "$4" --declared "$5" $extra 2>&1 ); code=$?
  if [ "$code" = "$2" ]; then printf 'ok   %-44s exit %s\n' "$1" "$code"
  else printf 'FAIL %-44s exit %s, wanted %s\n' "$1" "$code" "$2"; printf '%s\n' "$out" | tail -3; fail=1; fi
}
printf '{"qs_batpct":"Battery","qs_game":"Game mode","ab_boot_none":"None"}' > "$tmp/en.json"
mkdir -p "$tmp/p1"; printf '{"qs_batpct":"Battery","qs_game":"Jeu","ab_boot_none":"Aucun"}' > "$tmp/p1/fr.json"
printf '{"cells":{}}' > "$tmp/d-none.json"
printf '{"cells":{"fr::qs_batpct":{"reason":"no reader for this language; English source-language fallback, reviewed when one exists","marked":"2026-12-20","english_lives_in":"inline index.html table"}}}' > "$tmp/d-one.json"
printf '{"cells":{"fr::qs_batpct":{"reason":"","marked":"2026-12-20"}}}' > "$tmp/d-empty.json"

run "no pack directory" 3 "$tmp/nope" "$tmp/en.json" "$tmp/d-one.json"
run "no English source" 3 "$tmp/p1" "$tmp/nope.json" "$tmp/d-one.json"
run "no declaration file" 3 "$tmp/p1" "$tmp/en.json" "$tmp/nope.json"
run "English, undeclared" 1 "$tmp/p1" "$tmp/en.json" "$tmp/d-none.json"
run "English, declared" 0 "$tmp/p1" "$tmp/en.json" "$tmp/d-one.json"
run "declared with an empty reason" 1 "$tmp/p1" "$tmp/en.json" "$tmp/d-empty.json"
printf '{"cells":{"fr::qs_batpct":{"reason":"needed for build","marked":"2026-12-20"}}}' > "$tmp/d-build.json"
run "reason says the build needed it" 1 "$tmp/p1" "$tmp/en.json" "$tmp/d-build.json"
printf '{"cells":{"fr::qs_batpct":{"reason":"temporary","marked":"2026-12-20"}}}' > "$tmp/d-vague.json"
run "reason names no reader" 1 "$tmp/p1" "$tmp/en.json" "$tmp/d-vague.json"
printf '{"cells":{"fr::qs_batpct":{"reason":"Amira is queued for French this week","marked":"2026-12-20"}}}' > "$tmp/d-reader.json"
run "reason names the queued reader" 0 "$tmp/p1" "$tmp/en.json" "$tmp/d-reader.json"
run "undeclared, --report" 0 "$tmp/p1" "$tmp/en.json" "$tmp/d-none.json" "--report"
# a pack key the English source does not carry: named, not counted as translated
mkdir -p "$tmp/p2"; printf '{"qs_batpct":"Battery","qs_game":"Jeu","ab_boot_none":"Aucun","zz_new":"Nouveau"}' > "$tmp/p2/fr.json"
out=$( node tools/release/$GATE --packs "$tmp/p2" --en "$tmp/en.json" --declared "$tmp/d-one.json" 2>&1 ); code=$?
if [ "$code" = 0 ] && printf '%s' "$out" | grep -q 'zz_new'; then printf 'ok   %-44s exit %s\n' "orphan key named" "$code"
else printf 'FAIL %-44s exit %s\n' "orphan key named" "$code"; printf '%s\n' "$out" | tail -2; fail=1; fi
exit $fail
