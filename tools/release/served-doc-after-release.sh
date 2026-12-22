#!/usr/bin/env bash
# Refuse a generated feed row that names a version, a file or a release that is not actually there.
#
# Why this exists, and what it does NOT do: tools/release/manifest-after-feed.sh orders a release that ATTACHES an
# updater manifest. Some products attach nothing and generate their feed row instead - LUCID is one, and none of its
# eleven desktop releases on 2026-12-17 carried a latest*.yml. Those rows are served documents, and the ordering gate
# cannot see them. This reads one served document and refuses it when the thing it names is not there:
#
#   - the document does not parse, or does not name a version, a file and a url;
#   - the url it names does not answer 200 with a non-zero size after redirects - a release asset on GitHub
#     answers 302 to its storage host, so a probe that does not follow redirects refuses every real asset (a row
#     naming bytes nobody can fetch is the same
#     defect as a manifest ahead of its feed row, and a zero-byte asset is the shape that passed a name check);
#   - the release tag it names does not resolve, or resolves to a draft (a row that advertises a draft advertises
#     something no client can install).
#
# It does NOT compare the document against a second copy of the feed. That comparison is what the download page's
# own check does, and a second reader of one fact is how two readers start disagreeing.
#
# usage:
#   served-doc-after-release.sh --doc URL [--repo owner/name] [--fetch 'curl -fsSL'] [--head 'curl -fsSI']
#   served-doc-after-release.sh --self-test
#
# exit: 0 the document names a version, a file and a published release that are all there;
#       1 the document names something that is not there, or names a draft;
#       3 the document could not be read, so nothing was measured.
set -uo pipefail
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of curl without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted here, once,
# and its absence is could-not-run.
command -v curl >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no curl on this machine, so nothing was proved here"; exit 3; }

FETCH="${FETCH:-curl -fsSL --max-time 25}"
HEADP="${HEAD_PROBE:-curl -fsSIL --max-time 25}"

read_doc() {
  local url="$1" tmp
  tmp=$(mktemp) || { echo "COULD-NOT-RUN: no temp file"; return 3; }
  if ! $FETCH "$url" > "$tmp" 2>/dev/null; then
    echo "COULD-NOT-RUN: $url could not be read, so the row it serves was not measured"
    rm -f "$tmp"; return 3
  fi
  cat "$tmp"; rm -f "$tmp"
}

main() {
  local doc='' repo=''
  while [ $# -gt 0 ]; do
    case "$1" in
      --doc) doc="${2:-}"; shift 2;;
      --head) HEADP="${2:-}"; shift 2;;
      --fetch) FETCH="${2:-}"; shift 2;;
      --repo) repo="${2:-}"; shift 2;;
      *) echo "usage: served-doc-after-release.sh --doc URL [--repo owner/name]"; return 1;;
    esac
  done
  [ -n "$doc" ] || { echo "usage: served-doc-after-release.sh --doc URL [--repo owner/name]"; return 1; }

  local body
  body=$(read_doc "$doc") || { printf '%s\n' "$body"; return 3; }

  # 1. The document must name the three things a client needs.
  local fields
  fields=$(printf '%s' "$body" | python3 -c '
import json,sys
try:
    d=json.load(sys.stdin)
except Exception as e:
    print("COULD-NOT-RUN: the document is not JSON (%s), so what it names was not measured" % e); sys.exit(3)
missing=[k for k in ("product","os","version","file","url") if not d.get(k)]
if missing:
    print("REFUSED: the row names no %s, so a client cannot act on it." % ", ".join(missing)); sys.exit(1)
print("ok %s %s %s %s %s" % (d["product"], d["os"], d["version"], d["file"], d["url"]))
')
  local prc=$?
  case "$fields" in
    REFUSED*) printf '%s\n' "$fields"; return 1;;
    COULD-NOT-RUN*) printf '%s\n' "$fields"; return 3;;
  esac
  local product os version file url
  read -r _ product os version file url <<<"$fields"

  # 2. The url it names must answer, with bytes.
  local hdr code size
  hdr=$($HEADP "$url" 2>/dev/null) || hdr=''
  # the LAST status line, because a release asset redirects and the first line is the 302 that sends it there
  code=$(printf '%s' "$hdr" | awk '/^HTTP\//{c=$2} END{print c}')
  size=$(printf '%s' "$hdr" | awk 'tolower($1)=="content-length:"{print $2}' | tr -d '\r' | tail -1)
  if [ "$code" != "200" ]; then
    echo "REFUSED: the row names $file for $product/$os and $url answered ${code:-nothing}."
    echo "  A row that names bytes nobody can fetch is a version announced and not served."
    return 1
  fi
  if [ -n "$size" ] && [ "$size" = "0" ]; then
    echo "REFUSED: the row names $file for $product/$os and that asset is zero bytes - a name is not an artifact."
    return 1
  fi

  # 3. The release it names must exist and must not be a draft.
  if [ -n "$repo" ]; then
    local tag rel
    tag="$(printf '%s' "$body" | python3 -c 'import json,sys; print(json.load(sys.stdin).get("tag") or "")' 2>/dev/null)"
    if [ -n "$tag" ]; then
      rel=$(curl -fsSL --max-time 25 "https://api.github.com/repos/$repo/releases/tags/$tag" 2>/dev/null) || rel=''
      if [ -z "$rel" ]; then
        echo "REFUSED: the row names tag $tag and $repo has no release by that name."
        return 1
      fi
      if printf '%s' "$rel" | python3 -c 'import json,sys; d=json.load(sys.stdin); sys.exit(0 if d.get("draft") else 1)' 2>/dev/null; then
        echo "REFUSED: the row names tag $tag and that release is still a draft - it advertises something no client can install."
        return 1
      fi
    fi
  fi
  echo "the row for $product/$os names $version ($file), the url answers 200 with bytes${repo:+, and its release is published}"
  return 0
}

