#!/usr/bin/env bash
# deploy-log-reason.sh - name the reason a site deploy stopped, from the deploy's own log.
#
#   bash tools/release/deploy-log-reason.sh reason <deploy log>
#   bash tools/release/deploy-log-reason.sh --self-test
#
# Why this exists. The site job writes its reason into a log file, and the annotation a person reads named
# the wrong thing twice in one day because the reader was a list of verdict words:
#
#   2026-12-15 run 49483778997: the log said "FEED NEWEST FAILED: 2 row(s) name an older release than
#   their family's newest" and the run said "its log names no STOP or FAIL line".
#   2026-12-15 run 49500537902: the log said "REFUSED: this deploy would change the look of
#   https://datumhq.pages.dev - 2 of 216 covered path(s) differ" and the run said the same thing again.
#
# A list of names standing in for a property fails one name at a time, and the names were never the
# property: the deploy records which gate stopped it, in its own words.
#
# So this reads the log's structure, not a vocabulary:
#   1. the deploy writes "== gate: <command>" before each gate and "== gate exit: <code>" after it, so the
#      gate that stopped the deploy is the last one whose exit is not 0. A gate that never closed (the run
#      was killed) is a failure too, and is named as unclosed rather than skipped.
#   2. inside that gate's own block the reason is the first line that reads like a verdict - an all-caps
#      lead-in ending in a colon, or a line ending in FAILED, FAIL or ERROR. A lead-in that ends in OK,
#      PASS, DONE or READY is not a reason. Failing that, the block's first line.
#   3. a log with no gate structure at all (written before the deploy recorded its gates) falls back to the
#      same verdict shape over the whole log, with VERDICT: first, and prints nothing it cannot justify.
#
# Exit: 0 a reason was named (one line on stdout), 3 nothing could be named from this log, 2 usage.
# It reads one file and writes one line. It never deploys, and never touches a site or a release.
set -uo pipefail

