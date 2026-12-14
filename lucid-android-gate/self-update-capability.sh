#!/usr/bin/env bash
# Does the self_update capability sit on the right build, in both directions?
#
# The rule (main, 11 Dec): self_update means the app may fetch a newer APK, verify it and hand it to the
# system installer itself. ON for a build a person installs directly from us, OFF for any build that ships
# through a store, because the store owns updates there.
#
# Both directions are failures, and the second one is the quiet one:
#
#   a store build with self_update on    asks for a permission its store forbids, and the permission in a
#                                        manifest is the part a reviewer sees
#   a direct build with self_update off  installs nothing and updates never arrive - the thing he complained
#                                        about on 10 December - and nothing in the app looks broken
#
# So the gate reads two things and refuses to guess at either: the permission in each APK's manifest, and
# the flavour's own flag in build.gradle. An APK that cannot be read is exit 3, never a pass.
#
# Usage
#   self-update-capability.sh --direct <apk> --store <apk> [--gradle <build.gradle>]
#   self-update-capability.sh --self-test
#
# Exit: 0 both builds carry the capability their flavour declares; 1 a mismatch, named; 3 could not measure.
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
GRADLE="${HERE}/../lucid-android-src/android/app/build.gradle"
PERM='android.permission.REQUEST_INSTALL_PACKAGES'

die3() { echo "COULD NOT MEASURE: $*"; exit 3; }

# The permissions an APK declares. aapt2 is what the SDK ships; aapt is the older one. Neither present is
# "I cannot look", not "the permission is absent".
perms_of() {
  local apk="$1" out=""
  if command -v aapt2 >/dev/null 2>&1; then
    out=$(aapt2 dump permissions "$apk" 2>/dev/null)
  elif command -v aapt >/dev/null 2>&1; then
    out=$(aapt dump permissions "$apk" 2>/dev/null)
  elif [ -n "${ANDROID_HOME:-}" ] && [ -x "$ANDROID_HOME/build-tools/$(ls "$ANDROID_HOME/build-tools" 2>/dev/null | sort -V | tail -1)/aapt2" ]; then
    out=$("$ANDROID_HOME/build-tools/$(ls "$ANDROID_HOME/build-tools" | sort -V | tail -1)/aapt2" dump permissions "$apk" 2>/dev/null)
  else
    return 3
  fi
  [ -n "$out" ] || return 3
  printf '%s\n' "$out"
}

# What the flavour declares. Read as text because the alternative is compiling the app to ask it, and this
# has to be answerable before a build exists.
gradle_flag() {
  local flavour="$1"
  awk -v f="$flavour" '
    $0 ~ "^[[:space:]]*" f "[[:space:]]*\\{" { inside = 1 }
    inside && /SELF_UPDATE/ && !/SELF_UPDATE_FEED/ { print; exit }
    inside && /^[[:space:]]*\}/ { exit }
  ' "$GRADLE"
}

check() {
  local direct="$1" store="$2" fails=0
  local dp sp
  dp=$(perms_of "$direct") || die3 "could not read the permissions of $direct (no aapt2 or aapt, or the APK is not readable), so whether the direct build may install a package was not measured"
  sp=$(perms_of "$store")  || die3 "could not read the permissions of $store (no aapt2 or aapt, or the APK is not readable), so whether the store build may install a package was not measured"

  if printf '%s\n' "$dp" | grep -q "$PERM"; then
    echo "OK: the direct build declares $PERM"
  else
    echo "FAIL: the direct build does NOT declare $PERM, so its updater could download an APK and never install it"
    fails=$((fails+1))
  fi

  if printf '%s\n' "$sp" | grep -q "$PERM"; then
    echo "FAIL: the store build declares $PERM - a store build asking to install packages is asking for what its store forbids"
    fails=$((fails+1))
  else
    echo "OK: the store build does not declare $PERM"
  fi

  local dflag sflag
  dflag=$(gradle_flag direct)
  sflag=$(gradle_flag store)
  if printf '%s' "$dflag" | grep -q '"SELF_UPDATE", *"true"'; then
    echo "OK: the direct flavour declares SELF_UPDATE true"
  else
    echo "FAIL: the direct flavour does not declare SELF_UPDATE true (read: '${dflag:-nothing}'), so a directly installed build would never check for an update"
    fails=$((fails+1))
  fi
  if printf '%s' "$sflag" | grep -q '"SELF_UPDATE", *"false"'; then
    echo "OK: the store flavour declares SELF_UPDATE false"
  else
    echo "FAIL: the store flavour does not declare SELF_UPDATE false (read: '${sflag:-nothing}'), so a store build would try to update itself"
    fails=$((fails+1))
  fi

  if [ "$fails" -gt 0 ]; then
    echo "FAIL: $fails of 4 self_update checks did not hold"
    return 1
  fi
  echo "PASS: the capability is on the direct build and off the store build, in the APKs and in the flavours"
  return 0
}

