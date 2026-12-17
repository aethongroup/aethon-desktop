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
  local assets='' product='' version='' feed_file='' feed_url='' readback=0 retries=6 sleep_s=20
  while [ $# -gt 0 ]; do
    case "$1" in
      --assets) assets="${2:-}"; shift 2;;
      --product) product="${2:-}"; shift 2;;
      --version) version="${2:-}"; shift 2;;
      --feed-file) feed_file="${2:-}"; shift 2;;
      --feed-url) feed_url="${2:-}"; shift 2;;
      --feed-readback) readback=1; shift;;
      --retries) retries="${2:-6}"; shift 2;;
      --retry-sleep) sleep_s="${2:-20}"; shift 2;;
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
  # THE READBACK PATH: ask the repository's own instrument, once per OS the manifest covers, rather than
  # parsing a second schema here. feed-readback.mjs answers "does the feed resolve this version for this
  # product and OS" with 0 yes, 1 a different version, 3 could not measure, 4 behind. Its 3 is retried,
  # because a feed that is briefly unreachable should not stop a release - and then refused, because a feed
  # that is still unreachable at the moment of publishing is exactly when a version must not go out. Its 4
  # is the ordering defect this gate exists for, and it is refused in words that say BEHIND.
  if [ "$readback" = 1 ]; then
    local os_list='' f base u
    for f in $manifests; do
      base=$(basename "$f")
      case "$base" in
        latest.yml) os_list="$os_list windows";;
        latest-mac.yml) os_list="$os_list mac";;
        latest-linux.yml) os_list="$os_list linux";;
      esac
    done
    [ -n "$os_list" ] || { echo "COULD-NOT-RUN: $manifests names no OS this gate recognises (latest.yml, latest-mac.yml, latest-linux.yml)"; return 3; }
    local os attempt out3
    for os in $os_list; do
      for v in $manifest_versions; do
        attempt=0
        while : ; do
          attempt=$((attempt+1))
          out3=$(${READBACK:-node tools/release/feed-readback.mjs} --product "$product" --os "$os" --version "$v" 2>&1); rc=$?
          case "$rc" in
            0) break;;
            4) echo "REFUSED: BEHIND - the manifest in $assets names $v for $product/$os and the feed still resolves an older version."
               printf '%s\n' "$out3" | tail -3
               echo "  A manifest published before its feed row announces a version no client can fetch. Land the feed"
               echo "  row first, then publish the manifest. (This is not this script's own 4: 4 here means the assets"
               echo "  carry no manifest at all, which is NOT-APPLICABLE and is a pass.)"
               rc=1; break;;
            3) if [ "$attempt" -gt "$retries" ]; then
                 echo "COULD-NOT-RUN: the feed could not be read for $product/$os after $retries retries, so whether it"
                 echo "  resolves $v was not measured. Refusing: a release published on an unread feed is the case this"
                 printf '%s\n' "$out3" | tail -3
                 rc=3; break
               fi
               sleep "$sleep_s";;
            *) echo "REFUSED: the feed answered for $product/$os with a different version than $v."
               printf '%s\n' "$out3" | tail -3
               rc=1; break;;
          esac
        done
        [ $rc -eq 0 ] || break
      done
      [ $rc -eq 0 ] || break
    done
    if [ $rc -eq 0 ]; then
      for u in $(printf '%s\n' "$named" | awk '$1=="url"{print $2}'); do
        if [ ! -f "$assets/$u" ]; then
          echo "REFUSED: the manifest names $u and $assets does not contain it, so nothing measures those bytes."; rc=1
        elif [ ! -f "$assets/$u.sha256" ] && [ ! -f "$assets/$u.sha512" ]; then
          echo "REFUSED: the manifest names $u and no $u.sha256 or $u.sha512 sits beside it."; rc=1
        fi
      done
    fi
    [ $rc -eq 0 ] && echo "the manifest and the feed agree for $product ($(echo $os_list)), and every named artifact carries a digest"
    return $rc
  fi

  local feed_v
  if [ -n "$feed_file" ]; then feed_v=$(feed_version_from_file "$feed_file" "$product"); rc=$?
  elif [ -n "$feed_url" ]; then feed_v=$(feed_version_from_url "$feed_url" "$product"); rc=$?
  else echo "usage: one of --feed-file or --feed-url"; return 1; fi
  if [ $rc -ne 0 ]; then printf '%s\n' "$feed_v"; return $rc; fi

  local v
  for v in $manifest_versions; do
    if [ "$v" != "$feed_v" ]; then
      echo "REFUSED: the updater manifest in $assets names version $v and the feed for $product resolves $feed_v."
      echo "  Two readings, and this path cannot tell them apart from a document: either the manifest is AHEAD of"
      echo "  its feed row - the ordering this gate exists for, the EON windows case of 2026-12-17, where the"
      echo "  manifest said 1.12.24 while the feed served 1.12.23 - or it names an OLDER version than the feed"
      echo "  serves, which is a downgrade nobody asked for. Both are refused; the readback path says which."
      echo "  Fix for the first: land the feed row for $v first, then publish the manifest, because a release"
      echo "  cancelled in between leaves the promise standing."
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
  if [ "$rc" = 1 ] && printf '%s' "$out" | grep -q 'resolves 1.12.23' && printf '%s' "$out" | grep -q 'names version 1.12.24'; then
    echo "PASS self-test: a manifest ahead of the feed is refused, and the refusal names both versions"
  else bad=$((bad+1)); echo "SELF-TEST FAIL: the EON case gave rc=$rc and said: $out"; fi

  # 2. The same assets against a feed that resolves the manifest's version: not refused.
  printf '{"products":{"eon":{"version":"1.12.24"}}}' > "$st/feed-new.json"
  out=$(bash "$0" --assets "$st/eon" --product eon --version 1.12.24 --feed-file "$st/feed-new.json" 2>&1); rc=$?
  if [ "$rc" = 0 ]; then echo "PASS self-test: a manifest naming the version the feed already resolves passes - the second leg of one release"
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

  # 6b. A DOWNGRADE: the manifest names an older version than the feed serves. Refused, and the sentence
  # does not pretend to know which direction it is - the readback path knows, this one does not.
  printf 'version: 1.12.23\nfiles:\n  - url: EON-Setup-1.12.24.exe\n    sha512: abc\n' > "$st/eon/latest.yml"
  out=$(bash "$0" --assets "$st/eon" --product eon --version 1.12.23 --feed-file "$st/feed-new.json" 2>&1); rc=$?
  if [ "$rc" = 1 ] && printf '%s' "$out" | grep -q 'names version 1.12.23' && printf '%s' "$out" | grep -q 'downgrade nobody asked for'; then
    echo "PASS self-test: a manifest naming an older version than the feed serves is refused as a possible downgrade"
  else bad=$((bad+1)); echo "SELF-TEST FAIL: the downgrade case gave rc=$rc: $out"; fi
  cat > "$st/eon/latest.yml" <<'YML'
