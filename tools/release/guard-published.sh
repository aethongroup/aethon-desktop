#!/usr/bin/env bash
# Run the package gate against a published artifact, not a build.
#
# TWO THINGS THIS FILE LEARNED ON 2026-12-13, and they generalise past CORTEX.
#
# 1. A guard that runs on a different operating system from the build is a different guard. The identical
#    bytes passed this guard on windows-2022 and failed it on ubuntu-latest, because the extractors detect
#    formats differently. That is a portability defect in the check, not a flake, and it recurs wherever a
#    build and its verification are split across runner images.
# 2. Exit 0 with nothing extracted is the failure mode to watch for. `7z x` on an NSIS installer under
#    p7zip printed "Type = PE", extracted no files and exited 0. Had this guard trusted that status
#    instead of looking for the directory it expects, it would have passed and shipped an installer nobody
#    unpacked. Look for the thing, never for the status.
#
# Usage: guard-published.sh <asset-url> [label]
# Works on an AppImage, a Windows Setup.exe, or a .deb. Extracts the app, finds main.js (inside
# app.asar if the product packs one), and runs requires-guard.mjs against it.
set -euo pipefail
URL=${1:?asset url}
LABEL=${2:-artifact}
# --built <file>: the installer this release was made from, as the build produced it. A Windows Setup.exe
# cannot be unpacked into a comparable tree - its app lives in an NSIS blob ($R0) that 7z's NSIS handler
# extracts only partially - so the question publish time can actually answer is "are these the bytes the
# build produced". The package's contents are proven by the build job, which installs it.
# --- the decisions, as values, so a case can fire them -------------------------------------------
# Each of these was an inline case statement, which meant the refusal could only be reached by making the
# network answer a particular way. They are named functions now, and --self-test plants the input that
# must trip each one.
http_verdict() { # code -> download | could-not-run | red
  case "$1" in
    2*) echo download ;;
    429|5*|000) echo could-not-run ;;
    *) echo red ;;
  esac
}
bytes_verdict() { # wanted-digest got-digest -> pass | fail
  if [ "$1" = "$2" ]; then echo pass; else echo fail; fi
}
asar_verdict() { # log-file -> could-not-run | fail
  if grep -qiE '429|EAI_AGAIN|ETIMEDOUT|ECONNRESET|ECONNREFUSED|network|registry' "$1"; then
    echo could-not-run
  else
    echo fail
  fi
}
release_from_url() { # asset url -> "owner/repo<TAB>tag" or nothing
  # https://github.com/<owner>/<repo>/releases/download/<tag>/<asset>
  printf '%s' "$1" | sed -nE 's#^https://github\.com/([^/]+/[^/]+)/releases/download/([^/]+)/[^/]+$#\1\t\2#p'
}
unpack_kind() { # file name -> appimage | exe | deb | unknown
  case "$1" in
    *.AppImage) echo appimage ;;
    *.exe) echo exe ;;
    *.deb) echo deb ;;
    *) echo unknown ;;
  esac
}
if [ "${1:-}" = "--self-test" ]; then
  failed=0
  st_case() { # name expected actual
    if [ "$2" = "$3" ]; then echo "  ok $1"; else echo "FAIL $1 -> $3, wanted $2"; failed=$((failed+1)); fi
  }
  st_case "a 200 is a download" download "$(http_verdict 200)"
  st_case "a 3xx that survived curl -L is a red, not a download: the file is not where the record says" red "$(http_verdict 302)"
  st_case "a 429 is COULD-NOT-RUN, not a verdict about the artifact" could-not-run "$(http_verdict 429)"
  st_case "a 503 is COULD-NOT-RUN" could-not-run "$(http_verdict 503)"
  st_case "no connection is COULD-NOT-RUN" could-not-run "$(http_verdict 000)"
  st_case "a 404 is a red: the asset is not where the record says" red "$(http_verdict 404)"
  st_case "identical bytes pass" pass "$(bytes_verdict aaa aaa)"  # noqa: case
  st_case "different bytes fail" fail "$(bytes_verdict aaa bbb)"
  TMPLOG=$(mktemp); printf 'npm ERR! 429 Too Many Requests\n' > "$TMPLOG"
  st_case "a registry 429 is COULD-NOT-RUN, not an unreadable package" could-not-run "$(asar_verdict "$TMPLOG")"
  printf 'Error: Cannot find module electron\n' > "$TMPLOG"
  st_case "an extractor that ran and failed is a red" fail "$(asar_verdict "$TMPLOG")"
  rm -f "$TMPLOG"
  st_case "a release download URL names its repo and tag" "aethongroup/aethon-desktop	cortex-desktop-v5.87.7" "$(release_from_url https://github.com/aethongroup/aethon-desktop/releases/download/cortex-desktop-v5.87.7/CORTEX-Setup-5.87.7-57.exe)"
  st_case "a plain asset URL names no release" "" "$(release_from_url https://example.test/x/CORTEX-Setup.exe)"
  st_case "an AppImage is unpacked by running it" appimage "$(unpack_kind X.AppImage)"
  st_case "an .exe is compared by bytes" exe "$(unpack_kind X.exe)"
  st_case "a .deb is unpacked with ar" deb "$(unpack_kind X.deb)"
  st_case "an unknown format is a refusal naming the name" unknown "$(unpack_kind X.zip)"
  if [ "$failed" -gt 0 ]; then echo "self-test FAILED: $failed case(s)"; exit 1; fi
  echo "self-test: every verdict fired - 200 is a download and a surviving 3xx is not, 429/503/000 could-not-run, 404 red, identical and different bytes, a registry 429 versus a real extractor failure, and the four unpack shapes"
  exit 0
