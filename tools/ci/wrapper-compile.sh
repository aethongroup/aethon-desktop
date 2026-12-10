#!/usr/bin/env bash
# Compile every Android wrapper on main, without signing or packaging anything.
#
# The reason this exists: commit 386bf01 deleted an `if` and left its `else`
# standing at 14:08 today, and the FORGE wrapper did not compile again until
# 16:47, when someone happened to need an APK. A branch that cannot compile is
# caught here on the push, not by the next person who needs a build.
#
# usage: bash tools/ci/wrapper-compile.sh [wrapper-name]
# With no argument every wrapper is compiled; the exit status is non-zero if any
# of them failed.
set -u
SDK=${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}
AJ=$SDK/platforms/android-34/android.jar
OUT=/tmp/wrapper-compile
mkdir -p "$OUT"
[ -f "$AJ" ] || { echo "FAIL: no android.jar at $AJ"; exit 1; }

# javac-style wrappers: one source tree, compiled against android.jar alone.
compile_javac() {
  local name=$1
  shift
  local dir="$OUT/$name"
  rm -rf "$dir"
  mkdir -p "$dir"
  if javac -source 8 -target 8 -bootclasspath "$AJ" -d "$dir" "$@" >"$OUT/$name.log" 2>&1; then
    echo "PASS: $name compiles"
    return 0
  fi
  echo "FAIL: $name does not compile"
  # A failure has to carry its reason. ORION's gradle job failed in ten seconds on 2026-12-08 and this
  # line printed nothing at all, because the log did not match "error:" - so the verdict was "does not
  # compile" with no way to tell a Java error from a wrapper that never started.
  local why
  why=$(grep -E "error:|warning:" "$OUT/$name.log" | head -12 || true)
  if [ -n "$why" ]; then printf '%s\n' "$why"; else
    echo "  no javac error lines; the tail of the log:"
    tail -20 "$OUT/$name.log" | sed 's/^/  /'
  fi
  return 1
}

# gradle wrappers: the task the release build runs first.
compile_gradle() {
  local name=$1 project=$2 node=$3
  shift 3
  local tasks="$*"
  if [ "$node" = "node" ]; then
    ( cd "$(dirname "$project")" && npm ci --no-audit --no-fund >"$OUT/$name-npm.log" 2>&1 ) \
      || { echo "FAIL: $name could not install its node modules"; tail -5 "$OUT/$name-npm.log"; return 1; }
  fi
  if ( cd "$project" && ./gradlew --no-daemon -q $tasks >"$OUT/$name-gradle.log" 2>&1 ); then
    echo "PASS: $name compiles"
    return 0
  fi
  echo "FAIL: $name does not compile"
  # -A3 was too few: EON failed on 2026-12-08 with "Could not resolve kotlin-bom:1.9.10" and the line
  # that says WHY - the repository it was looked for in, or the status it got back - is the fourth
  # line of the block, so the verdict named the artifact and not the cause. Take twelve lines, and
  # always print the tail as well, because the reason is sometimes below the grep's reach.
  local why
  why=$(grep -E "error:|FAILURE|What went wrong" -A12 "$OUT/$name-gradle.log" | head -40 || true)
  if [ -n "$why" ]; then printf '%s\n' "$why"; else
    echo "  no gradle error lines; the tail of the log:"
  fi
  tail -25 "$OUT/$name-gradle.log" | sed 's/^/  /'
  return 1
}

rc=0
want=${1:-all}
run() {
  local n=$1
  [ "$want" = "all" ] || [ "$want" = "$n" ] || return 0
  shift
  "$@" || rc=1
}

# CORTEX has two flavours (plain and full) and no plain ":app:compileReleaseJavaWithJavac",
# so both flavour tasks are named: gradle refuses an ambiguous task name (run 47846541732).
run almahdy compile_gradle almahdy almahdy-android-src no :app:compileReleaseJavaWithJavac
run cortex   compile_gradle cortex   cortex-android-src no :app:compilePlainReleaseJavaWithJavac :app:compileFullReleaseJavaWithJavac
run orion    compile_gradle orion    orion-android-src no :app:compileReleaseJavaWithJavac
run prism    compile_gradle prism    prism-android-src no :app:compileReleaseJavaWithJavac
run eon      compile_gradle eon      eon-android-src/android node :app:compileReleaseJavaWithJavac
run lucid    compile_gradle lucid    lucid-android-src/android node :app:compileReleaseJavaWithJavac
run forge    compile_javac  forge    forge-android-src/src/dev/aethongroup/forge/*.java
run sentrix  compile_javac  sentrix  android/sentrix/src/app/sentrix/*.java
run nur      compile_gradle nur      nur-android-src no :app:compileReleaseJavaWithJavac

exit $rc
