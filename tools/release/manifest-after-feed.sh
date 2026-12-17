#!/usr/bin/env bash
# Refuse a release whose updater manifest names a version the feed cannot serve yet, or names an artifact
# nothing measures.
#
# Why this exists: on 2026-12-17 the DATUM page deploy compared 95 version documents against the feed and
# seven disagreed - five EON rows and two LUCID rows where the published updater manifest named a new
# version while the feed still resolved the previous one. Two releases announced a version they could not
# serve, and the sequence that produced them allows it: the manifest is written with the release, and the
# feed row that resolves it is written later, by a different job. A lane that is cancelled or fails in
# between leaves a manifest advertising bytes no client can fetch.
#
# usage:
#   manifest-after-feed.sh --assets DIR --product SLUG --version V --feed-file JSON
#   manifest-after-feed.sh --assets DIR --product SLUG --version V --feed-url URL
#   manifest-after-feed.sh --self-test
#
# exit: 0 the manifest and the feed agree and every artifact it names has a digest;
#       1 the manifest is ahead of the feed, or names an artifact with no digest;
#       3 the feed could not be read, so whether they agree was not measured;
#       4 the assets carry no updater manifest, so there is nothing to order.
set -uo pipefail

feed_version_from_file() {
  # .products[<slug>].version, and nothing inferred: a feed this cannot read is exit 3, not a guess.
  python3 - "$1" "$2" <<'PY'
import json, sys
path, slug = sys.argv[1], sys.argv[2]
try:
    doc = json.load(open(path))
except Exception as e:
    print('COULD-NOT-RUN: %s is not JSON (%s), so the version it resolves for %s was not measured' % (path, e, slug))
    sys.exit(3)
row = (doc.get('products') or {}).get(slug)
if not isinstance(row, dict) or not row.get('version'):
    print('COULD-NOT-RUN: %s has no products.%s.version, so the feed row for %s was not measured' % (path, slug, slug))
    sys.exit(3)
print(row['version'])
PY
}

feed_version_from_url() {
  local url="$1" slug="$2" tmp
  tmp=$(mktemp) || { echo "COULD-NOT-RUN: no temp file"; return 3; }
  if ! curl -fsSL --max-time 30 "$url" -o "$tmp" 2>/dev/null; then
    echo "COULD-NOT-RUN: $url could not be read, so the feed row for $slug was not measured"
    rm -f "$tmp"; return 3
  fi
  feed_version_from_file "$tmp" "$slug"; local rc=$?
  rm -f "$tmp"; return $rc
}

