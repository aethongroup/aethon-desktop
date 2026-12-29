#!/usr/bin/env bash
# One case per way "the sheet, the feed and the release name one version" can be answered wrongly.
#
# On 2026-12-21 the feed named mac 1.0.47 and android 1.0.49 while both 1.0.53 releases were published and
# complete, and four lanes waited on it. Each source knew its own answer and nothing compared them. These cases
# plant the states that matter, so the comparison is seen failing on the one that cost the afternoon.
set -uo pipefail
here=$(cd "$(dirname "$0")/.." && pwd)
tool="$here/tools/release/dl-three-ways.mjs"
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
fails=0
check() { if [ "$2" = "$3" ]; then echo "ok    $1"; else echo "FAIL  $1"; echo "        wanted: $2"; echo "        got:    $3"; fails=$((fails+1)); fi; }

ROW='{"state":"build","version":"1.0.53","tag":"forge-android-v1.0.53","file":"FORGE-Android-1.0.53-release.apk","url":"https://github.com/o/r/releases/download/forge-android-v1.0.53/FORGE-Android-1.0.53-release.apk","door":"https://dl.example/gh/o/r/forge-android-v1.0.53/FORGE-Android-1.0.53-release.apk","size":3046171,"sha256":"92a2a6f362c4d346238dccc1a432c9681bb76acfaf3200f4adb23b3f07a35b81"}'
feed() { printf '{"products":{"forge":{"platforms":{"android":%s}}}}' "$1" > "$tmp/feed.json"; }
releases() { printf '%s' "$1" > "$tmp/releases.json"; }
routes() { printf '%s' "$1" > "$tmp/routes.json"; }
page() { printf '%s' "$1" > "$tmp/page.html"; }
run() { node "$tool" --feed-file "$tmp/feed.json" --page-file "$tmp/page.html" --releases-file "$tmp/releases.json" --routes-file "$tmp/routes.json" > "$tmp/out" 2>&1; echo $?; }

REL_OK='{"forge-android-v1.0.53":{"assets":[{"name":"FORGE-Android-1.0.53-release.apk","size":3046171,"digest":"sha256:92a2a6f362c4d346238dccc1a432c9681bb76acfaf3200f4adb23b3f07a35b81"}]}}'
ROUTE_OK="{\"forge/android\":$ROW}"

# 1. All three name the same version and bytes.
feed "$ROW"; page 'https://github.com/o/r/releases/download/forge-android-v1.0.53/FORGE-Android-1.0.53-release.apk'; releases "$REL_OK"; routes "$ROUTE_OK"
check "a row all three sources agree on passes" 0 "$(run)"

# 2. The sheet offers the row by its /dl rule rather than the raw asset URL - the same row, and not a fault.
feed "$ROW"; page '/dl/forge/android'; releases "$REL_OK"; routes "$ROUTE_OK"
check "a row offered by its /dl rule is on the sheet" 0 "$(run)"

# 3. The sheet does not offer the row at all. Not a disagreement: the sheet offers a subset.
feed "$ROW"; page 'nothing here'; releases "$REL_OK"; routes "$ROUTE_OK"
check "a row the sheet does not offer is not a disagreement" 0 "$(run)"
grep -q "not offered on the sheet" "$tmp/out" && echo "ok    and it is counted separately, not silently" || { echo "FAIL  and it is counted separately, not silently"; fails=$((fails+1)); }

# 4. The feed names a version the release does not have - the 2026-12-21 shape, one row behind.
feed "$ROW"; page 'nothing here'; releases '{"forge-android-v1.0.53":{"assets":[]}}'; routes "$ROUTE_OK"
check "a release with no such asset is named" 1 "$(run)"
grep -q "no asset FORGE-Android-1.0.53-release.apk" "$tmp/out" && echo "ok    and the missing asset is named" || { echo "FAIL  and the missing asset is named"; fails=$((fails+1)); }

# 5. Same file name, different bytes.
feed "$ROW"; page 'nothing here'; releases '{"forge-android-v1.0.53":{"assets":[{"name":"FORGE-Android-1.0.53-release.apk","size":3046171,"digest":"sha256:ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff"}]}}'; routes "$ROUTE_OK"
check "the same file name with different bytes is named" 1 "$(run)"
grep -q "sha256" "$tmp/out" && echo "ok    and the hash disagreement is printed with both values" || { echo "FAIL  and the hash disagreement is printed with both values"; fails=$((fails+1)); }

