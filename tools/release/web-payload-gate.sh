#!/usr/bin/env bash
# Is the web payload we published actually the archive its name says it is?
#
# Measured 2026-12-14: https://datum-dl.pages.dev/version/prism/web named prism-web-v329d65a, whose asset
# prism-v329d65a-web.zip began 1f 8b 08 - a gzipped tar, 294 files, named .zip. A phone's file manager
# refuses it, and from the person's side that reads as "the app does not work". Four products beside it were
# real zips (50 4b 03 04), so nothing in the pipeline was checking what the bytes were; the workflow that
# builds this one proves it by unpacking, and this asset came from a release created through the API with no
# run behind it. That is the whole reason the check belongs on the artifact: a release made by a token has no
# workflow to have checked it.
#
# What is checked, in order:
#   1. the first four bytes are 50 4b 03 04, the ZIP local file header. Not the file name, not the content
#      type, not a manifest - the bytes a person's phone receives.
#   2. the archive is opened and its ROOT is read: index.html and version.json must both be entries at the
#      top of the zip. A tree rooted one directory down is a zip a static host serves nothing from - the
#      file a phone needs is at public/index.html or app/index.html and the reader that wants version.json
#      at the root finds nothing and refuses the row. That was FORGE's payload on 17 December (version.json
#      and index.html both under public/), and prism-web-v266, v267 and v271 are named the same way: an
#      archive that opens, contains the page, and still cannot be served. Checking only the bytes says
#      "it is a zip"; it does not say "it is this product's page". Both are asserted here because the
#      workflow calls this on the file it just built, before any tag exists.
#
#   usage: web-payload-gate.sh <file>              exit 0 it is a servable zip, 1 it is not, 3 unreadable
#          web-payload-gate.sh --published <tag>   read the web .zip asset of that release and check it
#          web-payload-gate.sh --self-test         both directions on archives made here
#
# Exit 3 is its own answer and says so: a payload that could not be read is not a payload that is wrong.
set -uo pipefail

ZIP_MAGIC='504b0304'
ROOT_MUST_CARRY='index.html version.json'

first_bytes() { # <file> -> eight hex characters, or nothing
  od -An -tx1 -N4 "$1" 2>/dev/null | tr -d ' \n'
}

zip_names() { # <file> -> every entry, with any leading ./ removed
  unzip -Z1 "$1" 2>/dev/null | sed 's|^\./||'
}

check_root() { # <file> -> 0 both root files present, 1 one is missing, 3 the archive could not be listed
  local f="$1" names want where nested rc=0
  names=$(zip_names "$f")
  [ -n "$names" ] || { echo "COULD-NOT-RUN: $f lists no entries, so where its root starts was not measured"; return 3; }
  for want in $ROOT_MUST_CARRY; do
    if printf '%s\n' "$names" | grep -qx -- "$want"; then
      echo "OK: $want is at the zip's root"
      continue
    fi
    rc=1
    nested=$(printf '%s\n' "$names" | grep -E "(^|/)$want\$" | head -1 || true)
    echo "FAIL: $want is not at the root of $f, so a static host serves nothing from this archive"
    if [ -n "$nested" ]; then
      echo "      it is at $nested - the tree is rooted one directory down; pack the contents of the built"
      echo "      directory at the zip's root (cd <dir> && zip -qry out.zip .), not the directory itself"
    else
      echo "      it is not anywhere in the archive, so the build that produced it never wrote the file"
    fi
  done
  [ "$rc" = 0 ] || echo "      a person downloads this and their host cannot serve it; the zip opens, the page does not"
  return $rc
}

check_one() { # <file>
  local f="$1" got
  [ -r "$f" ] || { echo "COULD-NOT-RUN: $f could not be read, so what it is was not measured"; return 3; }
  got=$(first_bytes "$f")
  [ -n "$got" ] || { echo "COULD-NOT-RUN: $f is empty or unreadable, so what it is was not measured"; return 3; }
  if [ "$got" = "$ZIP_MAGIC" ]; then
    echo "OK: $f is a zip (first four bytes $got)"
    check_root "$f"
    return $?
  fi
  echo "FAIL: $f is not a zip - its first four bytes are $got, not $ZIP_MAGIC"
  case "$got" in
    1f8b*) echo "      that is gzip: an archive named .zip that a phone's file manager will refuse" ;;
    425a68*) echo "      that is bzip2" ;;
    fd377a58) echo "      that is xz" ;;
  esac
  echo "      a person downloads this file and their device cannot open it; the name is a promise the bytes break"
  return 1
}