main() {
  local assets='' product='' version='' feed_file='' feed_url=''
  while [ $# -gt 0 ]; do
    case "$1" in
      --assets) assets="${2:-}"; shift 2;;
      --product) product="${2:-}"; shift 2;;
      --version) version="${2:-}"; shift 2;;
      --feed-file) feed_file="${2:-}"; shift 2;;
      --feed-url) feed_url="${2:-}"; shift 2;;
      *) echo "usage: manifest-after-feed.sh --assets DIR --product SLUG --version V (--feed-file JSON | --feed-url URL)"; return 1;;
    esac
  done
  [ -n "$assets" ] && [ -n "$product" ] && [ -n "$version" ] || {
    echo "usage: manifest-after-feed.sh --assets DIR --product SLUG --version V (--feed-file JSON | --feed-url URL)"; return 1; }
  [ -d "$assets" ] || { echo "COULD-NOT-RUN: $assets is not a directory, so no manifest was read"; return 3; }

  local manifests
  manifests=$(ls "$assets"/latest*.yml 2>/dev/null || true)
  if [ -z "$manifests" ]; then
    echo "NOT-APPLICABLE: $assets carries no latest*.yml, so this lane publishes no updater manifest"
    return 4
  fi

  # 1. The manifest's own version, and the artifacts it names.
  local named
  named=$(python3 - "$manifests" <<'PY'
import sys, glob, re
for p in sorted(glob.glob(sys.argv[1]) if any(c in sys.argv[1] for c in '*?[') else [sys.argv[1]]):
    for line in open(p, errors='replace'):
        m = re.match(r'^\s*version:\s*(\S+)\s*$', line)
        if m:
            print('version %s' % m.group(1))
        m = re.match(r'^\s*-\s*url:\s*(\S+)\s*$', line)
        if m:
            print('url %s' % m.group(1))
PY
)
  local manifest_versions
  manifest_versions=$(printf '%s\n' "$named" | awk '$1=="version"{print $2}' | sort -u)
  if [ -z "$manifest_versions" ]; then
    echo "COULD-NOT-RUN: no version: line in $manifests, so what it names was not measured"
    return 3
  fi

  local rc=0
  # 2. The feed must already resolve every version the manifest names. This is the ordering, and it is
  #    the whole point: a manifest is a promise about bytes a client will fetch by version.
  local feed_v
  if [ -n "$feed_file" ]; then feed_v=$(feed_version_from_file "$feed_file" "$product"); rc=$?
  elif [ -n "$feed_url" ]; then feed_v=$(feed_version_from_url "$feed_url" "$product"); rc=$?
  else echo "usage: one of --feed-file or --feed-url"; return 1; fi
  if [ $rc -ne 0 ]; then printf '%s\n' "$feed_v"; return $rc; fi

  local v
  for v in $manifest_versions; do
    if [ "$v" != "$feed_v" ]; then
      echo "REFUSED: the updater manifest in $assets names version $v and the feed for $product still resolves $feed_v."
      echo "  A manifest published before its feed row announces a version no client can fetch. This is the"
      echo "  EON windows case of 2026-12-17: the manifest said 1.12.24 while the feed row still served 1.12.23,"
      echo "  and the page deploy's document check caught it seven documents later."
      echo "  Fix: land the feed row for $v first, then publish the manifest. Do not publish the manifest and"
      echo "  repair the feed afterwards - a release that is cancelled in between leaves the promise standing."
      rc=1
    fi
  done

  # 3. Every artifact the manifest names has a digest beside it, because a client that cannot verify what it
  #    downloaded is being asked to trust a filename.
  local u
  for u in $(printf '%s\n' "$named" | awk '$1=="url"{print $2}'); do
    if [ ! -f "$assets/$u" ]; then
      echo "REFUSED: the manifest names $u and $assets does not contain it, so nothing measures those bytes."
      rc=1
    elif [ ! -f "$assets/$u.sha256" ] && [ ! -f "$assets/$u.sha512" ]; then
      echo "REFUSED: the manifest names $u and no $u.sha256 or $u.sha512 sits beside it."
      echo "  An artifact with no digest naming it is an artifact a client cannot check."
      rc=1
    fi
  done
  [ $rc -eq 0 ] && echo "the manifest and the feed agree: $product $feed_v, every named artifact carries a digest"
  return $rc
}

