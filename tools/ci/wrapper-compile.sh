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
# The Gradle home is the cache, and the workflow carries it between runs (setup-java's gradle cache).
# Pinned to one path and printed, because a warm cache is the only thing that makes a 429 on a Maven
# repository harmless: the second attempt below asks the cache before it asks the network.
export GRADLE_USER_HOME="${GRADLE_USER_HOME:-$HOME/.gradle}"
echo "gradle cache: $(du -sh "$GRADLE_USER_HOME" 2>/dev/null | cut -f1 || echo none) at $GRADLE_USER_HOME"
# Gradle's own resolution retry, raised: a single 429 inside a build is retried by Gradle before the
# ladder below ever sees it.
GRADLE_NET=(-Dorg.gradle.internal.repository.max.tentatives=5 -Dorg.gradle.internal.repository.initial.backoff=2000)
# The self-test exercises the feed-base guard on planted logs and needs no SDK; everything else needs the jar.
if [ "${1:-}" != "--self-test" ]; then
  [ -f "$AJ" ] || { echo "FAIL: no android.jar at $AJ"; exit 1; }
fi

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
  echo "  this is a dependency the network did not deliver, not a compiler diagnostic. The ladder below"
  echo "  asks the Gradle cache first, then waits a minute, then five, before it calls it."
}

# A build that carries a configurable endpoint says which one it resolved, and this check - which passes no
# override at all - is where that has to be the shipped answer. Silence is fine (most wrappers have nothing to
# say); a proof host here is a default that has gone wrong, and it would ship to phones as a product that can
# never find an update. Kept as its own function so --self-test can plant both kinds of log and see the
# direction: a guard that has never refused anything may not be able to.
check_feed_base() {
  local name=$1 log=$2 fb
  fb=$(grep -m1 -aE 'feed base:' "$log" 2>/dev/null || true)
  [ -n "$fb" ] || return 0
  echo "  $(printf '%s' "$fb" | sed -E 's/^\s+//')"
  if printf '%s' "$fb" | grep -qE '10\.0\.2\.2|127\.0\.0\.1|localhost'; then
    echo "FAIL: $name resolves its feed base to a local proof host with no override given."
    echo "  That is the default, so every APK it builds would ask a host no phone can reach."
    return 1
  fi
  return 0
}

# The cases above, planted. Run by hand and by the hygiene lane: bash tools/ci/wrapper-compile.sh --self-test
self_test() {
  local tmp bad=0
  tmp=$(mktemp -d)
  printf 'cortex updater feed base: https://aethon-dl.aethongroup.workers.dev\n' > "$tmp/prod.log"
  printf 'cortex updater feed base: http://10.0.2.2:8799\n' > "$tmp/proof.log"
  printf 'warning: nothing to say about endpoints here\n' > "$tmp/silent.log"
  check_feed_base cortex "$tmp/prod.log" >/dev/null \
    && echo "PASS self-test: a production base passes" \
    || { echo "SELF-TEST FAIL: a production base was refused"; bad=1; }
  check_feed_base cortex "$tmp/proof.log" >/dev/null \
    && { echo "SELF-TEST FAIL: a local proof host was accepted as the default"; bad=1; } \
    || echo "PASS self-test: a local proof host as the default is refused"
  check_feed_base cortex "$tmp/silent.log" >/dev/null \
    && echo "PASS self-test: a build with nothing to say passes" \
    || { echo "SELF-TEST FAIL: a silent build was refused"; bad=1; }
  rm -rf "$tmp"
  return "$bad"
}

