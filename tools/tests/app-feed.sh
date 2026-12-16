#!/usr/bin/env bash
# app-feed.sh - the update feed fails closed, key by key.
#
# The app reads version.json and installs what it names. Every way the feed can be wrong here is silent on
# the phone: no error, no banner, just an app that never updates. So each key gets a case that must fail,
# and the one good feed gets a case that must pass. The URL check runs against a local server, so this
# fixture needs no network and no release.
#
#   sh tools/tests/app-feed.sh      exit 0 = every bad feed was refused and the good one passed
set -u
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
feed="$root/tools/release/app-feed.mjs"
tmp=$(mktemp -d); trap 'kill $srv 2>/dev/null; rm -rf "$tmp"' EXIT
fail=0
say() { echo "FAIL: $*"; fail=1; }
SHA=$(printf 'x' | sha256sum | cut -d' ' -f1)
SIZE=1234

head -c "$SIZE" /dev/zero > "$tmp/app.apk"
( cd "$tmp" && python3 -m http.server 8731 --bind 127.0.0.1 >/dev/null 2>&1 ) & srv=$!
for _ in $(seq 1 40); do curl -sfI "http://127.0.0.1:8731/app.apk" >/dev/null 2>&1 && break; sleep 0.1; done

cat > "$tmp/good.json" <<JSON
{"version":"1.5.16","versionCode":10516,"versionName":"1.5.16","size":$SIZE,"sha256":"$SHA","apk":"http://127.0.0.1:8731/app.apk"}
JSON
sed 's|http://127.0.0.1:8731/app.apk|https://example.invalid/app.apk|' "$tmp/good.json" > "$tmp/good-https.json"

run() { node "$feed" "$@" >/dev/null 2>&1; echo $?; }

[ "$(run --file "$tmp/good-https.json")" = 0 ] || say "a complete feed did not pass"

for key in versionCode versionName size sha256 apk; do
  node -e 'const fs=require("fs");const j=JSON.parse(fs.readFileSync(process.argv[1]));delete j[process.argv[2]];fs.writeFileSync(process.argv[3],JSON.stringify(j))' "$tmp/good-https.json" "$key" "$tmp/miss.json"
  [ "$(run --file "$tmp/miss.json")" = 1 ] || say "a feed with no $key passed"
done

mut() { node -e 'const fs=require("fs");const j=JSON.parse(fs.readFileSync(process.argv[1]));j[process.argv[2]]=JSON.parse(process.argv[3]);fs.writeFileSync(process.argv[4],JSON.stringify(j))' "$tmp/good-https.json" "$1" "$2" "$tmp/mut.json"; [ "$(run --file "$tmp/mut.json")" = 1 ] || say "a feed with $1=$2 passed"; }
mut versionCode '"10516"'
mut versionCode 0
mut versionName '""'
mut size '"1234"'
mut sha256 '"abc"'
mut sha256 "\"$(printf 'A%.0s' $(seq 64))\""
mut apk '"http://example.invalid/app.apk"'
mut apk '"not a url"'

[ "$(run --file "$tmp/good.json" --check-url)" = 0 ] || say "a feed whose apk answers HEAD with the right Content-Length did not pass"
node -e 'const fs=require("fs");const j=JSON.parse(fs.readFileSync(process.argv[1]));j.size=999999;fs.writeFileSync(process.argv[2],JSON.stringify(j))' "$tmp/good.json" "$tmp/size.json"
[ "$(run --file "$tmp/size.json" --check-url)" = 1 ] || say "a feed whose size disagrees with Content-Length passed"
node -e 'const fs=require("fs");const j=JSON.parse(fs.readFileSync(process.argv[1]));j.apk="http://127.0.0.1:8731/nope.apk";fs.writeFileSync(process.argv[2],JSON.stringify(j))' "$tmp/good.json" "$tmp/404.json"
[ "$(run --file "$tmp/404.json" --check-url)" = 1 ] || say "a feed naming an apk that 404s passed"

[ "$(run --file "$tmp/good-https.json" --expect-versioncode 10516 --expect-size $SIZE --expect-sha256 $SHA)" = 0 ] || say "the feed did not match the numbers it was given"
[ "$(run --file "$tmp/good-https.json" --expect-versioncode 10517)" = 1 ] || say "a feed whose versionCode is not the one built passed"

[ "$(run --file "$tmp/absent.json")" = 3 ] || say "an unreadable feed did not report could-not-run"
printf 'not json' > "$tmp/bad.json"
[ "$(run --file "$tmp/bad.json")" = 1 ] || say "a feed that is not JSON did not fail"

[ "$fail" = 0 ] && echo "PASS: every malformed feed was refused, the good one passed, and an unreadable one is could-not-run"
exit "$fail"
