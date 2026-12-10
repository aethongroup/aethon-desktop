#!/usr/bin/env bash
# pre-push-consistency.sh - the cheap local half of the consistency gates, run before the commit lands.
#
# Why: on 10 Dec the same family of gates went red on sixteen consecutive pushes - i18n source, i18n
# half-strings, LUCID served i18n, LUCID brand names, PRISM page integrity, the deployed console, LUCID
# site guard - about 35 of 120 failures in a day. Those were not 35 problems and not eight broken gates.
# They were one change per push that moved a string, a brand name or a console copy without moving
# everything that has to agree with it, caught correctly and caught too late: after the push, in the fleet.
#
# This runs the same rules the gates run, by calling the gates' own scripts rather than restating them - a
# copy of a rule is a second truth that drifts. It is only the rules that need no network, no emulator and
# no build, because a check that takes minutes is a check that gets skipped.
#
#   bash tools/ci/pre-push-consistency.sh              # everything cheap
#   bash tools/ci/pre-push-consistency.sh --only i18n  # the rules whose name contains "i18n"
#   bash tools/ci/pre-push-consistency.sh --list       # what it would run
#
# Endings, from tools/gate/codes.json: 0 every rule passed, 1 at least one failed (the commit should not
# land), 3 a tool this needs is not here, so nothing was measured.
set -uo pipefail
HERE=$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
cd "$ROOT" || { echo "FAIL: cannot reach the repo root from $HERE"; exit 1; }

ONLY=
while [ $# -gt 0 ]; do
  case $1 in
    --self-test)
      # Does this runner actually fail when a rule fails, and pass when it passes? A runner that reported
      # PASS for everything would look exactly like a clean tree, which is the failure it exists to prevent.
      d=$(mktemp -d) || { echo "self-test: no temp dir"; exit 3; }
      printf 'a rule that passes|true\na rule that fails|false\na rule that says why it failed|sh -c "echo FAIL: the reason, in words; exit 1"\n' > "$d/rules"
      out=$(RULES_FILE="$d/rules" bash "$0" 2>&1); rc=$?
      bad=0
      [ "$rc" -eq 1 ] || { echo "self-test FAILED: two of three rules failing exited $rc, not 1"; bad=1; }
      printf '%s' "$out" | grep -q '^PASS  a rule that passes' || { echo "self-test FAILED: a passing rule was not reported as passing"; bad=1; }
      printf '%s' "$out" | grep -q '^FAIL  a rule that fails' || { echo "self-test FAILED: a failing rule was not reported as failing"; bad=1; }
      printf '%s' "$out" | grep -q 'the reason, in words' || { echo "self-test FAILED: a rule's own reason was not passed through"; bad=1; }
      printf '%s' "$out" | grep -q '2 of 3 rule(s) failed' || { echo "self-test FAILED: the count of failures is wrong"; bad=1; }
      rm -rf "$d"
      [ "$bad" -eq 0 ] && echo "self-test passed: a passing rule passes, a failing rule fails, a rule's own reason reaches the lane, the count is right, and the run exits 1 so the commit stops"
      exit "$bad"
      ;;
    --only) ONLY=$2; shift 2 ;;
    --list) LIST=1; shift ;;
    *) echo "unknown argument: $1"; exit 2 ;;
  esac
done

