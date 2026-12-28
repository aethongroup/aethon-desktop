#!/usr/bin/env bash
# payload-freshness-verdict.sh - what payload-freshness.sh's exit code MEANS, in one place and with cases.
#
# WHY. The step in release-payload.yml read exit 1 as "what this tree would pack is not what the site serves".
# payload-freshness.sh exits 1 for a real disagreement AND a bash error exits 1 too, so a crash was reported as
# a freshness disagreement - an exit code that means two things must never decide alone. The evidence is the
# line the gate printed: it prints `FAIL: ...` for a disagreement and `COULD-NOT-RUN: ...` for a could-not-run.
#
# usage: payload-freshness-verdict.sh <rc> <output-file> [--allow-unmeasured]
# Exit: 0 pack (measured, or unmeasured and allowed), 1 refuse, 3 refuse-because-unmeasured (the caller turns
#       this into the warning + env writes when --allow-unmeasured was given, and into a refusal when not).
set -uo pipefail

RC="${1:-}"; OUT="${2:-}"; ALLOW=0
for a in "$@"; do [ "$a" = "--allow-unmeasured" ] && ALLOW=1; done

decide() {
  local rc="$1" out="$2" allow="$3" fail reason
  case "$rc" in
    0) printf 'FRESH: the tree and the site agree, so the payload may be packed\n'; return 0 ;;
    1)
      fail=$(grep -m1 '^FAIL:' "$out" 2>/dev/null || true)
      if [ -n "$fail" ]; then
        printf '::error::refusing to pack: what this tree would pack is not what the site serves (above, both hashes). The gate said: %s\n' "${fail#FAIL: }"
        return 1
      fi
      # EXIT 1 WITH NO FAIL LINE IS A CRASH, NOT A DISAGREEMENT. Nothing may claim the tree and the site
      # disagree when the gate never said so, and nothing may pack on it either.
      printf '::error::refusing to pack: the freshness check exited 1 and printed no FAIL line, which is how it crashes - nothing here says the tree and the site disagree, and nothing here vouches for what this payload would pack. Read the output above.\n'
      return 3 ;;
    3)
      reason=$(grep -m1 -E '^COULD-NOT-RUN' "$out" 2>/dev/null || true)
      [ -n "$reason" ] || reason="the freshness check exited 3 without a sentence naming why"
      reason="${reason#COULD-NOT-RUN: }"
      if [ "$allow" = 1 ]; then
        printf '::warning::PACKING UNMEASURED: %s\n' "$reason"
        return 0
      fi
      printf '::error::refusing to pack: the freshness check could not measure the tree against the site, so nothing can vouch for what this payload packs. %s. Fix the tree or the site build id and re-run; packing unmeasured is possible only with allow_unmeasured_payload=true, and then the reason is recorded in the manifest and the release body.\n' "$reason"
      return 1 ;;
    *) printf '::error::payload-freshness.sh exited %s, which is not one of its three endings, so nothing here vouches for what this payload would pack\n' "$rc"; return 3 ;;
  esac
}

if [ "${1:-}" = "--self-test" ]; then
  F=0; T=$(mktemp -d)
  printf 'FAIL: 3 file(s) differ and 0 are not served, under the same build id vabc\n' > "$T/fail.txt"
  printf 'COULD-NOT-RUN: the deployment could not be read\n' > "$T/cnr.txt"
  printf 'line one\ngrep: no such file\n' > "$T/crash.txt"
  : > "$T/empty.txt"
  check() { local label="$1" rc="$2" f="$3" allow="$4" want="$5" needle="$6" got out
    out=$(decide "$rc" "$f" "$allow"); got=$?
    if [ "$got" != "$want" ] || ! printf '%s' "$out" | grep -qF "$needle"; then
      echo "SELF-TEST FAIL: $label -> exit $got (wanted $want), said: $out"; F=$((F+1)); else echo "PASS: $label -> exit $got"; fi }
  check "agree" 0 "$T/empty.txt" 0 0 "may be packed"
  check "a named disagreement" 1 "$T/fail.txt" 0 1 "3 file(s) differ"
  check "a crash with no FAIL" 1 "$T/crash.txt" 0 3 "printed no FAIL line"
  check "could-not-run, not allowed" 3 "$T/cnr.txt" 0 1 "could not measure the tree"
  check "could-not-run, allowed" 3 "$T/cnr.txt" 1 0 "PACKING UNMEASURED"
  check "an unexpected code" 2 "$T/empty.txt" 0 3 "not one of its three endings"
  rm -rf "$T"; echo "self-test: $((6-F))/6 cases passed"; [ "$F" = 0 ] || exit 1; exit 0
fi

decide "$RC" "$OUT" "$ALLOW"
