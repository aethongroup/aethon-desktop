#!/usr/bin/env bash
# Which feed row a release family's tag should leave behind: "<product> <platform>", or a skip that says why.
#
# A tag family is everything before -v (publish-platforms.sh's own rule): alhayat-room-android, ident-android-store,
# maktab-library-desktop. The feed's product is the family without its platform suffix, and it has to be a product
# in tools/release/products.json - otherwise this prints what it stripped to and exits 3, because a guess here
# would map one product's row onto another's.
#
# Exit: 0 "<product> <platform>" on stdout, 3 nothing to ask (the reason is on stdout), 2 bad usage.
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
DATA="$HERE/products.json"

map_family() {
  local FAMILY="$1" SUFFIX PRODUCT
  for SUFFIX in android-store android desktop mac web; do
    case "$FAMILY" in
      *-"$SUFFIX") PRODUCT="${FAMILY%-"$SUFFIX"}"; break ;;
    esac
  done
  if [ -z "${PRODUCT:-}" ]; then
    echo "family $FAMILY carries no platform suffix this knows (android-store, android, desktop, mac, web), so there is no feed row to ask about"
    return 3
  fi
  if ! python3 -c 'import json,sys;d=json.load(open(sys.argv[1]));sys.exit(0 if sys.argv[2] in d else 1)' "$DATA" "$PRODUCT" 2>/dev/null; then
    echo "family $FAMILY strips to '$PRODUCT', which is not a product in tools/release/products.json, so no row is guessed"
    return 3
  fi
  echo "$PRODUCT $SUFFIX"
  return 0
}

if [ "${1:-}" = "--self-test" ]; then
  bad=0
  check() { local fam="$1" want="$2"; local got; got=$(map_family "$fam"); local rc=$?; if [ "$rc" = "$want" ]; then echo "ok   $fam -> rc=$rc ${got}"; else echo "FAIL $fam -> rc=$rc (wanted $want): ${got}"; bad=$((bad+1)); fi; }
  check alhayat-room-android 0
  check ident-android-store 0
  check maktab-library-desktop 0
  check prism-web 0
  check prism 3
  check hub 3
  check not-a-product-android 3
  [ "$bad" = 0 ] || { echo "self-test: FAILED on $bad case(s)"; exit 1; }
  echo "self-test: all cases behaved - a suffixed family maps to its product and platform, an unsuffixed family and a family whose stem is not a product both skip with the reason"
  exit 0
fi

[ -n "${1:-}" ] || { echo "usage: feed-target-for-family.sh <family> | --self-test"; exit 2; }
map_family "$1"
