#!/usr/bin/env bash
# Prove apk-vs-site.sh can say IN STEP, BEHIND, AHEAD and COULD-NOT-RUN, and that it says the two ids
# whenever it says anything. A check that has only ever been green is not a check - and this one grades
# artifacts that were written hours ago, so the day it first goes red is the day it matters.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
PASS=0; FAIL=0
ok() { PASS=$((PASS+1)); echo "ok   $1"; }
bad() { FAIL=$((FAIL+1)); echo "FAIL $1"; }

# A fixture APK: a zip carrying assets/version.json, which is what every product's build writes.
mkapk() { # <file> <json>
  mkdir -p "$T/x/assets"; printf '%s' "$2" > "$T/x/assets/version.json"
  ( cd "$T/x" && zip -q -r "$1" assets )
  rm -rf "$T/x"
}
mkapk_stamp() { # <file> <json>  - the shape Nur's package carries, a stamp under assets/www
  mkdir -p "$T/x/assets/www"; printf '%s' "$2" > "$T/x/assets/www/build-stamp.json"
  ( cd "$T/x" && zip -q -r "$1" assets )
  rm -rf "$T/x"
}
mkapk "$T/apk-a.apk" '{"product":"x","build":"vAAAA","version":"1.0.0"}'
mkapk "$T/apk-b.apk" '{"product":"x","build":"vBBBB","version":"1.0.1"}'
printf '%s' '{"product":"x","build":"vAAAA","version":"1.0.0"}' > "$T/site-same.json"
printf '%s' '{"product":"x","build":"vCCCC","version":"1.0.2"}' > "$T/site-newer.json"
printf '%s' '{"product":"x","build":"vDDDD","version":"1.0.0"}' > "$T/site-sameversion.json"
printf '%s' '{"product":"x"}' > "$T/site-nobuild.json"

run() { python3 "$HERE/apk-vs-site.py" --product x "$@" 2>&1; }

out=$(run --apk "$T/apk-a.apk" --site "$T/site-same.json"); rc=$?
if [ "$rc" = 0 ] && printf '%s' "$out" | grep -q 'IN STEP'; then ok "the same build on both sides is IN STEP"; else bad "same build: rc=$rc out=$out"; fi
if printf '%s' "$out" | grep -q 'vAAAA' && printf '%s' "$out" | grep -q 'packaged:'; then ok "it prints the packaged id and the site id"; else bad "the ids are not both printed: $out"; fi

out=$(run --apk "$T/apk-a.apk" --site "$T/site-newer.json"); rc=$?
if [ "$rc" = 1 ] && printf '%s' "$out" | grep -q 'BEHIND'; then ok "an APK whose version is lower than the site is BEHIND and exits 1"; else bad "behind: rc=$rc out=$out"; fi
if printf '%s' "$out" | grep -q 'vAAAA' && printf '%s' "$out" | grep -q 'vCCCC'; then ok "BEHIND names both builds"; else bad "BEHIND did not name both: $out"; fi

out=$(run --apk "$T/apk-b.apk" --site "$T/site-same.json"); rc=$?
if [ "$rc" = 0 ] && printf '%s' "$out" | grep -q 'AHEAD'; then ok "an APK whose version is higher than the site is AHEAD, loud, and passes"; else bad "ahead: rc=$rc out=$out"; fi

out=$(run --apk "$T/apk-a.apk" --site "$T/site-sameversion.json"); rc=$?
if [ "$rc" = 1 ] && printf '%s' "$out" | grep -q 'order unreadable'; then ok "different builds at the same version is BEHIND with the order named as unreadable"; else bad "same version, different build: rc=$rc out=$out"; fi

out=$(run --apk "$T/apk-a.apk" --site "$T/site-nobuild.json"); rc=$?
if [ "$rc" = 3 ] && printf '%s' "$out" | grep -q 'COULD-NOT-RUN'; then ok "a site that names no build is COULD-NOT-RUN, not a pass"; else bad "no build on the site: rc=$rc out=$out"; fi

out=$(run --apk "$T/missing.apk" --site "$T/site-same.json"); rc=$?
if [ "$rc" = 3 ]; then ok "an artifact that is not there is COULD-NOT-RUN"; else bad "missing artifact: rc=$rc out=$out"; fi

mkapk_stamp "$T/apk-stamp.apk" '{"stamp":"nur-web-v239","build":"null"}'
printf '%s' '{"stamp":"nur-web-v239","build":"82ba5229"}' > "$T/site-stamp.json"
out=$(run --apk "$T/apk-stamp.apk" --site "$T/site-stamp.json"); rc=$?
if [ "$rc" = 0 ] && printf '%s' "$out" | grep -q 'comparing stamp'; then ok "a packaged stamp is compared with the site's stamp, and a key that says null is not an id"; else bad "stamp side: rc=$rc out=$out"; fi

mkdir -p "$T/y"; ( cd "$T/y" && zip -q -r "$T/apk-empty.apk" . 2>/dev/null || true )
out=$(run --apk "$T/apk-empty.apk" --site "$T/site-same.json"); rc=$?
if [ "$rc" = 3 ] && printf '%s' "$out" | grep -q 'COULD-NOT-RUN'; then ok "an APK that names no build is COULD-NOT-RUN"; else bad "empty apk: rc=$rc out=$out"; fi

echo
if [ "$FAIL" = 0 ]; then echo "PASS: $PASS cases - IN STEP, BEHIND, AHEAD, unreadable order and COULD-NOT-RUN all say what they are"; exit 0; fi
echo "FAIL: $FAIL case(s) went wrong"; exit 1
