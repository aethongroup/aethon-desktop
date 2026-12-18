#!/usr/bin/env bash
# The update check's answer, read off the phone's screen.
#
# Why this exists: the Al-Hayat 2.7.7 package drew nothing when the check found no newer build, and
# nothing when the feed could not be read. From the outside both are a dead button - measured by him on
# 2026-12-18 ("زي التحديث مش شغال في نسخة الموبايل"), and found in the page bundled in that APK: the
# "nothing newer" branch hid the dot and returned, and 'nofeed' returned before drawing anything.
#
# The answer lives in the app's own menu, and a release build closes the WebView's devtools socket, so
# it is read the way a person reads it: open the menu, photograph it, read the words.
#
# Three verdicts per case, never two: PASS when the answer is on screen, FAIL when the menu is up and
# says nothing about the check (the defect), COULD-NOT-RUN when the menu could not be reached or the
# screen could not be read - a screen this script could not open is not a phone that said nothing.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
. "$HERE/prompt-check.sh" 2>/dev/null || true

# What the answer is, from the words on the screen. Both languages, because the app is his and the
# phone may be in either; the strings are the page's own (upd.uptodate / upd.checkFailed).
answer_kind() { # <ocr text> -> uptodate | newer | failed | none
  local t="${1-}"
  case "$t" in
    *"أحدث إصدار"*|*"newest version"*|*"You are on the newest"*) echo uptodate; return 0 ;;
  esac
  case "$t" in
    *"إصدار أحدث"*|*"newer version"*) echo newer; return 0 ;;
  esac
  case "$t" in
    *"تعذّر التحقق"*|*"تعذر التحقق"*|*"Could not check"*|*"could not check"*) echo failed; return 0 ;;
  esac
  echo none
}

verdict_uptodate() { # <ocr text> <version it must name>
  case "$(answer_kind "${1-}")" in
    uptodate) case "${1-}" in
                *"${2-}"*) echo "PASS: the check answered on screen, naming the version it compared (${2-})" ;;
                *) echo "FAIL: the check answered but named no version, so the answer cannot be checked against the build" ;;
              esac ;;
    newer)    echo "FAIL: the check offered a newer build when this build is the newest the feed names" ;;
    failed)   echo "FAIL: the check said it failed when the feed was reachable" ;;
    *)        echo "FAIL: the check ended with nothing about itself on screen - the dead button he reported" ;;
  esac
}

verdict_failed() { # <ocr text>
  case "$(answer_kind "${1-}")" in
    failed) echo "PASS: with the feed unreachable the check says so on screen instead of staying silent" ;;
    uptodate) echo "FAIL: the check claimed the build is current while the feed could not be read" ;;
    newer)    echo "FAIL: the check offered a build while the feed could not be read" ;;
    *)        echo "FAIL: the check ended with nothing on screen when the feed could not be read" ;;
  esac
}

if [ "${1:-}" = "--self-test" ]; then
  bad=0
  chk() { # <name> <want> <got>
    if [ "$2" = "$3" ]; then echo "PASS self-test: $1 -> $3"; else echo "FAIL self-test: $1 -> $3, wanted $2"; bad=1; fi
  }
  chk "an Arabic newest-version answer" uptodate "$(answer_kind 'تحديث التطبيق
أنت على أحدث إصدار · 2.7.8')"
  chk "an English newest-version answer" uptodate "$(answer_kind 'App update
You are on the newest version · 2.7.8')"
  chk "an offer of a newer build" newer "$(answer_kind 'فيه إصدار أحدث: 2.7.9')"
  chk "a failed check" failed "$(answer_kind 'تعذّر التحقق من التحديث · HTTP 500')"
  chk "an English failed check" failed "$(answer_kind 'Could not check for an update · HTTP 500')"
  chk "a menu that says nothing about the check" none "$(answer_kind 'Benchmark
Games
Permissions')"
  chk "an empty screen" none "$(answer_kind '')"
  chk "the newest-version verdict passes with the version" "PASS: the check answered on screen, naming the version it compared (2.7.8)" \
      "$(verdict_uptodate 'أنت على أحدث إصدار · 2.7.8' 2.7.8)"
  case "$(verdict_uptodate 'أنت على أحدث إصدار' 2.7.8)" in FAIL:*) echo "PASS self-test: an answer with no version is refused";; *) echo "FAIL self-test: an answer with no version was accepted"; bad=1;; esac
  case "$(verdict_uptodate 'Benchmark
Games' 2.7.8)" in FAIL:*) echo "PASS self-test: a silent menu is refused";; *) echo "FAIL self-test: a silent menu was accepted"; bad=1;; esac
  chk "the failure verdict passes on a failed check" "PASS: with the feed unreachable the check says so on screen instead of staying silent" \
      "$(verdict_failed 'تعذّر التحقق من التحديث')"
  case "$(verdict_failed 'أنت على أحدث إصدار · 2.7.8')" in FAIL:*) echo "PASS self-test: claiming current with no feed is refused";; *) echo "FAIL self-test: claiming current with no feed was accepted"; bad=1;; esac
  [ "$bad" = 0 ] && echo "SELF-TEST PASS: 11 cases - both languages, an offer, a failure, a silent menu and an empty screen" || { echo "SELF-TEST FAILED"; exit 1; }
  exit 0
fi

echo "usage: bash alhayat-android-gate/update-answer.sh --self-test   (the device flow lands with the next gate run)"
