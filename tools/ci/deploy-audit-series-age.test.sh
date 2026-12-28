#!/usr/bin/env bash
# The deployment audit's series watcher, proved both ways and in the shape it runs in.
#
# Each case runs the real entrypoint - tools/ci/deploy-audit-series-age.sh - with a series file and a fixed clock, which
# is exactly how the workflow calls it minus the API read. Nothing here imports a function or reimplements the rule.
#
# The three endings the parent asked for: a line older than the bound must red, a line inside it must pass, and a file
# that is absent or unreadable must be could-not-run. The last two are separate cases because an absent file and a
# file with no parseable line are different failures and the message has to say which one happened.
set -uo pipefail
cd "$(dirname "$0")/../.."
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
n=0; bad=0
ok() { n=$((n+1)); if [ "$2" = "$3" ]; then :; else bad=$((bad+1)); echo "FAIL $1: want [$3], got [$2]"; fi; }
has() { n=$((n+1)); if printf '%s' "$2" | grep -qF "$3"; then :; else bad=$((bad+1)); echo "FAIL $1: output does not carry [$3]"; fi; }

NOW=2026-12-29T01:00:00Z   # 03:00 local, the same instant the real fires happen

# 1. A LINE OLDER THAN THE BOUND. The 2026-12-28 stop, as it looked at 01:00Z: the newest line is 2h07m old.
printf '2026-12-28T22:52:46+0200 audit-deployments: 82/99 projects\n' > "$T/stale.txt"
OUT=$(bash tools/ci/deploy-audit-series-age.sh --series-file "$T/stale.txt" --now "$NOW" --commit abc1234); rc=$?
ok 'a line older than the bound is stale' "$rc" "1"
has 'the stale arm says STALE' "$OUT" "STALE:"
has 'the stale arm prints the line it read' "$OUT" "2026-12-28T22:52:46+0200"
has 'the stale arm prints the commit it read' "$OUT" "at commit abc1234"

# 2. A LINE INSIDE THE BOUND. Two hours old against a three-hour bound: lateness, not silence.
printf '2026-12-29T01:00:00+0200 audit-deployments: 82/99 projects\n' > "$T/fresh.txt"
OUT=$(bash tools/ci/deploy-audit-series-age.sh --series-file "$T/fresh.txt" --now "$NOW" --commit abc1234); rc=$?
ok 'a line inside the bound passes' "$rc" "0"
has 'the fresh arm says FRESH' "$OUT" "FRESH:"
has 'the fresh arm prints the age against the bound' "$OUT" "against a 180-minute bound"

# 3. THE BOUND ITSELF: exactly 180 minutes is inside, 181 is not. A bound nobody has seen bite at its edge is a bound
#    whose comparison nobody has read.
printf '2026-12-29T00:00:00+0200 audit-deployments: 82/99 projects\n' > "$T/edge.txt"
bash tools/ci/deploy-audit-series-age.sh --series-file "$T/edge.txt" --now "$NOW" >/dev/null 2>&1; rc=$?
ok 'exactly the bound is inside it' "$rc" "0"
printf '2026-12-28T23:59:00+0200 audit-deployments: 82/99 projects\n' > "$T/edge2.txt"
bash tools/ci/deploy-audit-series-age.sh --series-file "$T/edge2.txt" --now "$NOW" >/dev/null 2>&1; rc=$?
ok 'one minute past the bound is stale' "$rc" "1"

# 4. AN ABSENT FILE. Not green, not red: nobody looked.
OUT=$(bash tools/ci/deploy-audit-series-age.sh --series-file "$T/does-not-exist.txt" --now "$NOW" 2>&1); rc=$?
ok 'an absent series is could-not-run' "$rc" "3"
has 'the absent arm says COULD-NOT-RUN' "$OUT" "COULD-NOT-RUN"

# 5. A FILE WITH NO PARSEABLE LINE. An empty file, and a file whose newest line carries no timestamp.
: > "$T/empty.txt"
OUT=$(bash tools/ci/deploy-audit-series-age.sh --series-file "$T/empty.txt" --now "$NOW" 2>&1); rc=$?
ok 'an empty series is could-not-run' "$rc" "3"
printf 'audit-deployments: no timestamp here\n' > "$T/nostamp.txt"
OUT=$(bash tools/ci/deploy-audit-series-age.sh --series-file "$T/nostamp.txt" --now "$NOW" 2>&1); rc=$?
ok 'a line with no timestamp is could-not-run' "$rc" "3"
has 'the no-timestamp arm names the field it could not parse' "$OUT" "not a timestamp this reader can parse"

# 6. NO TOKEN. The API arm cannot look, so it must say so rather than read an empty series as a fresh one.
OUT=$(env -u GH_TOKEN bash tools/ci/deploy-audit-series-age.sh --now "$NOW" 2>&1); rc=$?
ok 'no token is could-not-run' "$rc" "3"

if [ "$bad" = 0 ]; then echo "deploy-audit-series-age self-test: $n passed"; exit 0; fi
echo "deploy-audit-series-age self-test: FAILED ($bad of $n)"; exit 1