# THE FIXTURE PROVES THE LOGIC, ONLY THE REAL SOURCE PROVES THE READER. Both defects this script shipped with in its
# first ten minutes - the 302 that every real asset answers, and the first status line of two - were invisible to the
# six cases below and were found by running it against lucid/windows, mac and linux. A case added here is a proof of
# the logic; the row it will read in production is the proof of the reader, and only running it is.

self_test() {
  local bad=0 st out rc
  st=$(mktemp -d) || { echo "SELF-TEST: no temp dir"; return 3; }
  printf '{"product":"lucid","os":"windows","version":"1.10.68","file":"LUCID.Setup.1.10.68.exe","url":"https://example.test/x.exe","tag":"lucid-desktop-v1.10.68"}' > "$st/good.json"
  printf '{"product":"lucid","os":"windows","version":"1.10.68","url":"https://example.test/x.exe"}' > "$st/nofile.json"
  printf 'not json at all' > "$st/broken.json"
  printf '#!/bin/sh\necho "HTTP/1.1 200 OK"\necho "content-length: 0"\n' > "$st/head-zero.sh"
  printf '#!/bin/sh\necho "HTTP/1.1 200 OK"\necho "content-length: 1048576"\n' > "$st/head-ok.sh"
  printf '#!/bin/sh\necho "HTTP/1.1 404 Not Found"\n' > "$st/head-404.sh"
  chmod +x "$st"/head-*.sh

  out=$(FETCH="cat" bash "$0" --doc "$st/good.json" --head "bash $st/head-ok.sh" 2>&1); rc=$?
  [ "$rc" = 0 ] && echo "PASS self-test: a row naming a version, a file and an asset that answers passes" || { bad=$((bad+1)); echo "SELF-TEST FAIL: the good row gave rc=$rc: $out"; }

  out=$(FETCH="cat" bash "$0" --doc "$st/nofile.json" --head "bash $st/head-ok.sh" 2>&1); rc=$?
  [ "$rc" = 1 ] && printf '%s' "$out" | grep -q 'names no file' && echo "PASS self-test: a row with no file is refused and says which field is missing" || { bad=$((bad+1)); echo "SELF-TEST FAIL: the no-file row gave rc=$rc: $out"; }

  out=$(FETCH="cat" bash "$0" --doc "$st/broken.json" --head "bash $st/head-ok.sh" 2>&1); rc=$?
  [ "$rc" = 3 ] && echo "PASS self-test: a document that does not parse is COULD-NOT-RUN, never a pass" || { bad=$((bad+1)); echo "SELF-TEST FAIL: the broken document gave rc=$rc: $out"; }

  out=$(FETCH="cat" bash "$0" --doc "$st/good.json" --head "bash $st/head-404.sh" 2>&1); rc=$?
  [ "$rc" = 1 ] && printf '%s' "$out" | grep -q 'answered 404' && echo "PASS self-test: an asset that does not answer is refused and names the status" || { bad=$((bad+1)); echo "SELF-TEST FAIL: the 404 asset gave rc=$rc: $out"; }

  out=$(FETCH="cat" bash "$0" --doc "$st/good.json" --head "bash $st/head-zero.sh" 2>&1); rc=$?
  [ "$rc" = 1 ] && printf '%s' "$out" | grep -q 'zero bytes' && echo "PASS self-test: a zero-byte asset is refused - a name is not an artifact" || { bad=$((bad+1)); echo "SELF-TEST FAIL: the zero-byte asset gave rc=$rc: $out"; }

  out=$(FETCH="cat $st/does-not-exist" bash "$0" --doc x --head "bash $st/head-ok.sh" 2>&1); rc=$?
  [ "$rc" = 3 ] && echo "PASS self-test: a document that cannot be read is COULD-NOT-RUN" || { bad=$((bad+1)); echo "SELF-TEST FAIL: the unreadable document gave rc=$rc: $out"; }

  rm -rf "$st"
  if [ $bad -eq 0 ]; then
    echo "SELF-TEST PASS: 6 cases - a complete row passes, a row missing a field refuses and names it, an unparseable document and an unreadable one are COULD-NOT-RUN, an asset that answers 404 refuses, and a zero-byte asset refuses"
    return 0
  fi
  echo "SELF-TEST FAIL: $bad case(s)"; return 1
}

case "${1:-}" in
  --self-test) self_test;;
  *) main "$@";;
esac
