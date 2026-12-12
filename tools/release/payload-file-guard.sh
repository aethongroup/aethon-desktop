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

# The --file list above is a declaration, and a declaration cannot catch the file a shell requires but
# nobody remembered to name. On 2026-12-12 updatelog.cjs was added to main.js's require('./...') and
# named in the app's own package.json build.files, while the packer's allowlist
# (products.json desktop.files) still did not name it - so the payload carried a main.js that loads a
# file it does not have, and the mac leg's package guard refused it. The same class hit FORGE's mac
# lane the same evening: the file has to be named in two places and nothing said there were two.
#
# So the required list is derived from the payload's own main.js here, and both halves are checked:
# that the payload carries the module at all, and that this leg staged it. A require with no
# extension resolves to .js or .cjs; anything else is a package, not a file.
requires="$(sed -n "s/.*require('\\.\\/\([^']*\)').*/\\1/p" "$payload/main.js" 2>/dev/null | sort -u || true)"
[ -n "$requires" ] || { echo "FAIL: the payload's main.js carries no require('./...') line to derive from, so nothing was checked about what the shell needs"; exit 1; }
for m in $requires; do
  found=""
  for cand in "$m" "$m.js" "$m.cjs" "$m/index.js"; do
    if [ -f "$payload/$cand" ]; then found="$cand"; break; fi
  done
  [ -n "$found" ] || { echo "FAIL: the payload's main.js requires ./$m and the payload carries no such file - name it in products.json desktop.files so the packer stages it"; exit 1; }
  [ -f "$dest/$found" ] || { echo "FAIL: the payload's main.js requires ./$m and this leg did not stage $found - add it to the --file list as well as to products.json"; exit 1; }
  echo "ok   requires ./$m  ($found)"
done