# name | command. Names are stable because --only matches on them and a lane's habit keys on them.
# RULES_FILE exists for the self-test only: it points the runner at rules it can watch fail and pass, so
# the runner's own endings are proved rather than assumed.
rules() {
  if [ -n "${RULES_FILE:-}" ]; then cat "$RULES_FILE"; return 0; fi
  cat <<'RULES'
i18n-source: no generated pack .js is tracked|node tools/i18n/pack_source.mjs tracked --tree prism/desk-src/app
i18n-source: every pack key exists in the English source|python3 tools/i18n/source-gate.py
i18n-half-strings: cortex pack keys are the English keys|node tools/release/i18n-key-identity.mjs --dir cortex/desk-src/app/i18n --ref en.json
i18n-half-strings: cortex pack keys are the English keys, by count|node tools/release/i18n-key-identity.mjs --dir cortex/desk-src/app/i18n --by-count --ext json
i18n-half-strings: cortex packs hold no English sentence|node tools/release/i18n-english-words.mjs --dir cortex/desk-src/app/i18n
i18n-half-strings: prism pack keys are the English keys, by count|node tools/release/i18n-key-identity.mjs --dir prism/desk-src/app/i18n --by-count --ext json
i18n-half-strings: prism packs hold no English sentence|node tools/release/i18n-english-words.mjs --dir prism/desk-src/app/i18n
i18n-half-strings: lucid packs hold no English sentence|node tools/release/i18n-english-words.mjs --dir lucid-web/i18n
i18n-half-strings: eon pack keys are the English keys, by count|node tools/release/i18n-key-identity.mjs --dir eon-android-src/www/i18n --by-count --ext js
i18n-half-strings: eon packs hold no English sentence|node tools/release/i18n-english-words.mjs --dir eon-android-src/www/i18n
brand-names: lucid packs translate no brand name outside the recorded debt|node tools/i18n-pack-gate.mjs --web lucid-web --all --brands
page-integrity: prism's inline script compiles and its cache name is a real build number|node tools/release/page-integrity.mjs prism/desk-src/app
build-id: a tree that must carry its id carries the id its own bytes derive|node tools/release/tree-carries-its-id.mjs
# Two derived artifacts that went red in the fleet on 2026-12-11 within ninety seconds of each other,
# from two different commits: cortex added /fonts/ to index.html without regenerating _routes.json,
# and the console's tree stopped rebuilding the bytes provenance.json records. Both are offline,
# both are cheap, and both name the command that fixes them - a hook that says "inconsistent" at
# 1am costs ten minutes; one that names the command costs ten seconds.
routes-current: cortex's _routes.json is what its tree produces|node cortex/site-src/tools/gen-routes.mjs --check || { echo "FAIL: run node cortex/site-src/tools/gen-routes.mjs from the repo root, then commit cortex/site-src/public/_routes.json"; exit 1; }
console-rebuilds: ident-console's tree rebuilds the bytes provenance records|cd ident-console && node build.mjs || { echo "FAIL: run node ident-console/build.mjs; if you changed the console, deploy and commit the ident-console/provenance.json the deploy writes"; exit 1; }
pipe-status: a pipeline used as a verdict reads the command it means to read|python3 tools/ci/lint-pipe-status.py
RULES
}

if [ "${LIST:-}" = "1" ]; then
  # comments carry the why; the runner skips them, so the list must too
  rules | while IFS='|' read -r name cmd; do case $name in ''|'#'*) continue ;; esac; echo "$name"; done
  exit 0
fi

command -v node >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no node here, so none of these rules could be read"; exit 3; }
command -v python3 >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no python3 here, so the i18n source rule could not be read"; exit 3; }

ran=0; failed=0; failed_names=
TMP=$(mktemp -d) || { echo "COULD-NOT-RUN: no temp dir"; exit 3; }
trap 'rm -rf "$TMP"' EXIT
while IFS='|' read -r name cmd; do
  case $name in ''|'#'*) continue ;; esac
  [ -n "$ONLY" ] && case $name in *"$ONLY"*) ;; *) continue ;; esac
  ran=$((ran + 1))
  # 3 seconds of the lane's time is the budget per rule; a rule that needs more is a build, not a check.
  if timeout 300 bash -c "$cmd" > "$TMP/out" 2>&1; then
    printf 'PASS  %s\n' "$name"
  else
    rc=$?
    failed=$((failed + 1)); failed_names="$failed_names
  - $name"
    printf 'FAIL  %s\n' "$name"
    # The gate's own words, not a summary of them: the reason is what the lane acts on. A rule that cannot
    # say why it failed is not a check, so an empty output is reported as such rather than left blank.
    if [ -s "$TMP/out" ]; then
      grep -E 'FAIL|Error|error|missing|tracked|differ' "$TMP/out" | head -4 | sed 's/^/      /'
      [ "$(grep -cE 'FAIL|Error|error|missing|tracked|differ' "$TMP/out")" -gt 4 ] && sed -n '$p' "$TMP/out" | sed 's/^/      /'
    else
      echo "      (it exited $rc and printed nothing, so it did not say why)"
    fi
  fi
done < <(rules)

echo
if [ "$ran" -eq 0 ]; then echo "nothing matched --only '$ONLY'"; exit 2; fi
if [ "$failed" -gt 0 ]; then
  printf 'RESULT: %s of %s rule(s) failed, and these are the ones the fleet would have caught after the push:%s\n' "$failed" "$ran" "$failed_names"
  echo "Fix the tree, or fix what has to agree with it, then commit. Nothing here needs the network."
  exit 1
fi
printf 'RESULT: all %s cheap consistency rule(s) passed - the strings, the brand names and the build id in this tree agree with each other.\n' "$ran"
exit 0
