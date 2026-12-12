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

# --self-test drives every refusal in this file from three directories - the payload, the manifest and the
# destination - so no branch here needs a build to be reached. One row per distinct condition, and each row
# names the line it has to produce.
if [ "${1:-}" = "--self-test" ]; then
  SELF="$0"
  ST=$(mktemp -d) || { echo "COULD-NOT-RUN: no temp dir, so nothing was driven"; exit 3; }
  trap 'rm -rf "$ST"' EXIT
  cases=0; bad=0
  badrow() { echo "SELF-TEST FAIL: $*"; }
  row() { # <name> <want rc> <must appear in the output> <command...>
    local name="$1" want="$2" text="$3"; shift 3
    cases=$((cases+1))
    local out rc=0
    out=$("$@" 2>&1) || rc=$?
    if [ "$rc" -ne "$want" ]; then badrow "$name: exited $rc, wanted $want - $out"; bad=$((bad+1)); return 0; fi
    case "$out" in
      *"$text"*) echo "PASS self-test: $name (exit $rc, said: $text)" ;;
      *) badrow "$name: exited $rc but never said '$text' - $out"; bad=$((bad+1)) ;;
    esac
  }
  sha() { if command -v shasum >/dev/null 2>&1; then shasum -a 256 "$1" | cut -d' ' -f1
          else sha256sum "$1" | cut -d' ' -f1; fi; }

  # A payload, a manifest and a destination that agree about one file and one require.
  base="$ST/base"; mkdir -p "$base/p" "$base/d"
  printf 'body of app.js\n' > "$base/p/app.js"
  printf "const x = require('./app')\n" > "$base/p/main.js"
  printf '{"desktop_files":{"app.js":"%s"}}\n' "$(sha "$base/p/app.js")" > "$base/m.json"
  ok=(--payload "$base/p" --manifest "$base/m.json" --dest "$base/d" --file app.js)

  row "an unknown argument is refused" 1 "unknown argument --bogus" bash "$SELF" --bogus
  row "no --payload" 1 "no --payload was given" \
    bash "$SELF" --manifest "$base/m.json" --dest "$base/d" --file app.js
  row "no --manifest" 1 "no --manifest was given" \
    bash "$SELF" --payload "$base/p" --dest "$base/d" --file app.js
  row "no --dest" 1 "no --dest was given" \
    bash "$SELF" --payload "$base/p" --manifest "$base/m.json" --file app.js
  row "no --file" 1 "no --file was given" \
    bash "$SELF" --payload "$base/p" --manifest "$base/m.json" --dest "$base/d"
  row "the manifest is not here" 1 "is not here" \
    bash "$SELF" --payload "$base/p" --manifest "$ST/nope.json" --dest "$base/d" --file app.js
  row "the destination is not here" 1 "is not here" \
    bash "$SELF" --payload "$base/p" --manifest "$base/m.json" --dest "$ST/nodir" --file app.js

  # A file the payload carries and the manifest does not name.
  mkdir -p "$base/p2" "$base/d2"
  printf 'other\n' > "$base/p2/other.js"
  printf "const x = require('./other')\n" > "$base/p2/main.js"
  printf '{"desktop_files":{}}\n' > "$base/m2.json"
  row "the manifest carries no hash for the file" 1 "the manifest carries no hash for other.js" \
    bash "$SELF" --payload "$base/p2" --manifest "$base/m2.json" --dest "$base/d2" --file other.js

  # The manifest names a file the payload does not carry.
  printf '{"desktop_files":{"ghost.js":"%s"}}\n' "$(sha "$base/p/app.js")" > "$base/m3.json"
  row "the payload carries no such file" 1 "the payload carries no ghost.js" \
    bash "$SELF" --payload "$base/p" --manifest "$base/m3.json" --dest "$base/d" --file ghost.js

  # A hash that could not be read at all: both hashers on PATH refuse.
  mkdir -p "$ST/nohash"
  printf '#!/bin/sh\nexit 1\n' > "$ST/nohash/shasum"; printf '#!/bin/sh\nexit 1\n' > "$ST/nohash/sha256sum"
  chmod +x "$ST/nohash/shasum" "$ST/nohash/sha256sum"
  row "a destination file that gives no hash" 1 "gave no hash" \
    env PATH="$ST/nohash:$PATH" bash "$SELF" "${ok[@]}"

  # The payload's bytes are not the manifest's.
  printf '{"desktop_files":{"app.js":"%s"}}\n' "$(sha "$base/p/main.js")" > "$base/m4.json"
  row "the bytes differ from the manifest" 1 "is not the payload's app.js" \
    bash "$SELF" --payload "$base/p" --manifest "$base/m4.json" --dest "$base/d" --file app.js

  # A payload whose main.js says nothing about what it loads.
  mkdir -p "$base/p5" "$base/d5"
  printf 'const x = 1\n' > "$base/p5/main.js"
  printf 'body\n' > "$base/p5/app.js"
  printf '{"desktop_files":{"app.js":"%s"}}\n' "$(sha "$base/p5/app.js")" > "$base/m5.json"
  row "the payload's main.js has no require to derive from" 1 "carries no require('./...') line" \
    bash "$SELF" --payload "$base/p5" --manifest "$base/m5.json" --dest "$base/d5" --file app.js

  # main.js requires a module the payload does not carry.
  mkdir -p "$base/p6" "$base/d6"
  printf "const x = require('./app')\nconst y = require('./ghost')\n" > "$base/p6/main.js"
  printf 'body\n' > "$base/p6/app.js"
  printf '{"desktop_files":{"app.js":"%s"}}\n' "$(sha "$base/p6/app.js")" > "$base/m6.json"
  row "main.js requires a file the payload does not carry" 1 "requires ./ghost and the payload carries no such file" \
    bash "$SELF" --payload "$base/p6" --manifest "$base/m6.json" --dest "$base/d6" --file app.js

  # main.js requires a file the payload carries and this leg never staged.
  mkdir -p "$base/p7" "$base/d7"
  printf "const x = require('./app')\nconst y = require('./agent-client')\n" > "$base/p7/main.js"
  printf 'body\n' > "$base/p7/app.js"
  printf 'module.exports = {}\n' > "$base/p7/agent-client.js"
  printf '{"desktop_files":{"app.js":"%s"}}\n' "$(sha "$base/p7/app.js")" > "$base/m7.json"
  row "main.js requires a file this leg did not stage" 1 "did not stage agent-client.js" \
    bash "$SELF" --payload "$base/p7" --manifest "$base/m7.json" --dest "$base/d7" --file app.js

  # And the two rows that must pass, or every row above could be passing for the wrong reason.
  row "a file that is the payload's file is staged" 0 "ok   app.js" bash "$SELF" "${ok[@]}"
  mkdir -p "$base/p8" "$base/d8"
  printf "const x = require('./app')\nconst y = require('./updatelog')\n" > "$base/p8/main.js"
  printf 'body\n' > "$base/p8/app.js"
  printf 'exports.a = 1\n' > "$base/p8/updatelog.cjs"
  printf '{"desktop_files":{"app.js":"%s","updatelog.cjs":"%s"}}\n' \
    "$(sha "$base/p8/app.js")" "$(sha "$base/p8/updatelog.cjs")" > "$base/m8.json"
  row "a require that resolves to .cjs is followed" 0 "ok   requires ./updatelog  (updatelog.cjs)" \
    bash "$SELF" --payload "$base/p8" --manifest "$base/m8.json" --dest "$base/d8" --file app.js --file updatelog.cjs

  if [ "$bad" -ne 0 ]; then echo "SELF-TEST FAILED: $bad of $cases case(s) did not behave"; exit 1; fi
  echo "self-test: $cases/$cases - every refusal in this guard fires from a fixture, and the two that must pass do"
  exit 0
fi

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