# 6. The route an installed app reads names something else.
feed "$ROW"; page 'nothing here'; releases "$REL_OK"
routes "{\"forge/android\":{\"version\":\"1.0.49\",\"tag\":\"forge-android-v1.0.49\",\"file\":\"FORGE-Android-1.0.49-release.apk\",\"sha256\":\"29e1aabbe5013dc74119b1d072eaebbb64cca73090b49e21be9061966c9826bc\",\"size\":3046171}}"
check "a route naming another version is named" 1 "$(run)"
grep -q "route: version" "$tmp/out" && echo "ok    and the route's own value is printed beside the feed's" || { echo "FAIL  and the route's own value is printed beside the feed's"; fails=$((fails+1)); }

# 7. A feed that cannot be read is COULD-NOT-RUN, never "everything agrees".
rm -f "$tmp/feed.json"; page 'x'; releases "$REL_OK"; routes "$ROUTE_OK"
check "an unreadable feed is COULD-NOT-RUN (3)" 3 "$(run)"

# 8. A RELEASE READ THAT FAILED IS NOT A DISAGREEMENT. Measured 2026-12-29 on run 52465687240: the release
#    reads answered 403 (the quota, not the routes) and this script reported 71 disagreements that were all
#    "release: unreadable". A row nothing could read was not graded, and counting it as a disagreement made a
#    rate limit and a route defect wear the same sentence.
feed "$ROW"; page 'nothing here'
releases '{"forge-android-v1.0.53":{"__error":"https://api.github.com/repos/o/r/releases/tags/forge-android-v1.0.53 answered HTTP 403"}}'
routes "$ROUTE_OK"
check "a release read that failed is could-not-measure, not a disagreement" 3 "$(run)"
grep -q "UNREADABLE forge/android (not a disagreement" "$tmp/out" && echo "ok    and it is counted apart from the disagreements" || { echo "FAIL  and it is counted apart from the disagreements"; fails=$((fails+1)); }
grep -q "0 disagree, 1 unreadable" "$tmp/out" && echo "ok    and the summary keeps the two counts apart" || { echo "FAIL  and the summary keeps the two counts apart"; fails=$((fails+1)); }
# 9. A RETIRED ROW IS GRADED AS A RETIRED ROW, NOT AS A DOWNLOAD. main's decision 2026-12-23 15:30: the answer
#    about a retired product names only itself - version, tag, retirement, successor - and carries no file,
#    url or digest. On 2026-12-29 all six alhayat rows read as disagreeing because this check still demanded
#    the file and the sha in a document that is deliberately without them.
RET_ROW='{"state":"retired","retired":true,"retired_of":"alhayat-room","door":"/dl/alhayat-room/windows","version":"2.6.25","tag":"alhayat-desktop-v2.6.25","version_file":"Al-Hayat-2.6.25-x64.exe","version_sha256":"c015da1a1e9e5ebe7963a67d62f58f322ef187fe78c5eb056ec5efb69d5f1df4","published":"2026-12-22T20:38:20Z"}'
RET_DOC='{"product":"alhayat","os":"windows","state":"retired","retired":true,"available":false,"retired_of":"alhayat-room","successor":{"product":"alhayat-room","download":"https://aethon-dl.aethongroup.workers.dev/dl/alhayat-room/windows","version":"https://aethon-dl.aethongroup.workers.dev/version/alhayat-room/windows"},"version":"2.6.25","tag":"alhayat-desktop-v2.6.25","published":"2026-12-22T20:38:20Z"}'
printf '{"products":{"alhayat":{"platforms":{"windows":%s}}}}' "$RET_ROW" > "$tmp/feed.json"; page 'nothing here'
releases '{"alhayat-desktop-v2.6.25":{"assets":[{"name":"Al-Hayat-2.6.25-x64.exe","size":1,"digest":"sha256:c015da1a1e9e5ebe7963a67d62f58f322ef187fe78c5eb056ec5efb69d5f1df4"}]}}'
routes '{"alhayat/windows":'"$RET_DOC"'}'
check "a retired row whose answer names itself agrees" 0 "$(run)"
BAD_DOC=$(printf '%s' "$RET_DOC" | sed 's/"retired_of":"alhayat-room"/"retired_of":"something-else"/')
routes '{"alhayat/windows":'"$BAD_DOC"'}'
check "a retired row answered with the wrong successor is named" 1 "$(run)"
grep -q 'retired_of "something-else"' "$tmp/out" && echo "ok    and the wrong successor is printed" || { echo "FAIL  and the wrong successor is printed"; fails=$((fails+1)); }

echo
[ "$fails" -eq 0 ] && { echo "every case behaved as its name says"; exit 0; }
echo "$fails case(s) did not"; exit 1