version: 1.12.24
files:
  - url: EON-Setup-1.12.24.exe
    sha512: abc
YML

  # 7-9. THE READBACK PATH. These three are the ones the wiring depends on, so they are proved here rather
  # than in a lane: behind is refused in words, a briefly blind feed is retried and then passes, and a feed
  # that stays blind is refused rather than skipped.
  printf '#!/bin/sh\nexit 4\n' > "$st/rb-behind.sh"
  printf '#!/bin/sh\nif [ -f %s/rb-count ]; then exit 0; fi\n: > %s/rb-count\nexit 3\n' "$st" "$st" > "$st/rb-flaky.sh"
  printf '#!/bin/sh\nexit 3\n' > "$st/rb-blind.sh"
  chmod +x "$st/rb-behind.sh" "$st/rb-flaky.sh" "$st/rb-blind.sh"
  mkdir -p "$st/full"
  cp "$st/eon/latest.yml" "$st/full/" 2>/dev/null || true
  : > "$st/full/EON-Setup-1.12.24.exe"
  : > "$st/full/EON-Setup-1.12.24.exe.sha256"
  out=$(READBACK="bash $st/rb-behind.sh" bash "$0" --assets "$st/full" --product eon --version 1.12.24 --feed-readback --retries 1 --retry-sleep 0 2>&1); rc=$?
  if [ "$rc" = 1 ] && printf '%s' "$out" | grep -q 'REFUSED: BEHIND'; then
    echo "PASS self-test: a feed that resolves an older version refuses the publish, and says BEHIND in words"
  else bad=$((bad+1)); echo "SELF-TEST FAIL: the behind case gave rc=$rc: $out"; fi

  out=$(READBACK="bash $st/rb-flaky.sh" bash "$0" --assets "$st/full" --product eon --version 1.12.24 --feed-readback --retries 3 --retry-sleep 0 2>&1); rc=$?
  if [ "$rc" = 0 ]; then echo "PASS self-test: a feed that is blind once and then answers is retried, not refused"
  else bad=$((bad+1)); echo "SELF-TEST FAIL: the flaky feed gave rc=$rc: $out"; fi

  out=$(READBACK="bash $st/rb-blind.sh" bash "$0" --assets "$st/full" --product eon --version 1.12.24 --feed-readback --retries 2 --retry-sleep 0 2>&1); rc=$?
  if [ "$rc" = 3 ] && printf '%s' "$out" | grep -q 'COULD-NOT-RUN'; then
    echo "PASS self-test: a feed still unreadable after the retries is refused with COULD-NOT-RUN, not skipped"
  else bad=$((bad+1)); echo "SELF-TEST FAIL: the blind feed gave rc=$rc: $out"; fi

  rm -rf "$st"
  if [ $bad -eq 0 ]; then
    echo "SELF-TEST PASS: 10 cases - the EON windows case refuses and names both versions, a matching feed passes and a downgrade is refused as a downgrade, a digest-less artifact refuses, no manifest is NOT-APPLICABLE, an unreadable feed and a missing row are COULD-NOT-RUN, and on the readback path behind refuses in words, a blind feed is retried, and a feed still blind after the retries refuses"
    return 0
  fi
  echo "SELF-TEST FAIL: $bad case(s)"; return 1
}

case "${1:-}" in
  --self-test) self_test;;
  *) main "$@";;
esac
