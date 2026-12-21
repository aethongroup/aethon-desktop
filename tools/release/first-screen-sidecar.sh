#!/usr/bin/env bash
# A first-screen frame names the build it came from, or it is not evidence about a product.
#
# On 2026-12-14 a first-screen verdict was passed on LUCID Island from a candidate APK whose screen was not
# the screen on main: the words in that frame were "LUCID", an empty field and "START THE ISLAND", and the
# tree on main builds a page with a status line, a start/stop row, now playing, a timer and two more
# controls. The frame was real and the judgement was real; what was missing was the one fact that would have
# stopped it - which commit produced those bytes. A person judged a product by a build that was not the
# product, and nothing in the evidence could say so.
#
# So a first screen is reported with its provenance attached, produced from the artifacts rather than typed:
# the commit the harness built at, the APK's own package, versionName and versionCode read out of its
# badging, its sha256, and the text nodes actually on the glass. If the badging or the dump is missing this
# exits 3 - an absent reading is not an empty screen, and the two must never look the same.
#
# usage: first-screen-sidecar.sh --badging FILE --dump FILE --apk FILE --out FILE [--commit SHA]
#        first-screen-sidecar.sh --selftest
set -u

write_sidecar() { # badging dump apk out commit
  local badging="$1" dump="$2" apk="$3" out="$4" commit="$5" pkg ver vcode sha
  pkg=$(sed -n "s/^package: name='\([^']*\)'.*/\1/p" "$badging" 2>/dev/null | head -1)
  ver=$(sed -n "s/.*versionName='\([^']*\)'.*/\1/p" "$badging" 2>/dev/null | head -1)
  vcode=$(sed -n "s/.*versionCode='\([^']*\)'.*/\1/p" "$badging" 2>/dev/null | head -1)
  sha=$(sha256sum "$apk" 2>/dev/null | cut -d' ' -f1)
  {
    printf '{\n'
    printf '  "commit": "%s",\n' "${commit:-unknown}"
    printf '  "package": "%s",\n' "$pkg"
    printf '  "versionName": "%s",\n' "$ver"
    printf '  "versionCode": "%s",\n' "$vcode"
    printf '  "apk_sha256": "%s",\n' "$sha"
    printf '  "text_on_the_glass": ['
    # Every non-empty text node in the dump, in document order. Empty nodes are the emptiness a person sees,
    # so they are counted rather than listed - a list of empty strings says nothing and hides the count.
    local first=1 t empties=0
    while IFS= read -r t; do
      if [ -z "$t" ]; then empties=$((empties+1)); continue; fi
      [ "$first" = 1 ] || printf ', '
      printf '"%s"' "$(printf '%s' "$t" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g')"
      first=0
    done < <(grep -o 'text="[^"]*"' "$dump" 2>/dev/null | sed -e 's/^text="//' -e 's/"$//')
    printf '],\n'
    printf '  "empty_text_nodes": %d\n' "$empties"
    printf '}\n'
  } > "$out"
  printf 'first screen: %s %s (versionCode %s) at commit %s, apk sha256 %s\n' \
    "$pkg" "$ver" "$vcode" "${commit:-unknown}" "${sha:-unreadable}"
}

