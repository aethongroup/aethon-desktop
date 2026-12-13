#!/usr/bin/env bash
# Does a launcher's grid name an app that is not the launcher's own?
#
# CORTEX is a launcher shell: MainActivity exposes OmniNative.listApps() and getIcon(), and the page
# renders what comes back as tiles. Nothing had ever executed it - the web build degrades silently to "no
# phone apps" in a browser, so a broken bridge and a working one produce the same artifact, and a
# screenshot cannot tell them apart either: the page carries its own os-dock and its bundle has Phone,
# Messages and Camera in it, so a page-drawn dock looks exactly like a working listApps.
#
# The dump can tell them apart. This reads the labels out of the uiautomator dump and requires at least
# one that is not in the product's own catalogue and is not the product's own package - a label the page
# did not have of its own, which on a launcher shell came from the device. It prints the device's package
# list beside the answer so the one label can be checked against it.
#
# Exit 0 at least one tile names an app the launcher did not have of its own
#      1 every tile is the launcher's own, or there were no tiles - the bridge returned nothing
#      3 the dump could not be read, so nothing was compared
#
# usage: native-apps-row.sh --dump ev/ui-home.xml --catalogue FILE [--pkg com.aethon.omniverse]
#        native-apps-row.sh --self-test
set -uo pipefail
if [ "${1:-}" = "--self-test" ]; then
  # The fixture rule: every refusal carries a case that makes it fail, and the suite proves itself by
  # taking the refusal out and requiring the case to go red.
  ST=$(mktemp -d); trap 'rm -rf "$ST"' EXIT
  PASSED=0; FAILED=0
  cat > "$ST/cat.txt" <<'CAT'
Own App
Another Own
CAT
  dump() { # <file> <label>...
    local f=$1; shift
    { echo '<?xml version="1.0" encoding="UTF-8"?><hierarchy>'
      for l in "$@"; do printf '<node text="%s"/>\n' "$l"; done
      echo '</hierarchy>'; } > "$f"
  }
  case_run() { # <name> <want_rc> <want_word> <args...>
    local name=$1 want=$2 word=$3; shift 3
    local out rc
    out=$(bash "$0" "$@" 2>&1); rc=$?
    if [ "$rc" = "$want" ] && printf '%s' "$out" | grep -qE "$word"; then
      PASSED=$((PASSED+1)); echo "selftest ok: $name"
    else
      FAILED=$((FAILED+1)); echo "selftest FAIL: $name (wanted exit $want and /$word/, got exit $rc)"
      printf '%s\n' "$out" | tail -3 | sed 's/^/    /'
    fi
  }
  dump "$ST/foreign.xml" "Own App" "Camera" "Settings"
  case_run "a label outside the catalogue is a pass" 0 "PASS" --dump "$ST/foreign.xml" --catalogue "$ST/cat.txt"
  dump "$ST/own.xml" "Own App" "Another Own" "Sign in"
  printf 'Sign in\n' >> "$ST/cat.txt"
  case_run "a grid of the launcher's own names is a failure" 1 "FAIL" --dump "$ST/own.xml" --catalogue "$ST/cat.txt"
  case_run "a dump that is not there is COULD-NOT-RUN" 3 "COULD-NOT-RUN" --dump "$ST/nope.xml" --catalogue "$ST/cat.txt"
  echo 'not a dump' > "$ST/junk.xml"
  case_run "a file that is not a dump is COULD-NOT-RUN" 3 "COULD-NOT-RUN" --dump "$ST/junk.xml" --catalogue "$ST/cat.txt"
  # The suite proves itself: with the PASS branch's exit taken out, the foreign case must go red.
  sed 's/^  exit 0$/  exit 1/' "$0" > "$ST/neutered.sh"
  if cmp -s "$0" "$ST/neutered.sh"; then
    FAILED=$((FAILED+1)); echo "selftest FAIL: the pass branch could not be taken out, so the suite cannot prove it tests it"
  else
    out=$(bash "$ST/neutered.sh" --dump "$ST/foreign.xml" --catalogue "$ST/cat.txt" 2>&1); rc=$?
    if [ "$rc" = 1 ]; then PASSED=$((PASSED+1)); echo "selftest ok: with the pass branch removed the foreign case goes red, so the case tests it"
    else FAILED=$((FAILED+1)); echo "selftest FAIL: with the pass branch removed the foreign case still passed (exit $rc)"; fi
  fi
  echo
  if [ "$FAILED" = 0 ]; then echo "PASS self-test: $PASSED cases, and the suite fails when the branch it proves is taken out"; exit 0; fi
  echo "FAIL self-test: $FAILED case(s) wrong"; exit 1