self_test() {
  local bad=0 st out rc
  st=$(mktemp -d) || { echo "SELF-TEST: no temp dir"; return 3; }

  # 1. THE EON WINDOWS CASE, 2026-12-17: the manifest names 1.12.24, the feed still resolves 1.12.23.
  mkdir -p "$st/eon"
  cat > "$st/eon/latest.yml" <<'YML'
version: 1.12.24
files:
  - url: EON-Setup-1.12.24.exe
    sha512: abc
path: EON-Setup-1.12.24.exe
YML
  : > "$st/eon/EON-Setup-1.12.24.exe"
  : > "$st/eon/EON-Setup-1.12.24.exe.sha256"
  printf '{"products":{"eon":{"version":"1.12.23"}}}' > "$st/feed-old.json"
  out=$(bash "$0" --assets "$st/eon" --product eon --version 1.12.24 --feed-file "$st/feed-old.json" 2>&1); rc=$?
  if [ "$rc" = 1 ] && printf '%s' "$out" | grep -q 'still resolves 1.12.23' && printf '%s' "$out" | grep -q 'names version 1.12.24'; then
    echo "PASS self-test: a manifest ahead of the feed is refused, and the refusal names both versions"
  else bad=$((bad+1)); echo "SELF-TEST FAIL: the EON case gave rc=$rc and said: $out"; fi

  # 2. The same assets against a feed that resolves the manifest's version: not refused.
  printf '{"products":{"eon":{"version":"1.12.24"}}}' > "$st/feed-new.json"
  out=$(bash "$0" --assets "$st/eon" --product eon --version 1.12.24 --feed-file "$st/feed-new.json" 2>&1); rc=$?
  if [ "$rc" = 0 ]; then echo "PASS self-test: a manifest the feed already resolves passes"
  else bad=$((bad+1)); echo "SELF-TEST FAIL: a matching feed gave rc=$rc: $out"; fi

  # 3. An artifact with no digest beside it is refused even when the feed agrees.
  rm -f "$st/eon/EON-Setup-1.12.24.exe.sha256"
  out=$(bash "$0" --assets "$st/eon" --product eon --version 1.12.24 --feed-file "$st/feed-new.json" 2>&1); rc=$?
  if [ "$rc" = 1 ] && printf '%s' "$out" | grep -q 'no .*\.sha256'; then
    echo "PASS self-test: an artifact with no digest naming it is refused"
  else bad=$((bad+1)); echo "SELF-TEST FAIL: a digest-less artifact gave rc=$rc: $out"; fi

  # 4. No updater manifest in the assets: not applicable, not a pass.
  mkdir -p "$st/nomanifest"
  out=$(bash "$0" --assets "$st/nomanifest" --product eon --version 1.0.0 --feed-file "$st/feed-new.json" 2>&1); rc=$?
  if [ "$rc" = 4 ]; then echo "PASS self-test: assets with no updater manifest are NOT-APPLICABLE (4), not a pass"
  else bad=$((bad+1)); echo "SELF-TEST FAIL: no manifest gave rc=$rc, wanted 4: $out"; fi

  # 5. A feed that cannot be read is COULD-NOT-RUN (3), never a pass and never a refusal.
  out=$(bash "$0" --assets "$st/eon" --product eon --version 1.12.24 --feed-file "$st/does-not-exist.json" 2>&1); rc=$?
  if [ "$rc" = 3 ] && printf '%s' "$out" | grep -q 'COULD-NOT-RUN'; then
    echo "PASS self-test: an unreadable feed is COULD-NOT-RUN and says so"
  else bad=$((bad+1)); echo "SELF-TEST FAIL: an unreadable feed gave rc=$rc: $out"; fi

  # 6. A feed that does not describe this product is COULD-NOT-RUN too, not "agrees".
  printf '{"products":{"other":{"version":"9.9.9"}}}' > "$st/feed-other.json"
  out=$(bash "$0" --assets "$st/eon" --product eon --version 1.12.24 --feed-file "$st/feed-other.json" 2>&1); rc=$?
  if [ "$rc" = 3 ]; then echo "PASS self-test: a feed with no row for this product is COULD-NOT-RUN"
  else bad=$((bad+1)); echo "SELF-TEST FAIL: a feed with no row gave rc=$rc: $out"; fi

  rm -rf "$st"
  if [ $bad -eq 0 ]; then
    echo "SELF-TEST PASS: 6 cases - the EON windows case refuses and names both versions, a matching feed passes, a digest-less artifact refuses, no manifest is NOT-APPLICABLE, an unreadable feed and a missing row are COULD-NOT-RUN"
    return 0
  fi
  echo "SELF-TEST FAIL: $bad case(s)"; return 1
}

case "${1:-}" in
  --self-test) self_test;;
  *) main "$@";;
esac
