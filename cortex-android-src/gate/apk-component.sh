#!/usr/bin/env bash
# Package id and launchable Java class are independent in the flavored APKs.
cortex_badging_component() {
  local package class
  package=$(sed -n "s/^package: name='\([^']*\)'.*/\1/p" <<< "$1")
  class=$(sed -n "s/^launchable-activity: name='\([^']*\)'.*/\1/p" <<< "$1")
  if ! [[ "$package" =~ ^[a-zA-Z_][a-zA-Z0-9_]*(\.[a-zA-Z_][a-zA-Z0-9_]*)+$ ]] ||
     ! [[ "$class" =~ ^[a-zA-Z_][a-zA-Z0-9_]*(\.[a-zA-Z_][a-zA-Z0-9_\$]*)+$ ]]; then
    echo 'FAIL: the APK badging did not identify a single package and fully qualified launcher class' >&2
    return 1
  fi
  printf '%s/%s\n' "$package" "$class"
}

cortex_find_aapt2() {
  local sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/usr/local/lib/android/sdk}}"
  local candidates=("$sdk"/build-tools/*/aapt2)
  local tool
  tool=$(printf '%s\n' "${candidates[@]}" | sort -V | tail -1)
  if [ -x "$tool" ]; then printf '%s\n' "$tool"; else command -v aapt2; fi
}

cortex_apk_component() {
  local badging
  badging=$("$1" dump badging "$2") || return 1
  cortex_badging_component "$badging"
}

if [ "${BASH_SOURCE[0]}" = "$0" ] && [ "${1:-}" = --self-test ]; then
  set -euo pipefail
  for suffix in '' '.full' '.sideload'; do
    want="com.aethon.omniverse$suffix/com.aethon.omniverse.MainActivity"
    got=$(cortex_badging_component "package: name='com.aethon.omniverse$suffix' versionCode='58708'
launchable-activity: name='com.aethon.omniverse.MainActivity' label='CORTEX' icon=''")
    [ "$got" = "$want" ]; printf 'PASS: %s\n' "$got"
  done
  ! cortex_badging_component "package: name='com.aethon.omniverse.full'"
  ! cortex_badging_component "package: name='com.aethon.omniverse.full'
launchable-activity: name='.MainActivity'"
  ! cortex_badging_component "package: name='com.aethon.omniverse.full'
launchable-activity: name='com.aethon.omniverse.MainActivity'
launchable-activity: name='com.aethon.omniverse.OtherActivity'"
  printf '%s\n' 'PASS: missing, short and ambiguous launchable names are refused'
fi