fi

HERE=$(cd "$(dirname "$0")" && pwd)
W=${W:-/tmp/guardpub/$LABEL}
rm -rf "$W" && mkdir -p "$W/dl"

BUILT=""
prev=""
for a in "$@"; do
  [ "$prev" = "--built" ] && BUILT=$a
  prev=$a
done
NAME=$(basename "${URL%%\?*}")
echo "== $LABEL: $NAME"
# A download that failed on the network is not a verdict about the artifact. On 10 Dec a Maven 429 turned
# a wrapper compile into "does not compile", and the same shape here would report a rate-limited release
# read as a broken package. So the status is read and split three ways: 2xx is a download, 429/5xx/no
# connection is COULD-NOT-RUN (exit 3) with the reason, and any other status is the host saying the asset
# is not published where the record says it is, which is a real red.
code=$(curl -sSL --retry 4 --retry-all-errors --retry-delay 5 -o "$W/dl/$NAME" -w '%{http_code}' "$URL") || code=000
case "$(http_verdict "$code")" in
  download) ;;
  could-not-run)
    echo "::error::COULD-NOT-RUN: could not fetch $URL - the host answered $code after four retries."
    echo "  That is the network or the origin, not a verdict about $LABEL."
    exit 3 ;;
  *)
    # A DRAFT release does not serve its assets at the public download URL to anyone - that URL answers 404
    # for a draft that is sitting there complete. gate-lessons.md records the same shape for
    # GET /releases/tags/<tag>, which answers 404 for a draft too, and two PRISM runs reported "the release
    # is not there" about a draft holding eight installers. So a 404 is not yet a verdict: if this is a
    # GitHub release URL and a token is available, read the same asset through the API and say which path
    # was read. The byte comparison below is unchanged - this changes where the bytes come from, not what
    # counts as a pass. Measured 2026-12-19 on cortex-desktop-v5.87.7: the draft carried
    # CORTEX-Setup-5.87.7-57.exe, the publisher had already compared its bytes with the build's, and this
    # guard graded the draft's 404 as "not published where the record says it is".
    read_release="" tag=""
    if [ -n "${GH_TOKEN:-}" ]; then read_release=$(release_from_url "$URL") || true; fi
    if [ -n "$read_release" ]; then
      repo=$(printf '%s' "$read_release" | cut -f1); tag=$(printf '%s' "$read_release" | cut -f2)
      rm -f "$W/dl/$NAME"
      if gh release download "$tag" --repo "$repo" --pattern "$NAME" -D "$W/dl" --clobber >/dev/null 2>&1 && [ -f "$W/dl/$NAME" ]; then
        echo "note: $URL answered HTTP $code, which is what a DRAFT release's asset URL answers to anyone; the bytes were read through the API instead, from release $tag in $repo"
      else
        echo "::error::FAIL: $URL answered HTTP $code and $NAME could not be read from release $tag through the API either, so it is not published where the record says it is"
        exit 1
      fi
    else
      echo "::error::FAIL: $URL answered HTTP $code; $NAME is not published where the record says it is"
      exit 1
    fi ;;
