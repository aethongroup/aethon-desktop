#!/usr/bin/env bash
# EVERY *.test.sh IN A DIRECTORY, RUN BY DISCOVERY RATHER THAN BY A LIST SOMEBODY REMEMBERS TO EDIT.
#
# Measured 2027-01-01 and again on 2027-01-02: two suites in this directory were proved by hand and wired to
# nothing - chain-callable.test.sh (which would have caught the four desk legs GitHub refused to run) and
# route-freshness's 65 self-test cases (which would have caught a generator clock reading the wrong fact). A suite
# nobody runs is a comment, and a list of suites is a list that goes stale the moment somebody adds a file.
#
# So this finds them. Three refusals, each of them a way the coverage can quietly disappear:
#   - no tests found at all is a failure, not a pass: a renamed directory or a changed suffix would otherwise
#     disable everything and report success;
#   - a test that cannot be run is a failure, not a skip;
#   - a test that does not finish inside the per-test ceiling is a failure, because a hung suite and a passing one
#     look the same in a green run.
#
# Usage: run-all-tests.sh [directory]   (default: tools/release, relative to the repository root)
set -uo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
dir="${1:-$here}"
case "$dir" in /*) ;; *) dir="$repo/$dir" ;; esac
ceiling="${TEST_CEILING_SECONDS:-300}"

[ -d "$dir" ] || { echo "FAIL: $dir is not a directory, so there is nothing to discover and no suite was run"; exit 1; }
mapfile -t tests < <(find "$dir" -maxdepth 1 -name '*.test.sh' -type f | sort)
if [ "${#tests[@]}" -eq 0 ]; then
  echo "FAIL: no *.test.sh under $dir - a discovery step that finds nothing must be red, because a renamed directory or a changed suffix would otherwise turn every suite off and report success"
  exit 1
fi

echo "running ${#tests[@]} test(s) from $dir"
failed=0; passed=0; names=()
for t in "${tests[@]}"; do
  name="$(basename "$t")"
  start=$(date -u +%s)
  out=$(timeout "$ceiling" bash "$t" 2>&1); rc=$?
  took=$(( $(date -u +%s) - start ))
  if [ "$rc" -eq 0 ]; then
    printf '  PASS %-40s %ss\n' "$name" "$took"; passed=$((passed+1)); names+=("$name")
  else
    if [ "$rc" -eq 124 ]; then
      printf '  FAIL %-40s %ss - it did not finish inside the %ss ceiling, which is not a pass\n' "$name" "$took" "$ceiling"
    else
      printf '  FAIL %-40s %ss - exit %s\n' "$name" "$took" "$rc"
    fi
    printf '%s\n' "$out" | tail -25 | sed 's/^/      /'
    failed=$((failed+1))
  fi
done

echo
echo "SUMMARY: $passed passed, $failed failed, ${#tests[@]} discovered in $dir"
if [ "${#names[@]}" -gt 0 ]; then
  echo "RAN: ${names[*]}"
fi
if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
  {
    echo "### $passed passed, $failed failed, ${#tests[@]} discovered in \`$dir\`"
    echo
    printf -- '- %s\n' "${names[@]}"
  } >> "$GITHUB_STEP_SUMMARY"
fi
[ "$failed" -eq 0 ] || exit 1
