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

TAG="${PRODUCT}-android-v${VERSION}"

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
  local published latest
  published=$(printf '%s' "$list" | jq -r --arg t "$tag" '[.[]|select(.tag_name==$t)|select(.draft==false)|select([.assets[].name]|map(select(endswith(".apk")))|length>0)]|length')
  if [ "$published" -gt 0 ]; then
    echo "PASS: $tag is published with an APK, so the version $version has a build behind it"
    return 0
  fi
  local draft
  draft=$(printf '%s' "$list" | jq -r --arg t "$tag" '[.[]|select(.tag_name==$t)]|length')
  # Scoped to this product, and version-sorted: 1.10.2 is newer than 1.9.97 and a plain sort says otherwise.
  latest=$(printf '%s' "$list" | jq -r --arg p "^${product}-android-v[0-9]" '[.[]|select(.draft==false)|select(.tag_name|test($p))|.tag_name]|.[]' | sort -V | tail -1); latest=${latest:-none}
  if [ "$draft" -gt 0 ]; then
    echo "FAIL: $tag exists only as a draft, so $version is advertised with nothing installable behind it. The newest published Android release is $latest. Publish a build at $version, or move the label back to a version that has one."
  else
    echo "FAIL: there is no $tag at all, so $version is advertised with nothing installable behind it. The newest published Android release is $latest. Publish a build at $version, or move the label back to a version that has one."
  fi
  return 1
}

if [ "${SELFTEST:-no}" = yes ]; then
  failed=0
  STUB=$(mktemp -d)
  mkstub() { cat > "$STUB/gh" <<EOF
#!/usr/bin/env bash
cat <<'JSON'
$1
JSON
EOF
  chmod +x "$STUB/gh"; }
  run() { PATH="$STUB:$PATH" judge "$1" "$2" "$3" lucid >/tmp/vhr.out 2>&1; echo $?; }

  mkstub '[{"tag_name":"lucid-android-v1.9.97","draft":false,"assets":[{"name":"LUCID-1.9.97-release.apk"}]},{"tag_name":"lucid-android-v1.9.99","draft":true,"assets":[{"name":"LUCID-1.9.99-release.apk"}]}]'
  rc=$(run 1.9.97 lucid-android-v1.9.97 x/y); [ "$rc" = 0 ] || { echo "FAIL a published release with an APK is a pass -> $rc $(cat /tmp/vhr.out)"; failed=$((failed+1)); }
  rc=$(run 1.9.99 lucid-android-v1.9.99 x/y); [ "$rc" = 1 ] || { echo "FAIL a draft-only release is not a pass -> $rc $(cat /tmp/vhr.out)"; failed=$((failed+1)); }
  grep -q 'newest published Android release is lucid-android-v1.9.97' /tmp/vhr.out || { echo "FAIL the refusal names the newest published release"; failed=$((failed+1)); }
  rc=$(run 1.8.1 lucid-android-v1.8.1 x/y); [ "$rc" = 1 ] || { echo "FAIL a version with no release at all is a refusal -> $rc"; failed=$((failed+1)); }
  mkstub '[{"tag_name":"lucid-android-v1.9.97","draft":false,"assets":[{"name":"LUCID-1.9.97-release.apk"}]},{"tag_name":"lucid-android-v1.10.2","draft":false,"assets":[{"name":"LUCID-1.10.2-release.apk"}]},{"tag_name":"stash-android-v9.9.9","draft":false,"assets":[{"name":"stash.apk"}]}]'
  rc=$(run 1.9.99 lucid-android-v1.9.99 x/y); [ "$rc" = 1 ] || { echo "FAIL the draft-only case still refuses with more releases present -> $rc"; failed=$((failed+1)); }
  grep -q 'newest published Android release is lucid-android-v1.10.2\.' /tmp/vhr.out || { echo "FAIL the newest published release is scoped to lucid and version-sorted (got: $(tail -1 /tmp/vhr.out))"; failed=$((failed+1)); }
  mkstub '[{"tag_name":"lucid-android-v1.9.97","draft":false,"assets":[{"name":"LUCID-1.9.97-release.apk.sha256"}]}]'
  rc=$(run 1.9.97 lucid-android-v1.9.97 x/y); [ "$rc" = 1 ] || { echo "FAIL a published release with no APK asset is a refusal -> $rc"; failed=$((failed+1)); }
  printf '#!/usr/bin/env bash\necho "gh: not authenticated" >&2\nexit 4\n' > "$STUB/gh"; chmod +x "$STUB/gh"
  rc=$(run 1.9.97 lucid-android-v1.9.97 x/y); [ "$rc" = 3 ] || { echo "FAIL an unreadable release list is COULD-NOT-LOOK -> $rc"; failed=$((failed+1)); }
  rm -rf "$STUB"
  if [ $failed -gt 0 ]; then echo "selftest FAILED: $failed case(s)"; exit 1; fi
  echo "selftest passed: published passes, draft-only and absent refuse and name the newest published release, an unreadable list is COULD-NOT-LOOK"
  exit 0
fi

judge "$VERSION" "$TAG" "$REPO" "$PRODUCT"
