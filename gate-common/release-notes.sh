#!/usr/bin/env bash
# The release note is generated from the payload, not from the number the job happened to fetch.
#
# nur-desktop-v0.1.3 shipped a v91 payload under a note that said nur-web-v87. The note was written
# once, inside `gh release view ... || gh release create ... --notes`, from that job's $SHELL_BUILD.
# A later run found the release already there, uploaded new bytes with --clobber, and never touched
# the note. So the note described the first attempt's fetch for the rest of the release's life, and
# nothing in the workflow could tell that the body and the bytes disagreed.
#
# Now the note is written after the upload, from the stamp read out of the uploaded asset itself, on
# every path, create or existing. There is no other number available to write. `check` is the
# backstop: it reads the body, reads every asset, and fails the release if they disagree.
#
# Usage:
#   release-notes.sh stamp FILE                 print the shell stamp inside FILE's app.asar
#   release-notes.sh write TAG PRODUCT VERSION SITE PATTERN...
#                                               download the uploaded assets matching PATTERN,
#                                               read their stamps, write the body from that
#   release-notes.sh check TAG                  fail unless every asset's stamp equals the body's
set -euo pipefail

# 7z on a runner is not always on PATH; on macOS hdiutil is the native reader for a dmg.
sevenzip() {
  if command -v 7z >/dev/null 2>&1; then 7z "$@"; return; fi
  if command -v 7za >/dev/null 2>&1; then 7za "$@"; return; fi
  for c in "/c/Program Files/7-Zip/7z.exe" "/c/Program Files (x86)/7-Zip/7z.exe" "/usr/local/bin/7z"; do
    [ -x "$c" ] && { "$c" "$@"; return; }
  done
  echo "no 7z on this runner, so the payload could not be opened" >&2
  return 127
}