# --- the planted cases -------------------------------------------------------
# A gate nobody has watched fail is a gate whose green means nothing. These run without an APK: the
# permission reader is replaced by a function that answers with chosen text, so what is under test is the
# verdict, which is the part that decides.
self_test() {
  local fails=0

  # The fakes read variables named apart from check()'s own locals: naming them dp/sp here made the fake
  # reader read check's unset local under set -u, and the first planted case reported "could not measure"
  # for a state that was perfectly readable.
  run_case() {
    local name="$1" want="$2" fake_dp="$3" fake_sp="$4" fake_dflag="$5" fake_sflag="$6"
    perms_of() { if [ "$1" = "direct.apk" ]; then printf '%s\n' "$fake_dp"; else printf '%s\n' "$fake_sp"; fi; }
    gradle_flag() { if [ "$1" = "direct" ]; then printf '%s\n' "$fake_dflag"; else printf '%s\n' "$fake_sflag"; fi; }
    local out rc
    out=$(check direct.apk store.apk 2>&1); rc=$?
    local got; if [ "$rc" -eq 0 ]; then got=pass; else got=fail; fi
    if [ "$got" = "$want" ]; then
      printf '  %-52s %s\n' "$name" "ok ($got)"
    else
      printf '  %-52s WRONG (wanted %s, got %s)\n' "$name" "$want" "$got"
      printf '%s\n' "$out" | sed 's/^/      /'
      fails=$((fails+1))
    fi
  }

  local good_direct='uses-permission: name='"'"'android.permission.REQUEST_INSTALL_PACKAGES'"'"''
  local good_store='uses-permission: name='"'"'android.permission.INTERNET'"'"''
  local dT='            buildConfigField "boolean", "SELF_UPDATE", "true"'
  local sF='            buildConfigField "boolean", "SELF_UPDATE", "false"'

  run_case "both flavours right"                     pass "$good_direct" "$good_store" "$dT" "$sF"
  run_case "direct build cannot install a package"   fail "$good_store"  "$good_store" "$dT" "$sF"
  run_case "store build asks to install packages"    fail "$good_direct" "$good_direct" "$dT" "$sF"
  run_case "direct flavour declares it off"          fail "$good_direct" "$good_store" "$sF" "$dT"
  run_case "store flavour declares it on"            fail "$good_direct" "$good_store" "$dT" "$dT"

  if [ "$fails" -gt 0 ]; then
    echo "FAIL: $fails planted case(s) did not behave; a gate that cannot fail on demand cannot be trusted when it passes"
    return 1
  fi
  echo "self-update-capability: every planted case behaves"
  return 0
}

DIRECT=''; STORE=''
while [ $# -gt 0 ]; do
  case "$1" in
    --direct) DIRECT="${2:-}"; shift 2 ;;
    --store)  STORE="${2:-}";  shift 2 ;;
    --gradle) GRADLE="${2:-}"; shift 2 ;;
    --self-test) self_test; exit $? ;;
    -h|--help) sed -n '2,30p' "$0"; exit 0 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done

[ -f "$GRADLE" ] || die3 "build.gradle not found at $GRADLE, so the flavour flags were not measured"
[ -n "$DIRECT" ] && [ -n "$STORE" ] || { echo "usage: $0 --direct <apk> --store <apk> [--gradle <file>] | --self-test" >&2; exit 2; }
[ -f "$DIRECT" ] || die3 "no APK at $DIRECT, so nothing was measured"
[ -f "$STORE" ]  || die3 "no APK at $STORE, so nothing was measured"
check "$DIRECT" "$STORE"
