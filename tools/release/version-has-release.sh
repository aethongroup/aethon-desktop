#!/usr/bin/env bash
# The version a site advertises must have a published build behind it.
#
# 9 December: lucid-web/version.json and the desk package moved to 1.9.99 while the only published
# Android release was lucid-android-v1.9.97. version.json is not part of the hashed tree, so the live
# build vfb7d905 carried both labels and the site advertised a version with no installable build
# behind it. The bytes were the same under both labels, so nobody was missing an app - the site was
# simply claiming a release that did not exist.
#
# A label may lag the app: a site that says 1.9.97 while 1.10.2 is out is old, and old is visible.
# A label may not run ahead: that is a claim about a release nobody can install, and it is invisible
# until someone looks.
#
# usage: version-has-release.sh --version 1.9.99 [--product lucid] [--repo owner/name]
# exit: 0 a published release carries this version / 1 the label is ahead of the payload / 3 could not look
set -u

VERSION=""; PRODUCT="lucid"; REPO="${GITHUB_REPOSITORY:-}"
while [ $# -gt 0 ]; do
  case "$1" in
    --version) VERSION="$2"; shift 2;;
    --product) PRODUCT="$2"; shift 2;;
    --repo) REPO="$2"; shift 2;;
    --selftest) SELFTEST=yes; shift;;
    *) echo "unknown argument: $1" >&2; exit 3;;
  esac
done

# Assert the tools this script cannot work without, before it reads anything out of them. Without this, a
# runner that has no gh gets an empty asset list back from a call whose failure 2>/dev/null swallows, and
# an empty list reads as "no published build at this version" - a verdict about a release produced by a
# tool that was never there. A missing tool is not a fact about the release.
command -v gh >/dev/null 2>&1 || { echo "version-has-release: gh is not on PATH, so nothing about the release was measured"; exit 3; }
command -v jq >/dev/null 2>&1 || { echo "version-has-release: jq is not on PATH, so nothing about the release was measured"; exit 3; }

TAG="${PRODUCT}-android-v${VERSION}"

# Which platforms carry a build at this version. Three separate facts, printed on every run whether the
# verdict is pass or refuse: a version with a payload and no APK is a real state, and the 9 December
# failure was a state nobody could see rather than a state nobody had.
#
# 10 December, main's ruling: a payload at the version IS a published build at that version - it is
# installable on desktop, web and android from the same bytes - so it satisfies "the site must not
# advertise a version nobody can install". The Android release is no longer required, but its absence is
# named out loud on every run, and the line changes by itself when the APK lands.
payload_version() { # repo tag -> prints the version its manifest names, or nothing
  local repo="$1" tag="$2" mfst
  mfst=$(gh api "repos/$repo/releases/tags/$tag" --jq '[.assets[]|select(.name|endswith("-payload-manifest.json"))|.url][0] // empty' 2>/dev/null)
  [ -n "$mfst" ] || return 0
  gh api -H 'Accept: application/octet-stream' "$mfst" 2>/dev/null | jq -r '.version // empty' 2>/dev/null
}