# The stamp is the shell's own build identity, the <meta name="build"> the site writes into its page.
# It is read out of the asar's bytes, not out of a manifest beside them.
stamp_of() (
  # A subshell so its EXIT trap removes the scratch directory however this returns.
  set -euo pipefail
  local file abs asar out
  file="$1"
  [ -f "$file" ] || { echo "no such file to read a stamp out of: $file" >&2; return 1; }
  abs=$(cd "$(dirname "$file")" && pwd)/$(basename "$file")
  # The trap used to be armed before dir was assigned, and under set -u a failure on the line above it made
  # the trap itself die with "dir: unbound variable" - which is what a macOS leg printed tonight, in place of
  # the reason its dmg could not be read. The trap is armed only once there is something to remove.
  #
  # It is still not a local, on purpose. macOS runs bash 3.2, where an EXIT trap set inside a function runs
  # after that function's locals are gone: the same macOS leg then printed "dir: unbound variable" again,
  # from the trap, in place of the reason its dmg could not be read. A name the trap can still see is a
  # name it cannot die on.
  dir=$(mktemp -d "${TMPDIR:-/tmp}/stamp.XXXXXX") || { echo "could not make a scratch directory under ${TMPDIR:-/tmp}" >&2; return 1; }
  trap 'rm -rf "$dir"' EXIT
  echo "reading a stamp out of $file (scratch $dir)" >&2
  case "$file" in
    *.deb)
      ( cd "$dir" && ar x "$abs" && tar xf data.tar.* ) >/dev/null 2>&1 || {
        echo "could not unpack $file" >&2; return 1; }
      ;;
    *.AppImage)
      chmod +x "$abs"
      ( cd "$dir" && "$abs" --appimage-extract ) >/dev/null 2>&1 || {
        echo "could not extract $file" >&2; return 1; }
      ;;
    *.exe)
      sevenzip x -y -o"$dir/x" "$abs" >/dev/null 2>&1 || {
        echo "could not unpack $file" >&2; return 1; }
      sevenzip x -y -o"$dir/y" "$dir/x/\$PLUGINSDIR/app-64.7z" >/dev/null 2>&1 || {
        echo "could not unpack the payload inside $file" >&2; return 1; }
      ;;
    *.dmg)
      if command -v hdiutil >/dev/null 2>&1; then
        mkdir -p "$dir/mnt"
        hdiutil attach -nobrowse -readonly -mountpoint "$dir/mnt" "$abs" >/dev/null 2>&1 || {
          echo "could not mount $file" >&2; return 1; }
        cp -R "$dir/mnt"/*.app "$dir/" 2>/dev/null || true
        hdiutil detach "$dir/mnt" >/dev/null 2>&1 || true
      else
        sevenzip x -y -o"$dir/x" "$abs" >/dev/null 2>&1 || {
          echo "could not unpack $file" >&2; return 1; }
      fi
      ;;
    *) echo "no reader for $file" >&2; return 1 ;;
  esac

  # `|| true` because find exits 1 when the start path is gone and, under set -e with pipefail, that
  # killed the unpack before the line below could say which file carried no app.asar.
  asar=$(find "$dir" -name app.asar -type f 2>/dev/null | head -1 || true)
  # Each stage says where it got to, so a failure names the stage instead of the file. The macOS leg failed
  # with only the trap's own error and no line from here, and that cost a run to not learn anything.
  echo "unpacked $file into $dir: $(find "$dir" -maxdepth 1 -mindepth 1 | wc -l | tr -d ' ') top-level entries" >&2
  [ -n "$asar" ] || { echo "no app.asar inside $file, after unpacking into $dir" >&2; return 1; }
  echo "app.asar at $asar" >&2
  if [ -n "${2:-}" ]; then
    # grep exits 1 when it matches nothing, and under set -o pipefail that killed this subshell before it
    # could print sitehits=0: a payload that records no such address then looked like a payload whose stamp
    # could not be read. Zero is a count, and the caller has a line for it.
    hits=$( { grep -oa "$2" "$asar" || true; } | wc -l | tr -d ' ')
    echo "sitehits=$hits"
  fi
  # Same reason as sitehits: no match is "this file carries no build stamp", which the case below says in
  # words, and not a grep status deciding the sentence.
  out=$( { grep -oa 'name="build" content="[^"]*"' "$asar" || true; } | sed 's/.*content="//;s/"$//' | sort -u)
  case "$(printf '%s\n' "$out" | grep -c . || true)" in
    1) printf '%s\n' "$out" ;;
    0) echo "no build stamp inside $file's page" >&2; return 1 ;;
    *) echo "$file carries more than one build stamp:" >&2; printf '%s\n' "$out" >&2; return 1 ;;
  esac
)

ensure_release() {
  local tag product version
  tag="$1"; product="$2"; version="$3"
  gh release view "$tag" >/dev/null 2>&1 && return 0
  # A draft with no body: the body is written from the payload once the payload is on it.
  gh release create "$tag" --draft --title "$product Desktop $version"
}

cmd_stamp() { stamp_of "$1"; }

cmd_write() {
  local tag product version site; shift 0
  tag="$1"; product="$2"; version="$3"; site="$4"; shift 4
  local tmp stamp
  tmp=$(mktemp -d)
  ensure_release "$tag" "$product" "$version"
  local pat args=()
  for pat in "$@"; do args+=(--pattern "$pat"); done
  gh release download "$tag" --dir "$tmp" "${args[@]}" >/dev/null
  local n=0
  stamp=""
  for f in "$tmp"/*; do
    [ -f "$f" ] || continue
    n=$((n+1))
    host=$(printf '%s' "$site" | sed 's#^[a-z]*://##;s#/.*$##')
    raw=$(stamp_of "$f" "$host") || { echo "FAIL: could not read the stamp out of $(basename "$f")"; exit 1; }
    hits=$(printf '%s\n' "$raw" | sed -n 's/^sitehits=//p')
    s=$(printf '%s\n' "$raw" | sed '/^sitehits=/d')
    [ -n "$s" ] || { echo "FAIL: could not read the stamp out of $(basename "$f")"; exit 1; }
    echo "stamp in $(basename "$f"): $s"
    # The note names an address, so the payload has to record that address. An alias can serve
    # something else tomorrow; a note that names it is a claim nobody can re-check, which is the
    # same defect as a note that names a build the payload does not carry.
    if [ "${hits:-0}" -lt 1 ]; then
      # The payloads built before this check existed were fetched from the alias and record the
      # alias, not the immutable deployment. Naming the immutable address is still the better
      # note - it is the address that cannot change - but only when the address has been checked
      # against the deployment itself. ALLOW_UNRECORDED_SITE says that check was done by hand and
      # must be stated in the note.
      if [ "${ALLOW_UNRECORDED_SITE:-0}" = "1" ]; then
        echo "note: $(basename "$f") does not record $host; naming it anyway because ALLOW_UNRECORDED_SITE=1 (the address was checked against the deployment's own build.json)"
      else
        echo "FAIL: $(basename "$f") does not record $host anywhere, so the note cannot name it as the address this package came from"
        exit 1
      fi
    fi
    if [ -z "$stamp" ]; then stamp="$s"
    elif [ "$stamp" != "$s" ]; then
      echo "FAIL: the assets of $tag carry different shells ($stamp and $s), so no single note can describe them"
      exit 1
    fi
  done
  [ "$n" -gt 0 ] || { echo "FAIL: $tag carries no asset matching $*"; exit 1; }

  local body="$product desktop $version, built from the shell $stamp that $site was serving when this package fetched it. Unsigned builds; Windows SmartScreen may warn."
  [ -n "${EXTRA_NOTE:-}" ] && body="$body $EXTRA_NOTE"
  rm -rf "$tmp"
  gh release edit "$tag" --notes "$body"
  echo "note written from the payload ($n asset(s) read, stamp $stamp):"
  printf '%s\n' "$body"
}

cmd_check() {
  local tag tmp body body_stamp
  tag="$1"
  tmp=$(mktemp -d)
  body=$(gh release view "$tag" --json body --jq .body)
  body_stamp=$(printf '%s\n' "$body" | sed -n 's/.*built from the shell \([^ ]*\) that.*/\1/p' | head -1)
  if [ -z "$body_stamp" ]; then
    echo "FAIL: $tag's body names no shell build, so it cannot be checked against its assets"
    exit 1
  fi
  echo "body says: $body_stamp"
  gh release download "$tag" --dir "$tmp" --pattern '*.deb' --pattern '*.exe' --pattern '*.dmg' --pattern '*.AppImage' >/dev/null
  local bad=0 n=0 f s
  for f in "$tmp"/*; do
    [ -f "$f" ] || continue
    n=$((n+1))
    s=$(stamp_of "$f") || { echo "FAIL: could not read the stamp out of $(basename "$f")"; bad=1; continue; }
    if [ "$s" = "$body_stamp" ]; then
      echo "ok: $(basename "$f") carries $s"
    else
      echo "FAIL: $(basename "$f") carries $s, and the body says $body_stamp"
      bad=1
    fi
  done
  [ "$n" -gt 0 ] || { echo "FAIL: $tag carries no package to check"; exit 1; }
  rm -rf "$tmp"
  [ "$bad" -eq 0 ] || { echo "FAIL: $tag's body does not describe its payload"; exit 1; }
  echo "PASS: every one of $n asset(s) carries the shell the body names ($body_stamp)"
}

case "${1:-}" in
  stamp) shift; cmd_stamp "$@" ;;
  write) shift; cmd_write "$@" ;;
  check) shift; cmd_check "$@" ;;
  *) echo "usage: $0 stamp FILE | write TAG PRODUCT VERSION SITE PATTERN... | check TAG" >&2; exit 2 ;;
esac