esac
echo "sha256 $(sha256sum "$W/dl/$NAME" | cut -d' ' -f1)"

RES=""
case "$NAME" in
  *.AppImage)
    chmod +x "$W/dl/$NAME"
    ( cd "$W" && "./dl/$NAME" --appimage-extract >/dev/null 2>&1 )
    RES="$W/squashfs-root/resources"
    ;;
  *.exe)
    # No unpacking. Measured 2026-12-13 on cortex-desktop-v5.87.2-r37: the published Setup.exe extracted as
    # PE sections, or as a partial NSIS tree of $PLUGINSDIR, $R0 and resources/app/app/anim - the app payload
    # is inside $R0, so there is no resources/main.js and no app.asar to grade. The guard reported "no
    # resources directory" and then "no main.js" about a package whose own build job had installed it three
    # times and read the packaged web build back from the installed app. That is a guard measuring something
    # it cannot measure and calling the answer a failure.
    [ -n "$BUILT" ] || { echo "CANNOT MEASURE: $NAME is a Windows installer and no --built file was given, so there is nothing to compare its bytes with. Unpacking a Setup.exe does not produce a comparable tree - see the comment in this file."; exit 3; }
    [ -f "$BUILT" ] || { echo "CANNOT MEASURE: --built $BUILT does not exist, so the published bytes cannot be compared with the built ones"; exit 3; }
    WANT=$(sha256sum "$BUILT" | cut -d' ' -f1)
    GOT=$(sha256sum "$W/dl/$NAME" | cut -d' ' -f1)
    if [ "$WANT" = "$GOT" ]; then
      echo "PASS: the published $NAME is byte for byte the installer the build produced ($GOT)"
      exit 0
    fi
    echo "::error::FAIL: the published $NAME is not the installer the build produced - built $WANT, published $GOT"
    exit 1
    ;;
  *.deb)
    ( cd "$W" && ar x "dl/$NAME" && mkdir -p deb && tar xf data.tar.* -C deb )
    RES=$(find "$W/deb" -maxdepth 6 -type d -name resources 2>/dev/null | head -1 || true)
    ;;
  *) echo "::error::FAIL: do not know how to unpack $NAME"; exit 1 ;;
esac
[ -n "$RES" ] && [ -d "$RES" ] || { echo "::error::FAIL: no resources directory in $NAME"; exit 1; }
echo "resources: $RES"

if [ -f "$RES/app.asar" ]; then
  echo "packed as app.asar"
  # npx fetches the extractor, so this is the second place a rate limit can stop the gate. Same split:
  # an extractor that could not be downloaded is COULD-NOT-RUN, not a package that fails its guard.
  if ! npx --yes @electron/asar@3 extract "$RES/app.asar" "$W/app" >"$W/asar.log" 2>&1; then
    if grep -qiE '429|EAI_AGAIN|ETIMEDOUT|ECONNRESET|ECONNREFUSED|network|registry' "$W/asar.log"; then
      echo "::error::COULD-NOT-RUN: could not fetch @electron/asar to unpack app.asar:"
      tail -5 "$W/asar.log" | sed 's/^/  /'
      echo "  That is the npm registry, not a verdict about $LABEL."
      exit 3
    fi
    echo "::error::FAIL: app.asar could not be unpacked by @electron/asar:"
    tail -10 "$W/asar.log" | sed 's/^/  /'
    exit 1
  fi
  MAIN="$W/app/main.js"; ROOT="$W/app"
else
  echo "unpacked (resources/app)"
  MAIN="$RES/app/main.js"; ROOT="$RES/app"
fi
[ -f "$MAIN" ] || { echo "::error::FAIL: no main.js in $NAME"; find "$RES" -maxdepth 2 | head -20; exit 1; }

node "$HERE/requires-guard.mjs" --main "$MAIN" --root "$ROOT" || { echo "::error::FAIL: $LABEL loads a file that is not in the package"; exit 1; }
echo "PASS: $LABEL carries every file its main.js loads"