judge() { # version tag repo product
  local version="$1" tag="$2" repo="$3" product="$4" list
  if [ -z "$version" ]; then
    echo "COULD NOT LOOK: no version was given, so nothing was compared"
    return 3
  fi
  # gh release list has no --json field for assets, and whether an APK is attached is half the fact:
  # a published release with no asset is a tag, not a build. The API returns both in one page.
  if ! list=$(gh api --paginate "repos/$repo/releases?per_page=100" 2>&1); then
    echo "COULD NOT LOOK: the release list could not be read ($(printf '%s' "$list" | head -1)), so whether $tag is published was not measured"
    return 3
  fi
  if ! printf '%s' "$list" | jq -e . >/dev/null 2>&1; then
    echo "COULD NOT LOOK: the release list did not come back as JSON, so whether $tag is published was not measured"
    return 3
  fi
  local published draft latest
  published=$(printf '%s' "$list" | jq -r --arg t "$tag" '[.[]|select(.tag_name==$t)|select(.draft==false)|select([.assets[].name]|map(select(endswith(".apk")))|length>0)]|length')
  draft=$(printf '%s' "$list" | jq -r --arg t "$tag" '[.[]|select(.tag_name==$t)]|length')
  # Scoped to this product, and version-sorted: 1.10.2 is newer than 1.9.97 and a plain sort says otherwise.
  # The product's release tags are spelled two ways in this repository - lucid-payload-v883 and
  # lucide-payload-v883 both exist, because the payload lane's tag prefix drifted at v880 and nothing read
  # the tags back. A pattern that accepts one spelling silently measures only the releases it can see: on
  # 11 December this check refused a web deploy because a payload at 1.10.10 was invisible to it, while
  # lucide-payload-v883 sat published with a manifest naming 1.10.10. Both spellings are read, and the
  # selftest carries a fixture for each so a pattern that can only see one of them goes red.
  latest=$(printf '%s' "$list" | jq -r --arg p "^${product}e?-android-v[0-9]" '[.[]|select(.draft==false)|select(.tag_name|test($p))|.tag_name]|.[]' | sort -V | tail -1); latest=${latest:-none}

  # Windows: the desktop release for this version, if one is published.
  local win
  win=$(printf '%s' "$list" | jq -r --arg t "${product}-desktop-v${version}" '[.[]|select(.tag_name==$t)|select(.draft==false)]|length')

  # Payload: walk the newest published payload releases and read each manifest's version. Bounded, so a
  # repository with a hundred payloads does not cost a hundred downloads to answer one question.
  local pl_tags pl_ver="" t
  # Membership, not recency. The question is whether ANY published payload carries this version, and an
  # ordering answers a different question badly: this walk used to take the five newest by publish time,
  # which is a lookup by recency standing in for a lookup by identity, and it read five payloads to answer
  # one. Order does not enter into it, so nothing here sorts.
  #
  # The pattern is `-payload-v`, not `-payload-v[0-9]`. A payload tag's suffix is not always a counter:
  # forge-payload-vab8b440-aa674720 starts with a letter and was invisible to the old pattern, so FORGE's
  # payloads were never walked at all and a version FORGE had shipped read as having no build behind it.
  local pl_total
  pl_tags=$(printf '%s' "$list" | jq -r --arg p "^${product}e?-payload-v" '[.[]|select(.draft==false)|select(.tag_name|test($p))]|.[]|.tag_name')
  pl_total=$(printf '%s' "$pl_tags" | grep -c . || true)
  # Bounded so a repository with a hundred payloads does not cost a hundred downloads to answer one
  # question, and when the bound bites it says so instead of answering "no".
  if [ "${pl_total:-0}" -gt 60 ]; then
    echo "COULD NOT LOOK: $product has $pl_total published payload releases and this walks at most 60, so whether one carries $version was not measured"
    return 3
  fi
  for t in $pl_tags; do
    pl_ver=$(payload_version "$repo" "$t")
    if [ "$pl_ver" = "$version" ]; then break; fi
    pl_ver=""
  done

  local pl_word and_word win_word
  pl_word=$([ -n "$pl_ver" ] && echo yes || echo no)
  and_word=$([ "$published" -gt 0 ] && echo yes || echo no)
  win_word=$([ "${win:-0}" -gt 0 ] && echo yes || echo no)
  echo "version $version: payload $pl_word, android $and_word, windows $win_word"

  if [ "$published" -gt 0 ]; then
    echo "PASS: $tag is published with an APK, so the version $version has a build behind it"
    return 0
  fi
  if [ -n "$pl_ver" ]; then
    echo "PASS: a payload is published carrying version $version, so the version has a build behind it on the platforms that payload serves; the Android release for it does not exist yet, and the line above says so"
    return 0
  fi
  if [ "$draft" -gt 0 ]; then
    echo "FAIL: $tag exists only as a draft, so $version is advertised with nothing installable behind it. The newest published Android release is $latest. Publish a build at $version, or move the label back to a version that has one."
  else
    echo "FAIL: there is no $tag and no published payload carries version $version, so $version is advertised with nothing installable behind it. The newest published Android release is $latest. Publish a build at $version, or move the label back to a version that has one."
  fi
  return 1
}

