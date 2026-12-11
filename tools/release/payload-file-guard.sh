#!/usr/bin/env bash
# Stage files from the verified payload into the app tree, and prove each one is the payload's file.
#
# A leg that copies only some of what main.js requires ships an app that dies at require() before any
# window exists, and every launch probe can then only report "no window". That is what 1.10.12 did on
# macOS: app.asar carried "main.js package.json preload.js www" and no agent-client.js, so main.js threw
# Cannot find module './agent-client' (run 48702755760) and Electron put the stack in a modal
# (run 48700017198). The Windows leg has copied and checked this file since 48569826387; the mac leg
# copied main.js and preload.js and nothing else.
#
# Every branch is reachable: a payload without the file, a manifest without its hash, and a file whose
# bytes differ from the manifest each fail with their own line (proved with planted faults on 2026-12-11).
#
# usage: payload-file-guard.sh --payload DIR --manifest FILE --dest DIR --file NAME [--file NAME ...]
set -euo pipefail

payload=""; manifest=""; dest=""; files=()
while [ $# -gt 0 ]; do
  case "$1" in
    --payload)  payload="$2"; shift 2 ;;
    --manifest) manifest="$2"; shift 2 ;;
    --dest)     dest="$2"; shift 2 ;;
    --file)     files+=("$2"); shift 2 ;;
    *) echo "FAIL: unknown argument $1"; exit 1 ;;
  esac
done
[ -n "$payload" ] || { echo "FAIL: nothing was compared: no --payload was given"; exit 1; }
[ -n "$manifest" ] || { echo "FAIL: nothing was compared: no --manifest was given"; exit 1; }
[ -n "$dest" ] || { echo "FAIL: nothing was compared: no --dest was given"; exit 1; }
[ "${#files[@]}" -gt 0 ] || { echo "FAIL: nothing was compared: no --file was given"; exit 1; }
[ -f "$manifest" ] || { echo "FAIL: the manifest $manifest is not here"; exit 1; }
[ -d "$dest" ] || { echo "FAIL: the destination $dest is not here"; exit 1; }

hash_file() {
  if command -v shasum >/dev/null 2>&1; then shasum -a 256 "$1" | cut -d' ' -f1
  else sha256sum "$1" | cut -d' ' -f1; fi
}

for f in "${files[@]}"; do
  want="$(jq -r --arg f "$f" '.desktop_files[$f] // empty' "$manifest" | tr -d '\r')"
  [ -n "$want" ] || { echo "FAIL: nothing was compared: the manifest carries no hash for $f"; exit 1; }
  [ -f "$payload/$f" ] || { echo "FAIL: the payload carries no $f, so the app would require a file that is not there"; exit 1; }
  cp "$payload/$f" "$dest/$f"
  got="$(hash_file "$dest/$f" || true)"
  [ -n "$got" ] || { echo "FAIL: nothing was compared: $dest/$f gave no hash (it was missing or unreadable)"; exit 1; }
  if [ "$got" != "$want" ]; then
    echo "FAIL: $dest/$f is not the payload's $f"
    echo "      got  $got"
    echo "      want $want"
    exit 1
  fi
  echo "ok   $f  $got"
done