# gradle wrappers: the task the release build runs first.
compile_gradle() {
  local name=$1 project=$2 node=$3
  shift 3
  local tasks="$*"
  if [ "$node" = "node" ]; then
    # npm ci is a network fetch too, and the registry rate-limits by IP the same way Maven Central does.
    # A registry answer is COULD-NOT-RUN; only a manifest the project itself broke is red.
    if ! ( cd "$(dirname "$project")" && npm ci --no-audit --no-fund >"$OUT/$name-npm.log" 2>&1 ); then
      if grep -qiE '429|EAI_AGAIN|ETIMEDOUT|ECONNRESET|ECONNREFUSED|network|registry' "$OUT/$name-npm.log"; then
        echo "COULD-NOT-RUN: $name could not install its node modules - the registry did not answer."
        tail -5 "$OUT/$name-npm.log" | sed 's/^/  /'
        return 3
      fi
      echo "FAIL: $name could not install its node modules"; tail -5 "$OUT/$name-npm.log"; return 1
    fi
  fi
  # A 429 on Maven Central is an IP-level rate limit on shared runner egress, so the answer to it is time
  # and a warm cache, not another request in the same second. The ladder: the real build, then the same
  # build from the Gradle cache with --offline (which needs no network at all), then the network again at
  # one minute, then at five.
  local attempt=1 max=4 wait_s
  while :; do
    local extra=""
    [ "$attempt" = 2 ] && extra="--offline"
    if ( cd "$project" && ./gradlew --no-daemon -q "${GRADLE_NET[@]}" $extra $tasks >"$OUT/$name-gradle.log" 2>&1 ); then
      if [ "$attempt" = 2 ]; then echo "PASS: $name compiles from the warm Gradle cache, with no network"
      else echo "PASS: $name compiles"; fi
      check_feed_base "$name" "$OUT/$name-gradle.log" || return 1
      return 0
    fi
    if ! resolution_failure "$OUT/$name-gradle.log" || [ "$attempt" -ge "$max" ]; then break; fi
    case "$attempt" in
      1) wait_s=0
         echo "COULD-NOT-RUN so far: $name could not fetch its dependencies. Retrying from the Gradle cache with --offline, which needs no network." ;;
      2) wait_s=60
         echo "COULD-NOT-RUN so far: $name is not fully in the Gradle cache either. Waiting 60s, then asking the network again." ;;
      3) wait_s=300
         echo "COULD-NOT-RUN so far: $name still cannot fetch. Waiting 300s, then one last attempt." ;;
    esac
    report_resolution_failure "$OUT/$name-gradle.log"
    [ "$wait_s" = 0 ] || sleep "$wait_s"
    attempt=$((attempt+1))
  done
  if resolution_failure "$OUT/$name-gradle.log"; then
    echo "COULD-NOT-RUN: $name never reached the compiler - a dependency could not be fetched on any of the four attempts."
    report_resolution_failure "$OUT/$name-gradle.log"
    tail -15 "$OUT/$name-gradle.log" | sed 's/^/  /'
    return 3
  fi
  # An ambiguous task name is not a compiler diagnostic. Gradle refused to guess which flavour to
  # build, and a person reading this run should learn that in the check's own words rather than by
  # parsing gradle's suggestion line (lucid gained direct and store flavours on 11 Dec, run 48747330397).
  if grep -q "is ambiguous in project" "$OUT/$name-gradle.log"; then
    local cands flavours
    cands=$(sed -n "s/.*Candidates are: //p" "$OUT/$name-gradle.log" | head -1 | tr -d "'")
    flavours=$(printf '%s' "$cands" | grep -oE 'compile[A-Za-z0-9]*ReleaseJavaWithJavac' | sed -E 's/^compile(.*)ReleaseJavaWithJavac$/\1/' | sort -u | paste -sd'/' -)
    echo "FAIL: $name has more than one flavour and this check did not name one, so gradle refused to guess."
    echo "  asked for: $tasks"
    echo "  the flavours it offers: ${flavours:-unknown} ($cands)"
    echo "  name every flavour's task on this wrapper's line, the way cortex's line does."
    return 1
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

if [ "${1:-}" = "--self-test" ]; then self_test; exit $?; fi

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
# LUCID has the same shape since it gained direct and store flavours, and both are named for the same
# reason: this check exists to prove what we ship compiles, and we ship both flavours (run 48747330397).
run almahdy compile_gradle almahdy almahdy-android-src no :app:compileReleaseJavaWithJavac
run cortex   compile_gradle cortex   cortex-android-src no :app:compilePlainReleaseJavaWithJavac :app:compileFullReleaseJavaWithJavac
run orion    compile_gradle orion    orion-android-src no :app:compileReleaseJavaWithJavac
run prism    compile_gradle prism    prism-android-src no :app:compileReleaseJavaWithJavac
run eon      compile_gradle eon      eon-android-src/android node :app:compileReleaseJavaWithJavac
# LUCID's wrapper keeps versionCode 0 on purpose: the android leg stamps the real number into this file
# before it builds, and 0 is chosen so a build that skips the stamp cannot install over anything. Gradle
# refuses versionCode 0 at configuration time, so compiling the tree as it sits measures "an unstamped tree
# cannot configure", not "the wrapper compiles" - and that is what this leg reported twice on 2026-12-18
# (run 50323011953, exit 1 with no compiler diagnostic, because gradle never reached the compiler). The
# stamp below writes the same two fields the release writes, with a value that is not a release, into the
# runner's checkout only.
compile_lucid() {
  local g=lucid-android-src/android/app/build.gradle
  # Anchored to a line that is the setting, not a comment that talks about it: an unanchored pattern also
  # rewrites the paragraph above, and a stamped copy whose own comment contradicts it is a trap for the next
  # reader of a CI log.
  sed -i -E 's/^([[:space:]]*)versionCode [0-9]+/\1versionCode 1/' "$g"
  sed -i -E 's/^([[:space:]]*)versionName "[^"]*"/\1versionName "0.0.0-compile-check"/' "$g"
  grep -q 'versionCode 1' "$g" || { echo "COULD-NOT-RUN: the compile check could not stamp lucid's versionCode, so gradle would refuse the tree for a reason that is not the wrapper"; return 3; }
  compile_gradle lucid lucid-android-src/android node :app:compileDirectReleaseJavaWithJavac :app:compileStoreReleaseJavaWithJavac
}
run lucid    compile_lucid
run forge    compile_javac  forge    forge-android-src/src/dev/aethongroup/forge/*.java
run sentrix  compile_javac  sentrix  android/sentrix/src/app/sentrix/*.java
run nur      compile_gradle nur      nur-android-src no :app:compileReleaseJavaWithJavac

exit $rc