if [ "${1:-}" = "--selftest" ]; then
  T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
  FAILS=0; CASES=0
  printf "package: name='dev.lucid.island' versionCode='1' versionName='1.0.0'\n" > "$T/badging.txt"
  printf '<node text="LUCID"/><node text=""/><node text="START THE ISLAND"/><node text=""/>\n' > "$T/ui.xml"
  printf 'not-an-apk' > "$T/app.apk"
  CASES=$((CASES+1))
  if bash "${BASH_SOURCE[0]}" --badging "$T/badging.txt" --dump "$T/ui.xml" --apk "$T/app.apk" --out "$T/s.json" --commit abc1234 >/dev/null 2>&1 \
     && grep -q '"commit": "abc1234"' "$T/s.json" && grep -q '"versionName": "1.0.0"' "$T/s.json" \
     && grep -q '"START THE ISLAND"' "$T/s.json" && grep -q '"empty_text_nodes": 2' "$T/s.json"; then
    echo "PASS: a complete reading names the commit, the version, the text on the glass and the empty count"
  else
    echo "FAIL: a complete reading did not produce the sidecar it promises"; FAILS=$((FAILS+1))
  fi
  # Each case names the reason it expects, not just the exit code: three of the four refusals here are
  # COULD-NOT-RUN at exit 3, so "it exited 3" cannot tell a missing badging from a missing dump, and a case
  # that cannot tell them apart proves neither. The old code also read $? after an if/else, which is the
  # status of the compound, not of the command it meant to measure.
  CASES=$((CASES+1))
  out=$(bash "${BASH_SOURCE[0]}" --badging "$T/none.txt" --dump "$T/ui.xml" --apk "$T/app.apk" --out "$T/s2.json" 2>&1); rc=$?
  if [ "$rc" != 3 ]; then echo "FAIL: a missing badging exited $rc, not 3"; FAILS=$((FAILS+1))
  elif ! printf '%s' "$out" | grep -qF 'COULD-NOT-RUN [no-badging]'; then
    echo "FAIL: a missing badging was refused, but not by [no-badging]: $out"; FAILS=$((FAILS+1))
  else echo "PASS: a missing badging is could-not-run [no-badging], not an empty screen"; fi
  CASES=$((CASES+1))
  out=$(bash "${BASH_SOURCE[0]}" --badging "$T/badging.txt" --dump "$T/none.xml" --apk "$T/app.apk" --out "$T/s3.json" 2>&1); rc=$?
  if [ "$rc" != 3 ]; then echo "FAIL: a missing dump exited $rc, not 3"; FAILS=$((FAILS+1))
  elif ! printf '%s' "$out" | grep -qF 'COULD-NOT-RUN [no-dump]'; then
    echo "FAIL: a missing dump was refused, but not by [no-dump]: $out"; FAILS=$((FAILS+1))
  else echo "PASS: a missing dump is could-not-run [no-dump]"; fi
  echo
  if [ "$FAILS" -gt 0 ]; then echo "FAIL: $FAILS of $CASES cases do not hold"; exit 1; fi
  echo "PASS: all $CASES cases hold"
  exit 0
fi

BADGING=""; DUMP=""; APK=""; OUT=""; COMMIT="${GITHUB_SHA:-}"
while [ $# -gt 0 ]; do
  case "$1" in
    --badging) BADGING="$2"; shift 2 ;;
    --dump) DUMP="$2"; shift 2 ;;
    --apk) APK="$2"; shift 2 ;;
    --out) OUT="$2"; shift 2 ;;
    --commit) COMMIT="$2"; shift 2 ;;
    *) echo "unknown argument: $1"; exit 3 ;;
  esac
done
[ -n "$BADGING" ] && [ -f "$BADGING" ] || { echo "COULD-NOT-RUN [no-badging]: no badging at ${BADGING:-<none>}, so the build's own package and version were not read and a first screen cannot be named"; exit 3; }
[ -n "$DUMP" ] && [ -f "$DUMP" ] || { echo "COULD-NOT-RUN [no-dump]: no UI dump at ${DUMP:-<none>}, so what was on the glass was not read"; exit 3; }
[ -n "$APK" ] && [ -f "$APK" ] || { echo "COULD-NOT-RUN [no-apk]: no APK at ${APK:-<none>}, so the bytes a frame came from are unknown"; exit 3; }
[ -n "$OUT" ] || { echo "COULD-NOT-RUN [no-out]: no --out, so there is nowhere to write the sidecar"; exit 3; }
write_sidecar "$BADGING" "$DUMP" "$APK" "$OUT" "$COMMIT"