reason() {
  local log=${1:-}
  if [ -z "$log" ]; then echo "usage: deploy-log-reason.sh reason <deploy log>"; return 2; fi
  if [ ! -s "$log" ]; then
    echo "COULD-NOT-RUN: the deploy log '$log' is missing or empty, so no reason can be read from it"
    return 3
  fi
  local out awk_rc=0
  out=$(awk '
    function verdict(l,   lead) {
      if (l ~ /^VERDICT:/) return 1
      if (l ~ /(FAILED|FAIL|ERROR)$/) return 1
      if (l ~ /^[A-Z][A-Z0-9 _.:-]*:[[:space:]]/) {
        lead = l; sub(/:.*/, "", lead)
        if (lead ~ /(^|[ _-])(OK|PASS|DONE|READY|STARTED|SKIPPED)$/) return 0
        return 1
      }
      return 0
    }
    function pick(s,   n, lines, i, l, first) {
      n = split(s, lines, "\n")
      for (i = 1; i <= n; i++) {
        l = lines[i]; sub(/[[:space:]]+$/, "", l)
        if (l == "") continue
        if (first == "") first = l
        if (verdict(l)) return l
      }
      return first
    }
    /^== gate exit: / {
      code = $NF
      if (code + 0 != 0) { bad = gate; badblock = block; badcode = code }
      inblock = 0; block = ""; next
    }
    /^== gate: / {
      gate = $0; sub(/^== gate: /, "", gate)
      inblock = 1; block = ""; next
    }
    { all = all $0 "\n" }
    inblock { block = block $0 "\n" }
    END {
      if (inblock && gate != "") { bad = gate; badblock = block; badcode = "unclosed" }
      if (bad != "") {
        line = pick(badblock)
        if (line == "") line = "this gate printed nothing before it exited"
        printf "%s (exit %s): %s\n", bad, badcode, line
        exit 0
      }
      # No gate recorded a failing exit. Only a line that reads like a verdict may be named here: the first
      # line of a log is a header, and naming it would be the same lie in a new place.
      n = split(all, lines, "\n")
      # A deploy that refuses on its own terms says STOP: <reason>, and that line is the reason. Measured
      # 2026-12-16: the site-datum deploy printed "STOP: install/versions.json differs from HEAD." and the run
      # reported "the deploy stopped outside a gate", which named the shape and cost a round of guessing
      # across two lanes. Preferred over the generic wording, and only when the line is there: most reds
      # genuinely are outside a gate, and a reader that always claims a STOP would be the opposite failure.
      for (i = 1; i <= n; i++) if (lines[i] ~ /^STOP:[[:space:]]*[^[:space:]]/) { print "the deploy refused with its own STOP line: " lines[i]; exit 0 }
      # A verdict line can INTRODUCE its reason rather than carry it: the deploy exit trap prints
      # "VERDICT: FAIL 1 ... the last line that names a reason was:" and the reason itself is the next line.
      # Measured 2026-12-16 on run 49816529658, where the annotation the site job posted ended at "was:" and
      # the reason - "lucid/linux: FETCH FAILED ... no answer in 20000ms" - was never quoted to anybody.
      # A sentence that stops where the reason starts reads as if the instrument had looked and found nothing.
      # No apostrophes in this block: it is inside single quotes, and one would end the awk program.
      for (i = 1; i <= n; i++) if (lines[i] ~ /^VERDICT:/) {
        v = lines[i]
        if (v ~ /:[[:space:]]*$/) {
          j = 0
          for (k = i + 1; k <= n; k++) if (lines[k] ~ /[^[:space:]]/) { j = k; break }
          if (j) {
            r = lines[j]
            sub(/^[[:space:]]+/, "", r)
            print "no gate recorded a failing exit in this log; the verdict line reads: " v " " r
            exit 0
          }
          print "no gate recorded a failing exit in this log; the verdict line reads: " v " the log ends with no reason line"
          exit 0
        }
        print "no gate recorded a failing exit in this log; the verdict line reads: " v
        exit 0
      }
      # Strict on purpose: with no gate record nothing says the line is a failure, so only a line that says so in
      # its own last word is named. The colon shape is not enough here - "PAGE ASSETS: every page resolves every
      # asset it names" is a pass, and naming it would be the same lie one layer down.
      for (i = 1; i <= n; i++) { l = lines[i]; sub(/[[:space:]]+$/, "", l); if (l ~ /^[A-Z][A-Z0-9 _.:-]*(FAILED|FAIL|ERROR)(:|$)/) { print "no gate recorded a failing exit in this log; the line that reads like a verdict: " l; exit 0 } }
      exit 3
    }' "$log") || awk_rc=$?
  if [ "${awk_rc:-0}" != 0 ] || [ -z "$out" ]; then
    echo "COULD-NOT-RUN: $log records no failing gate and no line that reads like a verdict, so the reason is not in it"
    return 3
  fi
  printf '%s\n' "$out"
  return 0
}

selftest() {
  local T; T=$(mktemp -d) || { echo "SELF-TEST FAIL: no temp dir"; exit 3; }
  local n=0 bad=0 out rc
  case_() { # <name> <file> <want rc> <must contain>
    local name=$1 f=$2 want=$3 must=$4
    out=$(bash "$0" reason "$f" 2>&1) && rc=0 || rc=$?
    n=$((n+1))
    if [ "$rc" != "$want" ]; then bad=$((bad+1)); echo "SELF-TEST FAIL $name: exit $rc, wanted $want: $out"
    elif ! printf '%s' "$out" | grep -qF "$must"; then bad=$((bad+1)); echo "SELF-TEST FAIL $name: does not contain '$must': $out"
    else echo "PASS self-test: $name -> exit $rc: ${out:0:120}"; fi
  }
  # The real failure of run 49500537902, in its real shape: gates that pass, then the look guard refusing.
  cat > "$T/refused.log" <<'LOG'
== deploy.sh  started 2026-12-15T08:55:50Z at aab43fe
== gate: node tools/release/assert-feed-newest.mjs
FEED NEWEST OK: every row names the newest published release in its family.
== gate exit: 0
== gate: node tools/look-digest-guard.mjs --dir . --site https://datumhq.pages.dev
REFUSED: this deploy would change the look of https://datumhq.pages.dev - 2 of 216 covered path(s) differ and are not named for this deploy.
  tree digest 43a0e31f9a5d4820, live digest e9b9f65ad19ba3b1
  ar/privacy
    tree b5225452b7bbfde8  live (not live)
look change, needs a person: revert it, or deploy it deliberately. This guard does not deploy through a look change.
== gate exit: 1
LOG
  case_ "the look guard's REFUSED line is named" "$T/refused.log" 0 "look-digest-guard.mjs --dir . --site https://datumhq.pages.dev (exit 1): REFUSED: this deploy would change the look"
  # The same log with its exit line removed: the run was killed mid-gate. Still a failure, still named.
  grep -v '^== gate exit: 1$' "$T/refused.log" > "$T/unclosed.log"
  case_ "a gate that never closed is named as unclosed, not skipped" "$T/unclosed.log" 0 "(exit unclosed): REFUSED:"
  # A green log: every gate exited 0. This must not invent a reason.
  cat > "$T/green.log" <<'LOG'
== deploy.sh  started 2026-12-15T09:09:39Z at aab43fe
== gate: node tools/release/assert-feed-numbers.mjs
FEED ASSERT OK https://datum-dl.pages.dev/versions.json: all 24 platform numbers resolve from the feed
== gate exit: 0
== gate: node tools/release/check-status-labels.mjs
ok [status labels] 8 label(s) across 4 product(s) and 2 language(s) agree
== gate exit: 0
== deploy: deployed
LOG
  case_ "a green log names no reason" "$T/green.log" 3 "COULD-NOT-RUN"
  # A gate that could not measure is not a failure: named with its exit code, so a reader can tell them apart.
  printf '== gate: node tools/release/assert-feed-newest.mjs\nCOULD-NOT-RUN: the releases API answered 403\n== gate exit: 3\n' > "$T/cnr.log"
  case_ "a gate that could not measure is named with its exit code" "$T/cnr.log" 0 "assert-feed-newest.mjs (exit 3): COULD-NOT-RUN"
  # No gate structure at all: the older log shape, with the verdict on its own line.
  printf 'building\nthe feed is older than the release\nFEED NEWEST FAILED: 2 row(s) name an older release than their family newest\n' > "$T/flat.log"
  case_ "a log with no gates still has its verdict named" "$T/flat.log" 0 "FEED NEWEST FAILED"
  printf 'VERDICT: FAIL 1 the tree is not the commit this run was created for\n' > "$T/verdict.log"
  case_ "the canonical VERDICT line is preferred" "$T/verdict.log" 0 "VERDICT: FAIL 1"
  # Run 49816529658's real log: the verdict line introduces the reason on the next line, and the annotation
  # posted to the run ended at "was:" without it. The continuation is the reason and it is quoted.
  cat > "$T/verdict-intro.log" <<'LOG'
== deploy.sh  started 2026-12-16T14:38:35Z at 3899f8b
VERDICT: FAIL 1 the deploy stopped outside a gate, so no gate recorded a failing exit; the log's last line that names a reason was:
      lucid/linux: FETCH FAILED https://aethon-dl.aethongroup.workers.dev/latest/lucid/linux - no answer in 20000ms
LOG
  case_ "a verdict that introduces its reason quotes the line after it" "$T/verdict-intro.log" 0 "no answer in 20000ms"
  # And when nothing follows, it says so in those words instead of stopping at the colon.
  printf 'VERDICT: FAIL 1 the deploy stopped outside a gate; the log last line that names a reason was:\n\n' > "$T/verdict-empty.log"
  case_ "a verdict with nothing after it says the log ends with no reason line" "$T/verdict-empty.log" 0 "the log ends with no reason line"
  # The real refusal of run 49750687207: the deploy stopped on its own terms, with a STOP line and no gate
  # exit to read. The STOP line is the reason and it is named as one.
  cat > "$T/stop.log" <<'LOG'
== deploy.sh  started 2026-12-16T08:22:16Z at 96a0ffc
pins compared in install/versions.json: 24 row(s)
STOP: install/versions.json differs from HEAD.
  2 row(s) differ, by product and platform:
    lucid/mac: this build lucid-desktop-v1.10.65, HEAD lucid-desktop-v1.10.64
LOG
  case_ "a deploy's own STOP line is named as the reason" "$T/stop.log" 0 "STOP: install/versions.json differs from HEAD."
  # And the other direction: a log with no STOP line must still get the generic wording, not a STOP.
  printf 'building\nsomething else went wrong\n' > "$T/nostop.log"
  case_ "a log with no STOP line is not made to name one" "$T/nostop.log" 3 "COULD-NOT-RUN"
  # A gate that failed and printed only detail: the gate itself is named, with its first line.
  printf '== gate: node tools/x.mjs\n  some indented detail\n== gate exit: 1\n' > "$T/detail.log"
  case_ "a gate that printed only detail still names the gate" "$T/detail.log" 0 "node tools/x.mjs (exit 1):   some indented detail"
  : > "$T/empty.log"
  case_ "an empty log is could-not-run, never a pass" "$T/empty.log" 3 "missing or empty"
  # The plant: benign all-caps lines, every gate green. Must not be read as a reason.
  printf '== gate: node tools/release/assert-lang-count.mjs\nLANG COUNT OK: 98 packs\n== gate exit: 0\n== gate: node tools/gen-api-routes.mjs --check\napi routes OK: 21 route(s)\n== gate exit: 0\n' > "$T/benign.log"
  case_ "benign all-caps lines are not a reason" "$T/benign.log" 3 "COULD-NOT-RUN"
  # The other plant: a log that only ever says a gate passed must not name that gate.
  printf '== gate: node tools/gen-api-routes.mjs --check\napi routes OK: 21 route(s)\n== gate exit: 0\nDONE: 12 gates\n' > "$T/passed.log"
  case_ "a log that only names passes names nothing" "$T/passed.log" 3 "COULD-NOT-RUN"
  rm -rf "$T"
  if [ "$bad" = 0 ]; then echo "SELF-TEST PASS: $n cases - the failing gate is read from the log's own gate exits, its own verdict line is named, a green log names nothing, a killed run is not skipped, and a pass is never read as a reason"; exit 0; fi
  echo "SELF-TEST FAILED: $bad of $n cases did not behave"; exit 1
}

case "${1:-}" in
  --self-test) selftest ;;
  reason) shift; reason "$@" ;;
  *) echo "usage: deploy-log-reason.sh reason <deploy log> | --self-test"; exit 2 ;;
esac
