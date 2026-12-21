#!/usr/bin/env bash
# One case per way "does the feed carry this release" can be answered wrongly.
#
# The mac lane printed "the download feed rebuilt from this release" on a rebuild that had concluded before
# the release existed. The fix reads the feed's own row; these cases plant the row states that matter, so the
# reader is seen failing on the state that cost a lane an hour.
set -uo pipefail
here=$(cd "$(dirname "$0")/.." && pwd)
tool="$here/tools/release/feed-carries-release.sh"
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
fails=0
feed() { printf '%s' "$2" > "$tmp/$1.json"; }
check() { # name wanted got
  if [ "$2" = "$3" ]; then echo "ok    $1"; else echo "FAIL  $1"; echo "        wanted: $2"; echo "        got:    $3"; fails=$((fails+1)); fi
}
row() { # version tag sha
  printf '{"products":{"forge":{"platforms":{"mac":{"version":"%s","tag":"%s","sha256":"%s"}}}}}' "$1" "$2" "$3"
}

# 1. The row names this release: carried.
feed carried "$(row 1.0.53 forge-mac-v1.0.53 aaaa1111bbbb2222)"
bash "$tool" --product forge --os mac --version 1.0.53 --sha aaaa1111bbbb2222 --feed "$tmp/carried.json" --bound 1 --interval 1 >/dev/null 2>&1
check "a row naming the release is carried" 0 "$?"

# 2. A rebuild concluded and the row still names the previous release - the exact state that passed before.
feed stale "$(row 1.0.47 forge-mac-v1.0.47 11112222cccc3333)"
bash "$tool" --product forge --os mac --version 1.0.53 --sha aaaa1111bbbb2222 --feed "$tmp/stale.json" --bound 1 --interval 1 --rebuild-run 50827315222 >"$tmp/out2" 2>&1
check "a rebuild that concluded without the row fails" 1 "$?"
grep -q "after rebuild run 50827315222" "$tmp/out2" && echo "ok    the failure names the rebuild it was told about" || { echo "FAIL  the failure names the rebuild it was told about"; fails=$((fails+1)); }

# 3. The version is right and the bytes are not: not carried. A version without its bytes is the same claim
#    as a tag without a tree.
feed wrongsha "$(row 1.0.53 forge-mac-v1.0.53 99998888dddd7777)"
bash "$tool" --product forge --os mac --version 1.0.53 --sha aaaa1111bbbb2222 --feed "$tmp/wrongsha.json" --bound 1 --interval 1 >/dev/null 2>&1
check "the right version with the wrong bytes is not carried" 1 "$?"

# 4. A feed that cannot be read is COULD-NOT-RUN, never "not carried".
bash "$tool" --product forge --os mac --version 1.0.53 --feed "$tmp/no-such-file.json" --bound 1 --interval 1 >/dev/null 2>&1
check "an unreadable feed is COULD-NOT-RUN (3)" 3 "$?"

# 5. A feed with no row for the product is COULD-NOT-RUN too: absence of a row is not evidence of a stale one.
feed norow '{"products":{"forge":{"platforms":{}}}}'
bash "$tool" --product forge --os mac --version 1.0.53 --feed "$tmp/norow.json" --bound 1 --interval 1 >/dev/null 2>&1
check "a feed with no row for the product is COULD-NOT-RUN (3)" 3 "$?"

echo
[ "$fails" -eq 0 ] && { echo "every case behaved as its name says"; exit 0; }
echo "$fails case(s) did not"; exit 1
