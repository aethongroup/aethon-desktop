#!/usr/bin/env bash
# Fixture for tools/ci/fetch-retry.sh. Four shapes, each one run on purpose:
#
#   1. a fetch that fails once and works on the second attempt   -> one retry, exit 0, and both attempts printed
#   2. a fetch that fails both times, naming a coordinate only    -> exit 1, and the coordinate is in the message
#   3. a failure that names no fetch (a compile error)            -> no retry at all, the command's own exit kept
#   4. a command that works first time                            -> one attempt, no retry line
#
# The failing fetch is made by a fixture script here, not by a bad url on the network: a test that needs the
# internet to prove its retry is a test that goes red for reasons that are not the rule.
set -uo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
RETRY="$HERE/fetch-retry.sh"
[ -f "$RETRY" ] || { echo "FAIL: $RETRY is not there"; exit 1; }

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
FAILS=0
ok()   { echo "ok   $1"; }
bad()  { echo "FAIL $1"; FAILS=$((FAILS + 1)); }

# One fixture script, three behaviours, chosen by its first argument. It counts its own invocations so a test can
# prove how many attempts actually happened - "it printed the retry line" is not the same as "it ran twice".
cat > "$TMP/fetch.sh" <<'FIX'
#!/usr/bin/env bash
set -uo pipefail
MODE="$1"; COUNT_FILE="$2"
N=$(cat "$COUNT_FILE" 2>/dev/null || echo 0); N=$((N + 1)); echo "$N" > "$COUNT_FILE"
case "$MODE" in
  once)
    if [ "$N" -eq 1 ]; then
      echo "* What went wrong:"
      echo "A problem occurred configuring root project 'alhayat'."
      echo "> Could not resolve all artifacts for configuration ':classpath'."
      echo "   > Could not GET 'https://repo.maven.apache.org/maven2/org/jetbrains/kotlin/kotlin-stdlib-jdk8/1.9.20/kotlin-stdlib-jdk8-1.9.20.pom'."
      exit 1
    fi
    echo "BUILD SUCCESSFUL in 41s"; exit 0 ;;
  always)
    echo "> Could not resolve org.jetbrains.kotlin:kotlin-stdlib-jdk8:1.9.20."
    exit 1 ;;
  compile)
    echo "e: app/src/main/java/Main.kt:12:5 Unresolved reference: nope"
    exit 7 ;;
  clean)
    echo "BUILD SUCCESSFUL in 3s"; exit 0 ;;
esac
FIX
chmod +x "$TMP/fetch.sh"

# 1. a fetch that fails once, then works
: > "$TMP/c1"
out=$(bash "$RETRY" --name 'the room APK build' --wait 0 -- bash "$TMP/fetch.sh" once "$TMP/c1" 2>&1); code=$?
n=$(cat "$TMP/c1")
if [ "$code" -eq 0 ]; then ok "case 1: the run succeeded on the second attempt (exit 0)"; else bad "case 1: exit $code, expected 0"; fi
if [ "$n" -eq 2 ]; then ok "case 1: the command ran exactly twice ($n attempts)"; else bad "case 1: the command ran $n time(s), expected 2"; fi
case "$out" in
  *"attempt 1 of 2 failed fetching https://repo.maven.apache.org/maven2/org/jetbrains/kotlin/kotlin-stdlib-jdk8/1.9.20/kotlin-stdlib-jdk8-1.9.20.pom"*)
    ok "case 1: the retry line names the url that was not fetched" ;;
  *) bad "case 1: the retry line does not name the url - got: $(printf '%s' "$out" | grep 'fetch-retry' | tr '\n' '|')" ;;
esac
case "$out" in
  *"attempt 2 of 2 succeeded"*) ok "case 1: the second attempt is reported as the one that worked" ;;
  *) bad "case 1: no line says the second attempt succeeded" ;;
esac

# 2. a fetch that fails both times, and names a coordinate rather than a url
: > "$TMP/c2"
out=$(bash "$RETRY" --name 'the room APK build' --wait 0 -- bash "$TMP/fetch.sh" always "$TMP/c2" 2>&1); code=$?
n=$(cat "$TMP/c2")
if [ "$code" -eq 1 ]; then ok "case 2: both attempts failed and the wrapper exited 1"; else bad "case 2: exit $code, expected 1"; fi
if [ "$n" -eq 2 ]; then ok "case 2: the command ran exactly twice ($n attempts), not more"; else bad "case 2: the command ran $n time(s), expected 2"; fi
case "$out" in
  *"could not make: org.jetbrains.kotlin:kotlin-stdlib-jdk8:1.9.20"*)
    ok "case 2: the failure names the coordinate the fetch could not get" ;;
  *) bad "case 2: the failure message does not name the coordinate - got: $(printf '%s' "$out" | grep 'fetch-retry' | tr '\n' '|')" ;;
esac

# 3. a failure that names no fetch is not retried, and its own exit status survives
: > "$TMP/c3"
out=$(bash "$RETRY" --name 'the room APK build' --wait 0 -- bash "$TMP/fetch.sh" compile "$TMP/c3" 2>&1); code=$?
n=$(cat "$TMP/c3")
if [ "$code" -eq 7 ]; then ok "case 3: the command's own exit status (7) is what the wrapper returns"; else bad "case 3: exit $code, expected the command's 7"; fi
if [ "$n" -eq 1 ]; then ok "case 3: a compile error was run once and not retried"; else bad "case 3: the command ran $n time(s) - a non-fetch failure was retried"; fi
case "$out" in
  *"NO RETRY"*) ok "case 3: the output says in words that this was not retried, and why" ;;
  *) bad "case 3: nothing says the failure was not retried" ;;
esac

# 4. a clean first attempt costs no second one
: > "$TMP/c4"
out=$(bash "$RETRY" --name 'the room APK build' --wait 0 -- bash "$TMP/fetch.sh" clean "$TMP/c4" 2>&1); code=$?
n=$(cat "$TMP/c4")
if [ "$code" -eq 0 ] && [ "$n" -eq 1 ]; then ok "case 4: a clean first attempt ran once and exited 0"; else bad "case 4: exit $code with $n attempt(s), expected 0 and 1"; fi
case "$out" in
  *"attempt 2 of 2"*) bad "case 4: a clean run printed a second attempt" ;;
  *) ok "case 4: no second attempt was printed for a clean run" ;;
esac

if [ "$FAILS" -ne 0 ]; then
  echo "FAIL: $FAILS assertion(s) above"
  exit 1
fi
echo "PASS: fetch-retry retries a fetch once, stops at one retry, keeps a non-fetch failure's exit status, and names the url or coordinate it could not fetch on every path"
