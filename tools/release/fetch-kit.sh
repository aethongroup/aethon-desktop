#!/usr/bin/env bash
# Fetch the setup kit by content address, and refuse anything that is not the pinned bytes.
#
# The kit used to be fetched through the authenticated API, and an installation token's hourly budget
# is shared by the whole repository: when it goes, every workflow that needs a kit fails at once. On
# 11 December that stopped the Nur build at 08:44, a proof run at 11:31, the feed rebuild and the EON
# site job. The Pages CDN spends none of that budget.
#
# So the kit is mirrored to the Pages CDN under a name derived from its sha256, and this fetches it from
# there first. The API is the second attempt, for the case where Pages is down - second, never first,
# because the whole point is to stop spending the quota. Either way the sha256 pin is enforced on the
# bytes that arrived, so a wrong or tampered file fails here and never reaches a build.
#
# usage: fetch-kit.sh <sha256> <file-name> <destination> [worker-path]
#   e.g. fetch-kit.sh 698f10e5... kit.tgz kit.tgz setup-kit-v2/kit.tgz
# The worker path defaults to the bytes release, which holds the kit v3 asset under its own name.
#
# exit: 0 the bytes on disk hash to the pin
#       1 every source answered, and none of them served the pinned bytes
#       3 no source could be reached at all - nothing was measured, and nothing was written
set -uo pipefail

SHA=${1:?the sha256 pin is required: a URL is not a pin}
NAME=${2:?the file name is required}
DEST=${3:?the destination path is required}

PAGES="https://datum-dl.pages.dev/kit/${SHA}/${NAME}"
WORKER_PATH=${4:-setup-kit-bytes-v3/${NAME}}
WORKER="https://aethon-dl.aethongroup.workers.dev/gh/aethongroup/aethon-desktop/${WORKER_PATH}"

reachable=0
for src in "$PAGES" "$WORKER"; do
  code=$(curl -sS -o "$DEST.part" -w '%{http_code}' --max-time 120 "$src") || code=000
  case "$code" in
    000) echo "  $src: no answer (transport failure)" ; continue ;;
    404) echo "  $src: HTTP 404, not there" ; reachable=1 ; continue ;;
    200) reachable=1 ;;
    *)   echo "  $src: HTTP $code" ; reachable=1 ; continue ;;
  esac
  got=$(sha256sum "$DEST.part" | cut -d' ' -f1)
  if [ "$got" != "$SHA" ]; then
    echo "  $src: served $(stat -c%s "$DEST.part") bytes hashing $got, which is not the pin $SHA"
    continue
  fi
  mv "$DEST.part" "$DEST"
  echo "kit: $NAME $(stat -c%s "$DEST") bytes sha256 $got matches the pin, from $src"
  exit 0
done
rm -f "$DEST.part"

if [ "$reachable" = 0 ]; then
  echo "COULD-NOT-RUN: neither the Pages mirror nor the worker could be reached, so no kit was fetched"
  exit 3
fi
echo "FAIL: a source answered but none served the pinned bytes ($SHA). The kit is not what this build pins."
exit 1
