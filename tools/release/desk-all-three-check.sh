#!/usr/bin/env bash
# Does this version exist on all three desktop platforms, published and carrying its identity document?
#
# The legs publish their own releases now (see the LUCID wait fix, 30e013db0). That leaves one question that
# belongs in exactly one place: is a version actually complete? This answers it and nothing else. It has no
# publish path on purpose - a check that can publish becomes the new cycle the first time somebody makes it
# convenient.
#
# usage: desk-all-three-check.sh --version 1.10.46 [--product lucid] [--tag-prefix lucid-desktop]
#   0  all three platform releases are published and each carries its identity document
#   1  one is missing, still a draft, or has no identity document - each is named
#   3  the question could not be asked (no gh, unreadable output)
set -u

if [ "${1:-}" = "--self-test" ]; then
  st=0
  T=$(mktemp -d) || { echo "COULD-NOT-RUN: no temp dir"; exit 3; }
  mkdir -p "$T/bin"
  # every platform published, each with its identity document: the answer must be 0
  cat > "$T/bin/gh" <<'STUB'
#!/usr/bin/env bash
case "$*" in
  *"-linux-"*) echo 'false build-identity-linux.json LUCID-1.10.46.AppImage' ;;
  *"-mac-"*)   echo 'false build-identity-mac.json LUCID-1.10.46.dmg' ;;
  *"-win-"*)   echo 'false build-identity-win.json LUCID.Setup.1.10.46.exe' ;;
esac
exit 0
STUB
  chmod +x "$T/bin/gh"
  out=$(PATH="$T/bin:$PATH" GITHUB_REPOSITORY=o/n bash "$0" --version 1.10.46 2>&1); rc=$?
  [ "$rc" = "0" ] || { echo "self-test FAIL: a complete version exited $rc, wanted 0: $(printf '%s' "$out" | tail -2)"; st=1; }
  # one platform still a draft: 1, and it is named
  cat > "$T/bin/gh" <<'STUB'
#!/usr/bin/env bash
case "$*" in
  *"-linux-"*) echo 'false build-identity-linux.json LUCID-1.10.46.AppImage' ;;
  *"-mac-"*)   echo 'true build-identity-mac.json LUCID-1.10.46.dmg' ;;
  *"-win-"*)   echo 'false build-identity-win.json LUCID.Setup.1.10.46.exe' ;;
esac
exit 0
STUB
  chmod +x "$T/bin/gh"
  out=$(PATH="$T/bin:$PATH" GITHUB_REPOSITORY=o/n bash "$0" --version 1.10.46 2>&1); rc=$?
  [ "$rc" = "1" ] || { echo "self-test FAIL: a draft platform exited $rc, wanted 1"; st=1; }
  printf '%s' "$out" | grep -q 'mac' || { echo "self-test FAIL: the draft platform was not named"; st=1; }
  # a platform with no identity document: 1, and it says that rather than "missing"
  cat > "$T/bin/gh" <<'STUB'
#!/usr/bin/env bash
case "$*" in
  *"-linux-"*) echo 'false LUCID-1.10.46.AppImage' ;;
  *"-mac-"*)   echo 'false build-identity-mac.json LUCID-1.10.46.dmg' ;;
  *"-win-"*)   echo 'false build-identity-win.json LUCID.Setup.1.10.46.exe' ;;
esac
exit 0
STUB
  chmod +x "$T/bin/gh"
  out=$(PATH="$T/bin:$PATH" GITHUB_REPOSITORY=o/n bash "$0" --version 1.10.46 2>&1); rc=$?
  [ "$rc" = "1" ] || { echo "self-test FAIL: a platform with no identity document exited $rc, wanted 1"; st=1; }
  printf '%s' "$out" | grep -q 'NO IDENTITY' || { echo "self-test FAIL: the missing identity was not named as that: $(printf '%s' "$out" | tail -2)"; st=1; }
  # nothing readable at all: 3, never 0
  cat > "$T/bin/gh" <<'STUB'
#!/usr/bin/env bash
exit 1
STUB
  chmod +x "$T/bin/gh"
  out=$(PATH="$T/bin:$PATH" GITHUB_REPOSITORY=o/n bash "$0" --version 1.10.46 2>&1); rc=$?
  [ "$rc" = "3" ] || { echo "self-test FAIL: an unreadable release exited $rc, wanted 3 (could not look)"; st=1; }
  rm -rf "$T"
  if [ "$st" = "0" ]; then echo "self-test: a complete version passes, a draft platform fails and is named, a platform with no identity document is named as that, and an unreadable release is could-not-look"; fi
  exit "$st"
fi

VERSION=""; PRODUCT="lucid"; PREFIX=""
while [ $# -gt 0 ]; do
  case "$1" in
    --version) VERSION="$2"; shift 2 ;;
    --product) PRODUCT="$2"; shift 2 ;;
    --tag-prefix) PREFIX="$2"; shift 2 ;;
    *) echo "FAIL: unknown argument $1"; exit 1 ;;
  esac
done
[ -n "$VERSION" ] || { echo "COULD-NOT-RUN: no --version, so there is nothing to ask about"; exit 3; }
[ -n "$PREFIX" ] || PREFIX="$PRODUCT-desktop"
command -v gh >/dev/null 2>&1 || { echo "COULD-NOT-RUN: gh is not on this machine, so no release could be read"; exit 3; }

bad=0; seen=0; absent=0; unreadable=0
repo="${GITHUB_REPOSITORY:-aethongroup/aethon-desktop}"
for os in linux mac win; do
  tag="$PREFIX-$os-v$VERSION"
  out=$(gh release view "$tag" --repo "$repo" --json isDraft,assets \
        --jq '"\(.isDraft) \([.assets[].name]|join(" "))"' 2>&1) || true
  case "$out" in
    *"not found"*|*"Not Found"*|*"404"*)
      # A release that is not there is a measured fact, not a failure to look.
      echo "MISSING: $tag does not exist, so $PRODUCT $VERSION is not on $os"
      bad=1; absent=$((absent+1)); continue ;;
  esac
  case "$out" in
    true\ *|false\ *) ;;
    *)
      echo "COULD-NOT-RUN: $tag could not be read: $(printf '%s' "$out" | head -1)"
      unreadable=1; continue ;;
  esac
  seen=$((seen+1))
  draft=${out%% *}; assets=${out#* }
  case "$draft" in
    true) echo "DRAFT: $tag is still a draft, so $PRODUCT $VERSION is not on $os for anybody"; bad=1; continue ;;
  esac
  case " $assets " in
    *" build-identity-$os.json "*) ;;
    *) echo "NO IDENTITY: $tag has no build-identity-$os.json, so the artifact does not say which tree it came from"; bad=1 ;;
  esac
done

if [ "$unreadable" -ne 0 ]; then
  echo "COULD-NOT-RUN: at least one release could not be read, so this version's completeness was not measured"
  exit 3
fi
if [ "$seen" -eq 0 ] && [ "$absent" -eq 3 ]; then
  echo "REFUSED: no release of $PRODUCT $VERSION exists on any of the three platforms"
  exit 1
fi
if [ "$bad" -ne 0 ]; then
  echo "REFUSED: $PRODUCT $VERSION is not complete on all three platforms; the lines above say which and why"
  exit 1
fi
echo "PASS: $PRODUCT $VERSION is published on linux, mac and win, and each release carries its identity document"
exit 0
