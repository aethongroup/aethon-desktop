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

# A dependency that could not be fetched is not a wrapper that does not compile.
# On 10 Dec two rows of this matrix went red as "does not compile" and both were Maven Central answering
# 429: the wrapper never reached the compiler, so the verdict named a Java error that did not exist and a
# lane could have spent a night on it. A resolution failure is COULD-NOT-RUN (exit 3) and it names the
# artifact and the status code it got. Only a compiler diagnostic makes a compile row red.
resolution_failure() {
  grep -qE 'Could not (resolve|GET|HEAD|download)|status code (429|5[0-9][0-9])|Read timed out|Connection reset' "$1"
}

report_resolution_failure() {
  local log=$1
  echo "  the artifacts it could not get:"
  grep -oE '(Could not resolve [^ ]+|Could not GET [^ ]+|Could not download [^ ]+)' "$log" | sort -u | head -6 | sed 's/^/    /'
  local codes
  codes=$(grep -oE 'status code [0-9]+' "$log" | sort -u | tr '\n' ' ')
  [ -n "$codes" ] && echo "  the status codes it got: $codes"
  echo "  this is a dependency the network did not deliver, not a compiler diagnostic. Retrying the"
  echo "  resolution once is what a person would do; a second failure is the network's answer for now."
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
  local attempt=1
  while :; do
    if ( cd "$project" && ./gradlew --no-daemon -q $tasks >"$OUT/$name-gradle.log" 2>&1 ); then
      echo "PASS: $name compiles"
      return 0
    fi
    if [ "$attempt" = 1 ] && resolution_failure "$OUT/$name-gradle.log"; then
      echo "COULD-NOT-RUN: $name could not fetch its dependencies on the first attempt. Retrying once after 60s."
      report_resolution_failure "$OUT/$name-gradle.log"
      sleep 60
      attempt=2
      continue
    fi
    break
  done
  if resolution_failure "$OUT/$name-gradle.log"; then
    echo "COULD-NOT-RUN: $name never reached the compiler - a dependency could not be fetched, twice."
    report_resolution_failure "$OUT/$name-gradle.log"
    tail -15 "$OUT/$name-gradle.log" | sed 's/^/  /'
    return 3
  fi
  echo "FAIL: $name does not compile"
  # -A3 was too few: EON failed on 2026-12-08 with "Could not resolve kotlin-bom:1.9.10" and the line
  # that says WHY - the repository it was looked for in, or the status it got back - is the fourth
  # line of the block, so the verdict named the artifact and not the cause. Take twelve lines, and
  # always print the tail as well, because the reason is sometimes below the grep's reach.
  # The first compiler diagnostic, on its own line, because that is the line a person acts on.
  local first
  first=$(grep -m1 -E '\.(java|kt):[0-9]+: (error|warning):' "$OUT/$name-gradle.log" || true)
  [ -n "$first" ] && echo "  first compiler diagnostic: $first"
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
  # Three endings, kept apart: a compiler diagnostic is red (1), a dependency the network did not
  # deliver is COULD-NOT-RUN (3), and a red outranks a could-not-run because a red is the one that
  # needs a person. A wrapper that could not run is not evidence about the wrapper.
  "$@"
  local r=$?
  if [ "$r" = 3 ]; then
    [ "$rc" = 0 ] && rc=3
  elif [ "$r" != 0 ]; then
    rc=1
  fi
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
