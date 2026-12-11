#!/usr/bin/env bash
# Does the built macOS bundle identify itself as the product it claims to be?
#
# 11 December: LUCID's mac run 48680587583 produced a bundle that was executable, x86_64, with four
# frameworks, whose launcher was 17KB and whose codesign identifier read "Electron". Every instrument
# said the bundle was fine and the app produced no window, no log line and no byte of output.
#
# The question that settles it is not in the config, because the config is right everywhere: every
# product's desk package sets appId (lucid com.aethon.lucid, prism dev.aethongroup.prism, cortex
# com.aethon.omniverse, forge com.aethon.forge, sentrix group.aethon.sentrix, almahdy com.aethon.almahdy).
# The question is what the PACKAGER wrote into the bundle. So this reads the built Info.plist and compares
# it with the appId the package it was built from declares. No run needed, and it fails loudly on a
# mismatch instead of letting a bundle call itself Electron.
#
# usage: mac-bundle-identity.sh --app dist/mac/LUCID.app --pkg work/package.json [--expect com.aethon.lucid]
# exit: 0 the bundle names the product / 1 it does not / 3 nothing could be read
set -u
APP=''; PKG=''; EXPECT=''
while [ $# -gt 0 ]; do
  case "$1" in
    --app) APP="$2"; shift 2;;
    --pkg) PKG="$2"; shift 2;;
    --expect) EXPECT="$2"; shift 2;;
    --selftest) SELFTEST=1; shift;;
    *) echo "unknown argument: $1" >&2; exit 3;;
  esac
done

# python3's plistlib reads the plist on any machine, so this check runs and can be proved off a Mac as
# well as on one. PlistBuddy is only a fallback for the case where python3 is missing.
plist_get() { # app key
  python3 -c "import plistlib,sys;d=plistlib.load(open(sys.argv[1],'rb'));print(d.get(sys.argv[2],''))" "$1/Contents/Info.plist" "$2" 2>/dev/null \
    || /usr/libexec/PlistBuddy -c "Print :$2" "$1/Contents/Info.plist" 2>/dev/null
}
plist_id() { plist_get "$1" CFBundleIdentifier; }
plist_exec() { plist_get "$1" CFBundleExecutable; }

judge() { # app pkg expect
  local app="$1" pkg="$2" expect="$3" id exe want
  [ -f "$app/Contents/Info.plist" ] || { echo "COULD NOT MEASURE: there is no Info.plist at $app/Contents, so the bundle's identity was not read"; return 3; }
  id=$(plist_id "$app")
  exe=$(plist_exec "$app")
  [ -n "$id" ] || { echo "COULD NOT MEASURE: the bundle's Info.plist carries no CFBundleIdentifier, so nothing was compared"; return 3; }
  want="$expect"
  if [ -z "$want" ] && [ -n "$pkg" ]; then
    command -v python3 >/dev/null 2>&1 || { echo "COULD NOT MEASURE: python3 is not on this machine, so the package's declared appId was not read and the bundle's identity was not compared"; return 3; }
    want=$(python3 -c "import json,sys;print(json.load(open(sys.argv[1])).get('build',{}).get('appId',''))" "$pkg") \
      || { echo "COULD NOT MEASURE: $pkg could not be read for build.appId, so the bundle's identity was not compared"; return 3; }
  fi
  echo "bundle identifier: $id; executable: $exe; expected: ${want:-<not given>}"
  case "$id" in
    com.github.Electron|Electron)
      echo "FAIL: the bundle calls itself '$id'. That is electron-builder's default, so the packaging config's appId never reached the bundle - Gatekeeper, notarisation and any update check read this string first."
      return 1;;
  esac
  if [ -n "$want" ] && [ "$id" != "$want" ]; then
    echo "FAIL: the bundle identifies as '$id' and the package it was built from declares appId '$want'"
    return 1
  fi
  if [ -n "$exe" ] && [ ! -x "$app/Contents/MacOS/$exe" ]; then
    echo "FAIL: Info.plist names CFBundleExecutable '$exe' and there is no executable at Contents/MacOS/$exe"
    return 1
  fi
  echo "PASS: the bundle names itself $id, as the package declares, and its executable is where the plist says"
  return 0
}

if [ "${SELFTEST:-0}" = 1 ]; then
  d=$(mktemp -d); fail=0
  mk() { mkdir -p "$1/Contents/MacOS"; printf '%s\n' '<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd"><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>'"$2"'</string><key>CFBundleExecutable</key><string>'"$3"'</string></dict></plist>' > "$1/Contents/Info.plist"; }
  printf '{"build":{"appId":"com.aethon.lucid"}}\n' > "$d/package.json"
  mk "$d/good.app" com.aethon.lucid LUCID; touch "$d/good.app/Contents/MacOS/LUCID"; chmod +x "$d/good.app/Contents/MacOS/LUCID"
  mk "$d/electron.app" com.github.Electron Electron; touch "$d/electron.app/Contents/MacOS/Electron"; chmod +x "$d/electron.app/Contents/MacOS/Electron"
  mk "$d/other.app" com.aethon.forge LUCID; touch "$d/other.app/Contents/MacOS/LUCID"; chmod +x "$d/other.app/Contents/MacOS/LUCID"
  mk "$d/noexec.app" com.aethon.lucid LUCID
  judge "$d/good.app" "$d/package.json" '' >/dev/null; [ $? -eq 0 ] && echo "selftest ok: a bundle that names the product passes" || { echo "SELFTEST FAIL: a correct bundle was refused"; fail=1; }
  judge "$d/electron.app" "$d/package.json" '' >/dev/null; [ $? -eq 1 ] && echo "selftest ok: a bundle that calls itself Electron is refused" || { echo "SELFTEST FAIL: an Electron-identified bundle passed"; fail=1; }
  judge "$d/other.app" "$d/package.json" '' >/dev/null; [ $? -eq 1 ] && echo "selftest ok: a bundle naming another product is refused" || { echo "SELFTEST FAIL: a wrong-product bundle passed"; fail=1; }
  judge "$d/noexec.app" "$d/package.json" '' >/dev/null; [ $? -eq 1 ] && echo "selftest ok: a plist naming an executable that is not there is refused" || { echo "SELFTEST FAIL: a missing executable passed"; fail=1; }
  judge "$d/missing.app" "$d/package.json" '' >/dev/null; [ $? -eq 3 ] && echo "selftest ok: no Info.plist is COULD NOT MEASURE (3)" || { echo "SELFTEST FAIL: a missing plist did not answer 3"; fail=1; }
  rm -rf "$d"; [ "$fail" -eq 0 ] && { echo "SELFTEST PASS"; exit 0; } || exit 1
fi

judge "$APP" "$PKG" "$EXPECT"