fi
DUMP=""; CAT=""; PKG="com.aethon.omniverse"
while [ $# -gt 0 ]; do
  case "$1" in
    --dump) DUMP=${2:-}; shift 2 ;;
    --catalogue) CAT=${2:-}; shift 2 ;;
    --pkg) PKG=${2:-}; shift 2 ;;
    *) echo "usage: native-apps-row.sh --dump FILE --catalogue FILE [--pkg PACKAGE]" >&2; exit 2 ;;
  esac
done
[ -n "$DUMP" ] && [ -n "$CAT" ] || { echo "usage: native-apps-row.sh --dump FILE --catalogue FILE [--pkg PACKAGE]" >&2; exit 2; }
if [ ! -s "$DUMP" ]; then
  echo "COULD-NOT-RUN: no dump at $DUMP, so what the grid names was not read"; exit 3
fi
grep -q '<hierarchy' "$DUMP" || { echo "COULD-NOT-RUN: $DUMP is not a uiautomator dump, so what the grid names was not read"; exit 3; }
[ -s "$CAT" ] || { echo "COULD-NOT-RUN: the catalogue $CAT is missing, so nothing says which tiles are the launcher's own"; exit 3; }

LABELS=$(python3 - "$DUMP" <<'PY'
import html, re, sys
x = open(sys.argv[1], encoding='utf-8', errors='replace').read()
seen, out = set(), []
for raw in re.findall(r'\btext="([^"]*)"', x):
    t = html.unescape(raw).strip()
    if len(t) < 2 or t in seen:
        continue
    seen.add(t); out.append(t)
print('\n'.join(out))
PY
)
[ -n "$LABELS" ] || { echo "COULD-NOT-RUN: the dump carries no text at all, so the grid was not read"; exit 3; }

OWN=$(grep -v '^#' "$CAT" | sed 's/[[:space:]]*$//' | grep -c . )
FOREIGN=""
while IFS= read -r t; do
  [ -n "$t" ] || continue
  case "$t" in *[0-9][0-9]:[0-9][0-9]*|*%|*[0-9]) continue ;; esac
  if grep -qxF "$t" <(grep -v '^#' "$CAT" | sed 's/[[:space:]]*$//'); then continue; fi
  [ "$t" = "$PKG" ] && continue
  FOREIGN="$FOREIGN$t"$'\n'
done <<< "$LABELS"

echo "--- labels in the dump: $(printf '%s\n' "$LABELS" | grep -c .) ($OWN of them are the launcher's own)"
echo "--- device packages, for checking a label against:"
adb shell pm list packages 2>/dev/null | tr -d '\r' | sed 's/^package://' | sort | head -20 | sed 's/^/    /' || true
if [ -n "${FOREIGN//[$'\n']/}" ]; then
  echo "PASS: the grid names app(s) the launcher did not have of its own, so listApps() returned them:"
  printf '%s' "$FOREIGN" | grep -v '^$' | sed 's/^/    /'
  exit 0
fi
echo "FAIL: every tile in the dump is a name the launcher's own catalogue carries (or its own package). On a launcher shell that means listApps() returned nothing, so the bridge is broken on this device and the grid is the page's own catalogue wearing a launcher's clothes."
exit 1