self_test() {
  local d rc=0
  d=$(mktemp -d "${TMPDIR:-/tmp}/webgate.XXXXXX") || { echo "COULD-NOT-RUN: no scratch directory"; return 3; }
  mkdir -p "$d/tree" && printf 'page\n' > "$d/tree/index.html"
  printf '{"product":"prism","build":"vselftest"}\n' > "$d/tree/version.json"
  ( cd "$d/tree" && zip -qry "$d/real.zip" . ) || { echo "COULD-NOT-RUN: could not make a zip fixture"; rm -rf "$d"; return 3; }
  ( cd "$d/tree" && tar czf "$d/notzip.zip" . ) || { echo "COULD-NOT-RUN: could not make the gzip fixture"; rm -rf "$d"; return 3; }
  # The shape that shipped: the page and the manifest one directory down, inside a zip that opens cleanly.
  ( cd "$d" && zip -qry "$d/nested.zip" tree ) || { echo "COULD-NOT-RUN: could not make the nested fixture"; rm -rf "$d"; return 3; }
  mkdir -p "$d/noversion" && printf 'page\n' > "$d/noversion/index.html"
  ( cd "$d/noversion" && zip -qry "$d/noversion.zip" . ) || { echo "COULD-NOT-RUN: could not make the missing-version fixture"; rm -rf "$d"; return 3; }
  check_one "$d/real.zip" || { echo "SELF-TEST FAIL: a real, servable zip was refused"; rc=1; }
  if check_one "$d/nested.zip" >/dev/null; then
    echo "SELF-TEST FAIL: a zip whose index.html sits at tree/index.html was accepted - the root check cannot fail"; rc=1
  else
    echo "self-test ok: a zip rooted one directory down is refused, and it names the path it found"
  fi
  if check_one "$d/noversion.zip" >/dev/null; then
    echo "SELF-TEST FAIL: a zip with no version.json anywhere was accepted"; rc=1
  else
    echo "self-test ok: a zip with no version.json is refused"
  fi
  if check_one "$d/notzip.zip" >/dev/null; then
    echo "SELF-TEST FAIL: a gzipped tar named .zip was accepted - the gate cannot fail"; rc=1
  else
    echo "self-test ok: a gzipped tar named .zip is refused, and it says what the bytes are"
  fi
  if check_one "$d/does-not-exist.zip" >/dev/null; then
    echo "SELF-TEST FAIL: a file that is not there was accepted"; rc=1
  else
    [ $? -eq 3 ] && echo "self-test ok: a payload that cannot be read answers 3, not a verdict" || true
  fi
  rm -rf "$d"
  [ "$rc" = 0 ] && echo "PASS self-test" || echo "FAIL self-test"
  return $rc
}

case "${1:-}" in
  --self-test) self_test ;;
  --published)
    tag="${2:-}"
    [ -n "$tag" ] || { echo "COULD-NOT-RUN: --published needs a tag"; exit 3; }
    d=$(mktemp -d "${TMPDIR:-/tmp}/webpub.XXXXXX") || exit 3
    trap 'rm -rf "$d"' EXIT
    gh release download "$tag" --pattern '*.zip' --dir "$d" >/dev/null 2>&1 || {
      echo "COULD-NOT-RUN: $tag carries no .zip asset to read, so nothing was measured"; exit 3; }
    rc=0
    for f in "$d"/*.zip; do check_one "$f" || rc=$?; done
    exit $rc ;;
  "") echo "usage: web-payload-gate.sh <file> | --published <tag> | --self-test"; exit 3 ;;
  *) check_one "$1" ;;
esac