if [ "${SELFTEST:-no}" = yes ]; then
  failed=0
  STUB=$(mktemp -d)
  # The stub answers three different questions, and the check now asks all three: the release list, the
  # assets of one release, and the bytes of a manifest. A stub that answered one JSON to everything would
  # have made the payload path look empty and passed for the wrong reason.
  mkstub() { # list-json manifest-json assets-json
    printf '%s' "$1" > "$STUB/list.json"
    printf '%s' "$2" > "$STUB/manifest.json"
    printf '%s' "$3" > "$STUB/assets.json"
    cat > "$STUB/gh" <<EOF
#!/usr/bin/env bash
case "\$*" in
  *releases/tags/*) cat "$STUB/assets.json" ;;
  *octet-stream*) cat "$STUB/manifest.json" ;;
  *) cat "$STUB/list.json" ;;
esac
EOF
  chmod +x "$STUB/gh"; }
  run() { PATH="$STUB:$PATH" judge "$1" "$2" "$3" lucid >/tmp/vhr.out 2>&1; echo $?; }
  runp() { PATH="$STUB:$PATH" judge "$1" "$2" "$3" "$4" >/tmp/vhr.out 2>&1; echo $?; }

  mkstub '[{"tag_name":"lucid-android-v1.9.97","draft":false,"assets":[{"name":"LUCID-1.9.97-release.apk"}]},{"tag_name":"lucid-android-v1.9.99","draft":true,"assets":[{"name":"LUCID-1.9.99-release.apk"}]}]' '' ''
  rc=$(run 1.9.97 lucid-android-v1.9.97 x/y); [ "$rc" = 0 ] || { echo "FAIL a published release with an APK is a pass -> $rc $(cat /tmp/vhr.out)"; failed=$((failed+1)); }
  rc=$(run 1.9.99 lucid-android-v1.9.99 x/y); [ "$rc" = 1 ] || { echo "FAIL a draft-only release is not a pass -> $rc $(cat /tmp/vhr.out)"; failed=$((failed+1)); }
  grep -q 'newest published Android release is lucid-android-v1.9.97' /tmp/vhr.out || { echo "FAIL the refusal names the newest published release"; failed=$((failed+1)); }
  rc=$(run 1.8.1 lucid-android-v1.8.1 x/y); [ "$rc" = 1 ] || { echo "FAIL a version with no release at all is a refusal -> $rc"; failed=$((failed+1)); }
  mkstub '[{"tag_name":"lucid-android-v1.9.97","draft":false,"assets":[{"name":"LUCID-1.9.97-release.apk"}]},{"tag_name":"lucid-android-v1.10.2","draft":false,"assets":[{"name":"LUCID-1.10.2-release.apk"}]},{"tag_name":"stash-android-v9.9.9","draft":false,"assets":[{"name":"stash.apk"}]}]' '' ''
  rc=$(run 1.9.99 lucid-android-v1.9.99 x/y); [ "$rc" = 1 ] || { echo "FAIL the draft-only case still refuses with more releases present -> $rc"; failed=$((failed+1)); }
  grep -q 'newest published Android release is lucid-android-v1.10.2\.' /tmp/vhr.out || { echo "FAIL the newest published release is scoped to lucid and version-sorted (got: $(tail -1 /tmp/vhr.out))"; failed=$((failed+1)); }
  mkstub '[{"tag_name":"lucid-android-v1.9.97","draft":false,"assets":[{"name":"LUCID-1.9.97-release.apk.sha256"}]}]' '' ''
  rc=$(run 1.9.97 lucid-android-v1.9.97 x/y); [ "$rc" = 1 ] || { echo "FAIL a published release with no APK asset is a refusal -> $rc"; failed=$((failed+1)); }
  printf '#!/usr/bin/env bash\necho "gh: not authenticated" >&2\nexit 4\n' > "$STUB/gh"; chmod +x "$STUB/gh"
  rc=$(run 1.9.97 lucid-android-v1.9.97 x/y); [ "$rc" = 3 ] || { echo "FAIL an unreadable release list is COULD-NOT-LOOK -> $rc"; failed=$((failed+1)); }
  # 10 December: a payload at the version is a published build at that version (main's ruling), and the
  # per-platform line is printed either way so the missing APK is a stated fact rather than silence.
  # The fixture is the tag this repository actually publishes, not the tag the pattern happens to expect.
  # It was written as lucid-payload-v883 - a spelling that no longer exists - so the check was proven
  # against a release list it could never see, and it refused a deploy on 11 December while
  # lucide-payload-v883 sat published with 1.10.10 in its manifest. Both spellings are cases now.
  mkstub '[{"tag_name":"lucide-payload-v883","draft":false,"assets":[{"name":"lucid-payload-manifest.json","url":"https://api/x"},{"name":"lucide-payload-v883-desktop.tar.gz"}]},{"tag_name":"lucid-android-v1.10.7","draft":false,"assets":[{"name":"LUCID-1.10.7-release.apk"}]}]' '{"version":"1.10.10","product":"lucid"}' '[{"name":"lucid-payload-manifest.json","url":"https://api/x"}]'
  rc=$(run 1.10.10 lucid-android-v1.10.10 x/y); [ "$rc" = 0 ] || { echo "FAIL a payload carrying the version is a pass -> $rc $(cat /tmp/vhr.out)"; failed=$((failed+1)); }
  # and the older spelling still reads, so fixing the drift did not trade one blind spot for another
  mkstub '[{"tag_name":"lucid-payload-v883","draft":false,"assets":[{"name":"lucid-payload-manifest.json","url":"https://api/x"}]}]' '{"version":"1.10.10","product":"lucid"}' '[{"name":"lucid-payload-manifest.json","url":"https://api/x"}]'
  rc=$(run 1.10.10 lucid-android-v1.10.10 x/y); [ "$rc" = 0 ] || { echo "FAIL the older lucid-payload-v tag spelling is still read -> $rc $(cat /tmp/vhr.out)"; failed=$((failed+1)); }
  # Both families in one list, with the newer build under the newer spelling: a version sort over the tag
  # text reads the old family last and misses it. The publish time decides.
  mkstub '[{"tag_name":"lucid-payload-v789","draft":false,"published_at":"2026-12-09T10:00:00Z","assets":[{"name":"lucid-payload-manifest.json","url":"https://api/x"}]},{"tag_name":"lucide-payload-v883","draft":false,"published_at":"2026-12-10T16:00:00Z","assets":[{"name":"lucid-payload-manifest.json","url":"https://api/x"}]}]' '{"version":"1.10.10","product":"lucid"}' '[{"name":"lucid-payload-manifest.json","url":"https://api/x"}]'
  rc=$(run 1.10.10 lucid-android-v1.10.10 x/y); [ "$rc" = 0 ] || { echo "FAIL with both tag families present the newest published payload is read -> $rc $(cat /tmp/vhr.out)"; failed=$((failed+1)); }
  grep -q 'version 1.10.10: payload yes, android no, windows no' /tmp/vhr.out || { echo "FAIL the pass names which platforms have a build and which do not (got: $(grep '^version' /tmp/vhr.out))"; failed=$((failed+1)); }
  # A payload tag whose suffix is a commit, not a counter. The pattern used to require a digit straight
  # after the v, so forge-payload-vab8b440-aa674720 was invisible to it and a version FORGE had shipped
  # read as having no build behind it at all.
  mkstub '[{"tag_name":"forge-payload-vab8b440-aa674720","draft":false,"assets":[{"name":"forge-payload-manifest.json","url":"https://api/x"}]}]' '{"version":"1.0.27","product":"forge"}' '[{"name":"forge-payload-manifest.json","url":"https://api/x"}]'
  rc=$(runp 1.0.27 forge-desktop-v1.0.27 x/y forge); [ "$rc" = 0 ] || { echo "FAIL a payload tag with a commit suffix is read -> $rc $(cat /tmp/vhr.out)"; failed=$((failed+1)); }
  # Order is not part of the question. Seven published payloads, and the one carrying the version is the
  # oldest by publish time: the walk used to take the five newest, so this version read as absent.
  cat > "$STUB/gh" <<EOF
#!/usr/bin/env bash
case "\$*" in
  # The manifest belongs to the tag that was asked for, so the stub has to remember which one: a stub that
  # answers the same version to every tag cannot tell a walk that finds the oldest match from one that
  # stops at the five newest.
  *octet-stream*) if grep -q v100 "$STUB/last" 2>/dev/null; then printf '{"version":"1.10.10"}'; else printf '{"version":"1.9.0"}'; fi ;;
  *releases/tags/*) printf '%s' "\$*" > "$STUB/last"; printf '%s' '[{"name":"lucid-payload-manifest.json","url":"https://api/x"}]' ;;
  *) printf '%s' '[{"tag_name":"lucid-payload-v100","draft":false,"published_at":"2026-12-01T00:00:00Z","assets":[{"name":"lucid-payload-manifest.json","url":"https://api/x"}]},{"tag_name":"lucid-payload-v101","draft":false,"published_at":"2026-12-02T00:00:00Z","assets":[{"name":"lucid-payload-manifest.json","url":"https://api/x"}]},{"tag_name":"lucid-payload-v102","draft":false,"published_at":"2026-12-03T00:00:00Z","assets":[{"name":"lucid-payload-manifest.json","url":"https://api/x"}]},{"tag_name":"lucid-payload-v103","draft":false,"published_at":"2026-12-04T00:00:00Z","assets":[{"name":"lucid-payload-manifest.json","url":"https://api/x"}]},{"tag_name":"lucid-payload-v104","draft":false,"published_at":"2026-12-05T00:00:00Z","assets":[{"name":"lucid-payload-manifest.json","url":"https://api/x"}]},{"tag_name":"lucid-payload-v105","draft":false,"published_at":"2026-12-06T00:00:00Z","assets":[{"name":"lucid-payload-manifest.json","url":"https://api/x"}]},{"tag_name":"lucid-payload-v106","draft":false,"published_at":"2026-12-07T00:00:00Z","assets":[{"name":"lucid-payload-manifest.json","url":"https://api/x"}]}]' ;;
esac
EOF
  chmod +x "$STUB/gh"
  rc=$(run 1.10.10 lucid-android-v1.10.10 x/y); [ "$rc" = 0 ] || { echo "FAIL a payload carrying the version is found however old it is -> $rc $(cat /tmp/vhr.out)"; failed=$((failed+1)); }
  mkstub '[{"tag_name":"lucid-payload-v882","draft":false,"assets":[{"name":"lucid-payload-manifest.json","url":"https://api/x"}]}]' '{"version":"1.10.9","product":"lucid"}' '[{"name":"lucid-payload-manifest.json","url":"https://api/x"}]'
  rc=$(run 1.10.10 lucid-android-v1.10.10 x/y); [ "$rc" = 1 ] || { echo "FAIL a payload at a different version is not a pass -> $rc"; failed=$((failed+1)); }
  grep -q 'version 1.10.10: payload no, android no, windows no' /tmp/vhr.out || { echo "FAIL the refusal names all three platforms as absent (got: $(grep '^version' /tmp/vhr.out))"; failed=$((failed+1)); }
  mkstub '[{"tag_name":"lucid-desktop-v1.10.10","draft":false,"assets":[{"name":"LUCID-Setup-1.10.10.exe"}]}]' '' ''
  rc=$(run 1.10.10 lucid-android-v1.10.10 x/y); [ "$rc" = 1 ] || { echo "FAIL a windows release alone is not a pass -> $rc"; failed=$((failed+1)); }
  grep -q 'version 1.10.10: payload no, android no, windows yes' /tmp/vhr.out || { echo "FAIL the line reports windows separately (got: $(grep '^version' /tmp/vhr.out))"; failed=$((failed+1)); }
  rm -rf "$STUB"
  if [ $failed -gt 0 ]; then echo "selftest FAILED: $failed case(s)"; exit 1; fi
  echo "selftest passed: published passes, a payload at the version passes and names the missing platforms, a commit-suffixed payload tag is read, a payload carrying the version is found however old it is, draft-only and absent refuse and name the newest published release, an unreadable list is COULD-NOT-LOOK"
  exit 0
fi

judge "$VERSION" "$TAG" "$REPO" "$PRODUCT"
