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
#   bash tools/ci/pre-push-consistency.sh              # everything cheap, whole repo
#   bash tools/ci/pre-push-consistency.sh --changed     # only what this push touches (base origin/main)
#   bash tools/ci/pre-push-consistency.sh --changed <sha>
#   bash tools/ci/pre-push-consistency.sh --only i18n  # the rules whose name contains "i18n"
#
# ONE GATE PER WORKTREE AT A TIME. Measured 2026-12-24: a second gate started in the same clone while the
# first was still running made the runner report that a rule had "rewrote the tree it reads" and named 96
# i18n packs - two runs sharing one working tree and one .git/gate-receipts, each restoring bytes the other
# had written. The rule was innocent; the overlap was the defect. A gate run twice for one tree is also a
# minute nobody gets back, and a receipt is only worth something if the tree has not moved under it.
#   bash tools/ci/pre-push-consistency.sh --list       # what it would run, and the paths each rule covers
#
# Scoping: a rule names the paths it measures. With --changed, a rule whose paths this push does not touch
# is SKIPPED and printed as inherited rather than run, because a lane should be blocked by its own red and
# nobody else's. Running the whole repo on every push is how this runner went red for five rules no lane
# in the push had caused, which teaches people to ignore it. Fail on what you caused, print what you
# inherited; --all (or no flag) still runs everything for a release check.
#
# The scope field after the final `|` takes DIRECTORY PREFIXES only, each ending in `/`. A file path there is
# read as part of the command line, pipes and all, so the rule fails while the tool it calls is passing - which
# happened on 14 Dec with a data file in the scope. Scope a rule to the directories its inputs live in.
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
      printf 'a rule that passes|true|\na rule that fails|false|\na rule that says why it failed|sh -c "echo FAIL: the reason, in words; exit 1"|\na rule in another lane|false|lucid-web/\n' > "$d/rules"
      out=$(RULES_FILE="$d/rules" bash "$0" 2>&1); rc=$?
      bad=0
      [ "$rc" -eq 1 ] || { echo "self-test FAILED: two of three rules failing exited $rc, not 1"; bad=1; }
      printf '%s' "$out" | grep -q '^PASS  a rule that passes' || { echo "self-test FAILED: a passing rule was not reported as passing"; bad=1; }
      printf '%s' "$out" | grep -q '^FAIL  a rule that fails' || { echo "self-test FAILED: a failing rule was not reported as failing"; bad=1; }
      printf '%s' "$out" | grep -q 'the reason, in words' || { echo "self-test FAILED: a rule's own reason was not passed through"; bad=1; }
      printf '%s' "$out" | grep -q 'FAIL (3)' || { echo "self-test FAILED: the count of failures is wrong"; bad=1; }
      # Scoping: the same rules file, told that the push touches only tools/ci/, must skip the lucid rule
      # and pass. A runner that fails on another lane's red is the thing this flag exists to stop.
      out2=$(RULES_FILE="$d/rules" CHANGED_PATHS="tools/ci/x.sh" bash "$0" --changed 2>&1); rc2=$?
      printf '%s' "$out2" | grep -q '^SKIP  a rule in another lane' || { echo "self-test FAILED: a rule outside the push was not skipped"; bad=1; }
      printf '%s' "$out2" | grep -q 'INHERITED (1)' || { echo "self-test FAILED: the run did not say what it skipped"; bad=1; }
      [ "$rc2" -eq 1 ] || { echo "self-test FAILED: a rule inside the push that fails exited $rc2, not 1"; bad=1; }
      # and told the push touches lucid-web/, the same rule runs and its failure counts
      out3=$(RULES_FILE="$d/rules" CHANGED_PATHS="lucid-web/app.js" bash "$0" --changed 2>&1); rc3=$?
      printf '%s' "$out3" | grep -q '^FAIL  a rule in another lane' || { echo "self-test FAILED: a rule inside the push did not run"; bad=1; }
      printf '%s' "$out3" | grep -q 'FAIL (3)' || { echo "self-test FAILED: with the lucid rule in scope the failure count is wrong"; bad=1; }
      # A RULE THAT CANNOT RUN IS NOT A FAILURE, AND THE COUNTER IS WHERE THAT WAS BROKEN. Measured 2026-12-21:
      # the failed counter was incremented before the exit code was read, so a rule exiting 3 appeared in the
      # FAIL list and the could-not-run list at once, and a run of seven "reds" was really two reds and four
      # rules that had measured nothing. Reading the rule's own message could never have shown it - the bug was
      # in the counting - so the case lives here, where the counting is what is tested.
      printf 'a rule that measures nothing|sh -c "echo COULD-NOT-RUN: no tree here; exit 3"|\na rule that passes|true|\n' > "$d/blind"
      out4=$(RULES_FILE="$d/blind" bash "$0" 2>&1); rc4=$?
      printf '%s' "$out4" | grep -q '^COULD-NOT-RUN  a rule that measures nothing' || { echo "self-test FAILED: a rule exiting 3 was not reported as COULD-NOT-RUN"; bad=1; }
      if printf '%s' "$out4" | grep -q '^FAIL ('; then echo "self-test FAILED: a rule that measured nothing was counted as a failure as well - that is the double count"; bad=1; fi
      printf '%s' "$out4" | grep -q '^COULD-NOT-RUN (1)' || { echo "self-test FAILED: the could-not-run bucket did not count the rule once"; bad=1; }
      [ "$rc4" -eq 1 ] || { echo "self-test FAILED: a must-have rule that could not run exited $rc4, not 1 - a gate that cannot run is a refusal"; bad=1; }
      # and an EXTERNAL rule that cannot run is reported without refusing, because the tree it needs lives in
      # another repository and a partial clone must not freeze every push.
      printf 'generated-tree: another repo owns this tree|sh -c "exit 3"|\na rule that passes|true|\n' > "$d/ext"
      out5=$(RULES_FILE="$d/ext" bash "$0" 2>&1); rc5=$?
      printf '%s' "$out5" | grep -q '^COULD-NOT-RUN-external (1)' || { echo "self-test FAILED: an external rule that could not run was not reported in its own bucket"; bad=1; }
      # AND ITS RAW LINE SAYS SO TOO. The bucket header is for a reader; the raw line is what gate-baseline.sh
      # counts, and a raw line that says only COULD-NOT-RUN cannot be told from a rule that should have run here.
      printf '%s' "$out5" | grep -q '^COULD-NOT-RUN-external  generated-tree' || { echo "self-test FAILED: an external rule's own line did not carry the external tag, so a baseline recorder counting raw lines cannot tell it from a rule that should have run here"; bad=1; }
      [ "$rc5" -eq 0 ] || { echo "self-test FAILED: an external rule that could not run refused a push (exit $rc5); a partial clone would be frozen by a tree this repository does not carry"; bad=1; }
      # A RULE THAT WRITES WHAT IT READS IS NOT A CHECK. Measured 2026-12-22: derived-copies runs ident-console's
      # build, which regenerates android/sentrix/assets/index.html in place, so each gate run left the tree
      # different from the one the next run read and generated-copies flapped NEW RED, PASS, PASS, NEW RED on
      # one unchanged commit. This proves both halves on a real tracked file: the rule is failed for it, and the
      # bytes it changed are the bytes that are there afterwards.
      probe=.gitignore
      cp "$probe" "$d/probe.orig"
      printf 'a rule that rewrites the file it reads|sh -c "echo mutated >> .gitignore"|\n' > "$d/mut"
      out6=$(RULES_FILE="$d/mut" bash "$0" 2>&1); rc6=$?
      printf '%s' "$out6" | grep -q '^FAIL  a rule that rewrites the file it reads' || { echo "self-test FAILED: a rule that changed the tree it reads was not failed"; bad=1; }
      printf '%s' "$out6" | grep -q 'it rewrote the tree it reads' || { echo "self-test FAILED: the mutation was not named, so the reader cannot see what moved"; bad=1; }
      cmp -s "$probe" "$d/probe.orig" || { echo "self-test FAILED: the runner did not put back the bytes a rule changed, so the next rule reads a different tree"; cp "$d/probe.orig" "$probe"; bad=1; }
      [ "$rc6" -eq 1 ] || { echo "self-test FAILED: a rule that mutates its subject exited $rc6, not 1"; bad=1; }
      # AND A CHECKOUT IS NOT A MUTATION. Measured 2026-12-24: two gates run back to back on one base, same
      # tree, gave FAIL then PASS. The first accused `parses` of rewriting two workflow files a checkout had
      # just written, and a later run accused `name-transliterations` of rewriting eighteen Java sources while
      # that rule's own verdict line said "ok". Three content snapshots were byte-identical and `git status`
      # was empty after both, so the rules were innocent and the detector read a stale stat cache. This case
      # is the requirement in one line: write a tracked file back exactly as it is (a checkout), then run a
      # rule that passes, and the run must be clean.
      # WHAT THIS CASE DOES NOT DO, said here so nobody reads more into it than it is: it does not reproduce
      # the phantom. With the two refreshes removed it still passes, because a checkout that writes a file
      # back unchanged does not leave the stat cache in the state the real one did. It records the requirement
      # and it would catch a regression that makes a checkout look like a mutation; the proof that the fix
      # works is the observation recorded above the refreshes, not this case.
      cp "$probe" "$d/probe.after"
      printf 'a rule that passes|true|\n' > "$d/clean"
      git checkout -q -- "$probe" 2>/dev/null || true
      out7=$(RULES_FILE="$d/clean" bash "$0" 2>&1); rc7=$?
      if printf '%s' "$out7" | grep -q 'it rewrote the tree it reads'; then echo "self-test FAILED: a checkout immediately before the snapshot was reported as a rule rewriting the tree - that is the phantom that accused four rules in one morning"; bad=1; fi
      [ "$rc7" -eq 0 ] || { echo "self-test FAILED: a clean rule after a checkout exited $rc7, not 0"; bad=1; }
      cmp -s "$probe" "$d/probe.after" || { echo "self-test FAILED: the fixture changed the tracked file it was meant to write back unchanged"; cp "$d/probe.after" "$probe"; bad=1; }
      # THE FOURTH FIELD IS WHAT MAKES A GATE RESULT REUSABLE ACROSS A REBASE, SO IT IS PARSED, CHECKED AND
      # DETECTED HERE RATHER THAN TRUSTED. A class nobody can reason about must be refused, not defaulted: the
      # default is the permissive direction, and a typo would silently become one.
      printf 'a rule that reads the base|sh -c "git diff --name-only origin/main...HEAD"||reads=base\n' > "$d/reads"
      rj=$(RULES_FILE="$d/reads" bash "$0" --rules-json 2>&1); rr=$?
      [ "$rr" -eq 0 ] || { echo "self-test FAILED: --rules-json exited $rr on a rule that declares reads=base: $rj"; bad=1; }
      printf '%s' "$rj" | grep -q '"reads": "base"' || { echo "self-test FAILED: a declared reads=base did not reach the rule table, so a receipt could not reuse anything by it"; bad=1; }
      printf 'a rule that names a base ref and says nothing|sh -c "git diff --name-only origin/main...HEAD"|\n' > "$d/silent"
      out7=$(RULES_FILE="$d/silent" bash "$0" --check-base-reads 2>&1); rc7=$?
      [ "$rc7" -eq 1 ] || { echo "self-test FAILED: --check-base-reads exited $rc7 on a rule that names origin/main and declares no class"; bad=1; }
      printf '%s' "$out7" | grep -q 'must declare reads=base' || { echo "self-test FAILED: --check-base-reads did not say what the rule has to do"; bad=1; }
      printf '%s' "$out7" | grep -q 'a rule that names a base ref and says nothing' || { echo "self-test FAILED: --check-base-reads did not name the rule it refused"; bad=1; }
      printf 'a rule with a class this runner cannot reason about|true||reads=sometimes\n' > "$d/badclass"
      out8=$(RULES_FILE="$d/badclass" bash "$0" --rules-json 2>&1); rc8=$?
      [ "$rc8" -eq 2 ] || { echo "self-test FAILED: reads=sometimes exited $rc8, not 2 - an unknown class was defaulted instead of refused"; bad=1; }
      # and a rule that declares a class while naming no base ref is left alone: the declaration is the rule's
      # own claim about a ref its command passes to a script, and only the opposite direction is a defect.
      printf 'a rule that declares the base it reads in a script|true||reads=base\n' > "$d/declared"
      out9=$(RULES_FILE="$d/declared" bash "$0" --check-base-reads 2>&1); rc9=$?
      [ "$rc9" -eq 0 ] || { echo "self-test FAILED: a rule declaring reads=base without a base ref in its command was refused ($rc9), and that is the shape most of these rules have"; bad=1; }
      rm -rf "$d"
      [ "$bad" -eq 0 ] && echo "self-test passed: a passing rule passes, a failing rule fails, a rule's own reason reaches the lane, the count is right, and the run exits 1 so the commit stops, and a rule outside the push is skipped and named rather than failed"
      exit "$bad"
      ;;
    --rules-json) RULES_JSON=1; shift ;;
    --check-base-reads) CHECK_BASE_READS=1; shift ;;
    --only) ONLY=$2; shift 2 ;;
    --all) SCOPED=0; shift ;;
    --changed) SCOPED=1; BASE=${2:-origin/main}; case ${2:-} in ''|-*) shift ;; *) shift 2 ;; esac ;;
    --changed-file) SCOPED=1; CHANGED_IN=$2; shift 2 ;;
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
# A workflow GitHub refuses fails with a run that has no job, which reads exactly like a run still in the
# queue. Twice on 14 Dec a workflow was pushed with invalid YAML and cost a run to notice; a duplicate
# key is the other shape, which PyYAML keeps the last of and GitHub rejects.
# UNSCOPED ON PURPOSE. A workflow can be broken by a commit that touches no workflow file - measured on
# 2026-12-21: eon-android-build.yml carried a duplicate `required` key for days, the rule only ran on pushes
# that touched .github/workflows/, so it never saw it, and GitHub answered every push that matched that
# workflow's paths with a run that had no jobs at all - 0.0s, failure, and a lane that had stopped existing
# while looking like it had simply not fired. 545 files cost 6.6s here, which is less than one wasted run.
workflow-yaml: a workflow GitHub would refuse|python3 tools/ci/check-workflows.py
# A REDLINE desktop cut died on a refused macOS runner at 12:41 on 2026-12-23 (run 51331866997): linux and
# win green, mac never acquired a runner, release skipped. The ORION-family cut had carried allow_missing for a
# week and this workflow never got it. The fixture fails if the tolerant condition, the guard, the conditional
# dmg checks or either half of the sentence is removed.
release-allow-missing: a cut needs windows and linux, and macOS may be declared missing in words|bash tools/tests/redline-release-allow-missing.sh|.github/workflows/redline-desktop-release.yml
# A module that calls a function it never imported still parses, so `node --check` passes it and the run
# dies at that line: on 2026-12-21 derive-downloads.mjs did exactly that and froze every feed run for hours.
# This runs the generator and asserts only that it gets past loading its own module, with a planted copy
# that must go red, so a network failure is not mistaken for a defect and a missing import cannot pass.
generator-loads: the download generator loads its own module|bash tools/tests/derive-downloads-loads.sh|tools/release/
# tools/release/worker-vars-drift.py has two readers of one wrangler config, and on 2026-12-22 they disagreed:
# the tomllib path did not know [[analytics_engine_datasets]], so aethon-dl and datum-dl - which both declare
# DL_ANALYTICS there - were reported "LIVE and not declared" on runs 51103448588 and 51105145797, and the
# download lane's deploy stopped. The fix is on main; this fixture is the rule that keeps it. It reads a
# config with that table and asserts the binding is not called drift, asserts real drift still fails, and
# asserts declared() reads TABLE_KIND instead of carrying a list of its own.
vars-drift-tables: both readers of a wrangler config know every binding table|bash tests/worker-vars-drift-tables.sh|tools/release/
# push.sh pushes the branch it is told to push. Measured 2026-12-22: a lane committed on a side branch, ran
# `push.sh origin main`, and the script pushed the clone's stale local main twice while the work sat on the
# other branch - and a push it could not prove exited 0. The fixture refuses the wrong-branch push and proves
# the refusal happens before anything is sent.
push-refspec-branch: push.sh pushes the branch it is told to push, and refuses otherwise|bash tests/push-refspec-branch.sh|tools/ci/
# One reference implementation of "ask on the control", copied verbatim into each product. Three
# implementations with three behaviours is the defect; a copy that drifts from the reference is how it comes
# back. The check exits 3 when it cannot locate the reference or the manifest, and this runner treats a
# non-zero as a red rather than a skip.
vendored-copies: every vendored two-press.js is the reference|node tools/ui/check-vendored.mjs|tools/ui/ cortex/site-src/public/vendor/ prism/desk-src/app/vendor/
i18n-source: no generated pack .js is tracked|node tools/i18n/pack_source.mjs tracked --tree prism/desk-src/app|prism/desk-src/
i18n-source: every pack key exists in the English source|python3 tools/i18n/source-gate.py ${CHANGED:+--only-touched "$CHANGED"}|lucid-web/ cortex/ prism/ eon-web/ eon-android-src/
i18n-half-strings: cortex pack keys are the English keys|node tools/release/i18n-key-identity.mjs --dir cortex/desk-src/app/i18n --ref en.json|cortex/
i18n-half-strings: cortex packs hold no English sentence|node tools/release/i18n-english-words.mjs --dir cortex/desk-src/app/i18n|cortex/
i18n-half-strings: prism packs hold no English sentence|node tools/release/i18n-english-words.mjs --dir prism/desk-src/app/i18n|prism/
i18n-half-strings: lucid packs hold no English sentence|node tools/release/i18n-english-words.mjs --dir lucid-web/i18n|lucid-web/
# A plural is one phrase in several states, and the states belong to the language: Arabic has six categories
# and English two, so a pack can carry one form for every state and pass every key count. --packs-only, because
# the source-level half of the same instrument (counts written into sentences, form sets keyed one/other/zero)
# is a source fix that is open and would otherwise make this rule a red nobody can close.
i18n-plurals: no locale carries one form where its language needs several|node tools/release/i18n_plural_forms.mjs --dir lucid-web/i18n --en lucid-web/i18n-src.json --all --packs-only|lucid-web/
# The category card is a cache of Intl.PluralRules, not a source of truth: two languages had gone missing from
# it (ht and la) and nobody noticed because nothing compared the two. A cache nobody compares to its source is
# a second truth waiting to be wrong.
i18n-plural-card: the plural category card agrees with Intl.PluralRules|node tools/release/i18n_plural_forms.mjs --check-card|tools/release/ cortex/ prism/ ident-web/ ident-console/ lucid-web/ eon-web/
# THE SUBJECT IS THE SOURCE, NOT THE COPY. These two read eon-android-src/www/i18n until 2026-12-24,
# and that tree is generated at build time - eon-android-src carries GENERATED-www.md and no www - so in a
# checkout the rule could only answer COULD-NOT-RUN, and the gate refuses a rule that could not run. It
# was a permanent lock on every push whose base moved inside eon-android-src, and it hid one real defect
# in the packs it was meant to read. eon-web/i18n is where the packs live.
i18n-half-strings: eon pack keys are the English keys, by count|node tools/release/i18n-key-identity.mjs --dir eon-web/i18n --by-count --ext js|eon-web/
i18n-half-strings: eon packs hold no English sentence|node tools/release/i18n-english-words.mjs --dir eon-web/i18n|eon-web/
brand-names: lucid packs translate no brand name outside the recorded debt|node tools/i18n-pack-gate.mjs --web lucid-web --all --brands|lucid-web/
# A product name is not a translation decision: it stays Latin in every pack of every product. Nine values
# had translated one into a different meaning on 2026-12-14 - PRISM's Arabic said "حساب التاريخ" for "DATUM
# account", and a CORTEX Serbian value carried the name in Cyrillic. This rule is mechanical: the key names a
# product, so the value must contain the same Latin string.
product-names: every product name survives as written in every pack|node tools/release/i18n-product-names.mjs|lucid-web/ cortex/ prism/ eon-web/ eon-android-src/ sentrix-desk-src/
# The names gate only examines a cell when the English key names the product, so a name that appears only
# inside a translated value is invisible to it. This one scans every value for the spellings we know, from a
# data file a person can read and extend.
name-transliterations: no value carries a known spelling of a product name in another script|node tools/release/i18n-name-transliterations.mjs|lucid-web/ cortex/ prism/ eon-web/ eon-android-src/ sentrix-desk-src/ tools/release/
two-sided-packs: a product that keeps two copies of its strings has no slot where they disagree|node tools/release/i18n-two-sided-sweep.mjs --gate|lucid-web/ cortex/ prism/ eon-web/ eon-android-src/ sentrix-desk-src/
page-integrity: prism's inline script compiles and its cache name is a real build number|node tools/release/page-integrity.mjs prism/desk-src/app|prism/desk-src/
generated-copies: every generated copy in this tree equals what its own generator builds, and a stale one names the command that regenerates it|node tools/release/generated-copies.mjs|ident-web/ ident-console/ android/sentrix/ sentrix-desk-src/src/ui/ tools/release/console-page-sync.mjs tools/release/build-phone-page.mjs
build-id: a published pointer's markers agree with the id it names|node tests/build-id-published-pointer.mjs|tools/release/ tests/
# A NUMBER THAT MOVED WITHOUT THE TOOL THAT MOVES WHAT IT REACHES. UNSCOPED ON PURPOSE, like workflow-yaml
# and for the same reason: the commit that moves a number can touch nothing but a package.json, so a rule
# scoped to the derived tree would never see it. Measured 2026-12-23: 2.2.87 and 2.2.88 were written into
# sentrix-desk-src/package.json by hand, ident-web - whose build id is derived from that number - was never
# regenerated, and every lane's push then needed a declared bypass on the stale-copy red. The tool that does
# both in one command already existed and was not used; this refuses the commit that skips it.
version-with-copies: a commit that moves a product's number carries the tree that number derives into, in the same commit|node tools/release/version-with-copies.mjs --base origin/main|reads=base
# A PRODUCT'S ROWS ARE ONE RELEASE. On 2026-12-23 a FORGE release moved four rows to 1.0.57 and left three
# at 1.0.56, every one of them serving: the route was honest and behind at the same time, and a person
# installing FORGE for Android got a build the page did not offer. Reads the served feed, and refuses any
# row that is behind its product's newest release unless the row is recorded in
# tools/release/feed-rows-behind-baseline.json - the work list that shrinks as each one is fixed.
rows-agree: every platform row of a product agrees on which release is newest|node tools/release/feed-rows-agree.mjs --feed https://datum-dl.pages.dev/versions.json|tools/release/feed-rows-agree.mjs tools/release/feed-rows-behind-baseline.json
build-id: a tree that must carry its id carries the id its own bytes derive|node tools/release/tree-carries-its-id.mjs|lucid-web/ cortex/ prism/ eon-web/ eon-android-src/ ident-web/ sentrix-desk-src/ alhayat-room/ tools/release/
# The same invariant, through the guard, for the case that produced a red in the fleet on 2026-12-14: a fill
# restamped its own tree, then a later edit moved one byte and nothing looked again. --check restamps nothing
# and names the one command that fixes it. Scoped to the trees a lane can write a pack into.
build-id: no tree a lane edited describes bytes it no longer has|node tools/release/i18n_write_guard.mjs --check|lucid-web/ prism/desk-src/ cortex/ eon-web/ eon-android-src/ ident-web/
# Two derived artifacts that went red in the fleet on 2026-12-11 within ninety seconds of each other,
# from two different commits: cortex added /fonts/ to index.html without regenerating _routes.json,
# and the console's tree stopped rebuilding the bytes provenance.json records. Both are offline,
# both are cheap, and both name the command that fixes them - a hook that says "inconsistent" at
# 1am costs ten minutes; one that names the command costs ten seconds.
routes-current: cortex's _routes.json is what its tree produces|node cortex/site-src/tools/gen-routes.mjs --check || { echo "FAIL: run node cortex/site-src/tools/gen-routes.mjs from the repo root, then commit cortex/site-src/public/_routes.json"; exit 1; }|cortex/site-src/
console-rebuilds: ident-console's tree rebuilds the bytes provenance records|before=$(git stash create 2>/dev/null || true); [ -n "$before" ] || before=$(git rev-parse HEAD); ( cd ident-console && node build.mjs ); rc=$?; touched=$(git diff --name-only "$before" 2>/dev/null); for p in $touched; do git checkout -q "$before" -- "$p" 2>/dev/null || true; git reset -q -- "$p" 2>/dev/null || true; done; if [ "$rc" -ne 0 ]; then echo "FAIL: node ident-console/build.mjs exited $rc, so the console's tree does not rebuild; if you changed the console, deploy and commit the ident-console/provenance.json the deploy writes"; exit 1; fi; if [ -n "$touched" ]; then echo "FAIL: rebuilding ident-console changed $(printf '%s' "$touched" | tr '\n' ' ')- the committed bytes are not what the build produces. Commit the rebuilt tree and the provenance record the deploy writes."; exit 1; fi; exit 0|ident-console/
# THE GENERATED TREES, RUN BEFORE THE COMMIT EXISTS. Three trees went red on 2026-12-14 for one reason: a
# generator writes into the tree it ships from, CI runs it, and the output is committed by hand in a later step
# nobody remembers. CORTEX's site deploy refused at 1e91087 - "the build wrote files this commit does not carry,
# so the deploy would publish bytes no commit describes" - and the same shape hit cortex/site-src for the i18n
# files and lucid-web for the stamp. Every refusal was right and every one arrived after the commit existed.
# These run the generator here, where the fix is a command rather than a failing deploy.
# Not tools/catalogue: its build writes tools/catalogue/dist/catalogue.json, and dist/ is in .gitignore, so no
# commit can be missing it and a rule over it could never fail. A rule that cannot fail is not a rule; the
# catalogue is generated where it is served.
version-owes-its-build: a version that moved carries the build it names|node tools/ci/version-owes-build.mjs --range origin/main..HEAD|cortex/ lucid-web/ lucid-desk-src/ tools/ci/|reads=base
generated-tree: cortex's site tree is what its build produces, and a tree nobody could build is not verified|bash tools/ci/generated-tree-rule.sh cortex/site-src/public --range origin/main..HEAD --install cortex/site-src --mask-key version.json:source_commit -- sh -c 'cd cortex/site-src && node build.mjs'|cortex/site-src/|reads=base
ident-changelog: the desktop version already has its in-app release notes|node sentrix-desk-src/scripts/release-notes.js "$(node -p 'require("./sentrix-desk-src/package.json").version')"|sentrix-desk-src/package.json sentrix-desk-src/CHANGELOG.md sentrix-desk-src/scripts/release-notes.js
generated-tree: ident-web is what the console it derives from produces|node ident-web/build.mjs --check|ident-web/ ident-console/
generated-tree: prism's language manifest is what its packs produce|bash tools/ci/generator-current.sh prism/desk-src/app/i18n -- sh -c 'cd prism/desk-src && node tools/gen-lang-manifest.mjs'|prism/desk-src/
pipe-status: a pipeline used as a verdict reads the command it means to read|bash tools/ci/pipe-status-changed.sh|tools/ .github/workflows/
# A step whose shell does not parse cannot run at all, and nothing says so until the step is executed or a
# post-push job parses it. Measured 2026-12-14: cortex-android-build.yml carried a stray `fi` from a refactor
# and main was red for every lane for a day, because that step only runs when publish=true. This is the same
# check the hygiene job runs, in front of the push instead of behind it.
workflow-shell: every shell block a workflow runs parses|python3 tools/ci/lint-workflow-shell.py|.github/workflows/
# A FILE THAT DOES NOT PARSE IS NOT A CHECK. On 2026-12-21 verify-site.mjs reached main with an apostrophe
# inside a single-quoted literal, and the guard that runs it could not run at all for twenty minutes - the
# commit was being described as a fix at the time. Every other rule here measures something about the tree;
# this one asks the question underneath all of them, of every file, and it is the cheapest: 392 files in
# about eight seconds, no network, node's own parser.
parses: every .mjs and .js under tools/ is a module node can load|bash tools/ci/node-check-all.sh|tools/
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER, AND UNTIL NOW NOTHING IN THE GATE SAID SO. Measured
# 2026-12-22: tools/release/write-build-identity.sh --self-test read jq's output and compared it, so a machine
# without jq printed "FAIL: wrote build ''" - an absent tool wearing the words of a failed assertion; and
# tools/tests/version-forward.sh read node with the failure swallowed, so a missing node became "the guard did
# not refuse as unmeasured". Both are the same defect as a skipped check reported as a pass, one layer in: the
# script cannot tell "the code answered wrongly" from "this machine could not measure".
#
# The check existed as tools/ci/lint-tool-absence.py and was run by nobody, which makes it a list rather than a
# rule. It is a rule now: every script that reads a count or a verdict out of curl, gh, adb, python3, jq, zip,
# unzip or the rest must assert the tool first, and its absence must exit 3. The 149 findings it named on
# 2026-12-22 are all fixed in the same commit that adds this line - a rule that arrives red is a rule the next
# lane learns to bypass.
tool-absence: no count or a verdict is read out of a tool the script never asserted|python3 tools/ci/lint-tool-absence.py|tools/ .github/workflows/
# A SHELL SCRIPT THAT DOES NOT PARSE IS NOT A CHECK EITHER, and `node --check` cannot see one. On 2026-12-21
# push.sh itself was edited to re-run the gate after a rebase, and the only thing that proved the edit was a
# person remembering to type `bash -n`. That is the same defect as the apostrophe that broke verify-site.mjs,
# one language over: the file every push goes through is the last file that should rely on somebody's memory.
# Scoped to tools/ and to .sh, so it costs a syntax pass over the scripts, not the tree.
shell-parses: every .sh under tools/ parses|bash tools/ci/shell-check-all.sh|tools/
# THE DECLARATION A REUSED RECEIPT RESTS ON IS ITSELF A RULE. push.sh reuses a gate result across a rebase by
# asking which rules the base can move, and it answers that from the reads= field beside each rule. A rule whose
# command names origin/main and says nothing would be reused on the assumption that the base cannot move it -
# which is the quiet skip this whole mechanism is supposed to make impossible. This checks the declarations
# against the commands, so the two cannot drift apart without a red.
rule-base-reads: every rule that reads the base says so, because a receipt is reused by that claim|bash tools/ci/pre-push-consistency.sh --check-base-reads|tools/ci/
# A rule with a fixture that proves both directions is a rule; one without is a hope. This runs every
# tools/ci/*.test.sh, so the next person wires a fixture by writing one file beside the rule it proves.
rule-fixtures: every rule's own test passes, and each one proves its rule refuses as well as passes|bash tools/ci/run-rule-fixtures.sh|tools/ci/
# A DERIVED TREE IS REGENERATED IN THE BUILD OR THE BUILD FAILS. On 2026-12-21 the ident commit changed the
# console and did not regenerate the page that ships inside the APK, and the whole tree was red until a
# person read "Run node tools/release/build-phone-page.mjs" out of a deploy failure. The same class as the
# vendored ORION copies: a copy that can drift from its source without anyone noticing. The check exists in
# the build; this puts it in front of the push, where the fix is a command rather than a failed deploy.
# The console is built first because the desk page is derived from ident-console/dist - without that the
# check false-reds on a clone that has never built it, and a rule that cries wolf gets bypassed.
derived-copies: every generated copy is the one its own source builds now|(cd ident-console && node build.mjs >/dev/null && cd .. && node tools/release/generated-copies.mjs)|ident-web/ ident-console/ android/sentrix/ sentrix-desk-src/ tools/release/
RULES
}

# A rule line is name|command|scope[|reads=class]. The command may contain a pipe of its own
# (|| { echo ...; exit 1; }), so the scope is the last field and only counts as a scope when every token in
# it is a path prefix.
#
# THE OPTIONAL FOURTH FIELD SAYS WHAT THE RULE READS FROM THE BASE, and it exists because push.sh reuses a
# gate result across a rebase. On 2026-12-23/24 a lane was refused five times in a row: the gate takes ~90s,
# main takes a commit every 60-90s, and the receipt was keyed by the tree's sha - which a rebase changes -
# so every rebase threw away a verdict that was still true. Reusing it needs a fact nobody had written down:
# which rules can answer differently when the base moves.
#   scope    it measures the paths in its scope, and nothing else (the default). The base moves its answer
#            only when the base's delta lands inside one of those prefixes - so a receipt can stand on it.
#   base     it reads the base's history or identity - --base origin/main, --range origin/main..HEAD, a
#            merge-base question. Any commit on main can move its answer, so it always re-runs.
# There is no third class, and a first draft had one: `content`, meaning "it rebuilds from the pushed tree and
# compares, so the base is not an input". It is not a safe class. A rebase does not leave the tree alone - it
# moves it by exactly what the base gained - so a rule that rebuilds from the tree is reading a tree the base
# changed. `scope` says that honestly: name the paths you read, and the delta decides.
# A rule whose command names a base ref and does not say reads=base is refused by --check-base-reads, which
# is a rule in this same file, so the declaration cannot fall behind the command it describes.
BASE_TOKENS='origin/|--base[ =]|--range[ =]|@\{upstream\}|merge-base|rev-list|HEAD~|FETCH_HEAD|refs/remotes/'
split_rule() {
  local line=$1
  R_READS=
  case $line in
    *'|reads='*) R_READS=${line##*|reads=}; line=${line%|reads=*} ;;
  esac
  R_NAME=${line%%|*}; local rest=${line#*|}; local maybe_scope=${rest##*|}; local maybe_cmd=${rest%|*}
  local ok=1 t
  # A scope token is a directory (trailing /) or a file path. Both are needed: a rule that guards one file -
  # ident-changelog guards three - was silently unscoped before this, because a file does not end in a slash,
  # and an unscoped rule refuses pushes that never touched it.
  for t in $maybe_scope; do case $t in */*) ;; *) ok=0 ;; esac; done
  if [ "$ok" = "1" ] && [ "$maybe_scope" != "$rest" ] && [ -n "$maybe_scope" ]; then R_CMD=$maybe_cmd; R_SCOPE=$maybe_scope
  else
    # A LINE WITH NO SCOPE ENDS IN A PIPE, AND THE COMMAND KEPT IT. bash -c "true|" is a syntax error, so
    # every unscoped rule reported FAIL with "unexpected end of file" and the runner told its reader the
    # tree was broken when the runner was. Measured 2026-12-20 by this file's own self-test, which is the
    # only place a rule without a scope is ever run.
    R_CMD=${rest%|}; R_SCOPE=
  fi
}

if [ "${LIST:-}" = "1" ]; then
  # comments carry the why; the runner skips them, so the list must too
  rules | while IFS= read -r line; do case $line in ''|'#'*) continue ;; esac
    split_rule "$line"
    if [ -n "$R_SCOPE" ]; then echo "$R_NAME  [$R_SCOPE] ${R_READS:+reads=$R_READS}"; else echo "$R_NAME  [whole repo] ${R_READS:+reads=$R_READS}"; fi; done
  exit 0
fi

# THE RULE TABLE, AS DATA. gate-receipt-reuse.py asks which rules a receipt covers and what each reads, and
# it must ask this file rather than keep a second copy of the rules - a copy of a rule is a second truth that
# drifts. One tab-separated line per rule: name, declared class, scope, the base refs its command names.
# The class in the JSON is the declared one, or `base` when the command names a base ref and the rule did not
# say otherwise, or `scope` for everything else - the safe direction, because a rule wrongly called `scope`
# is a rule that could be reused when it should have re-run.
rules_tsv() { # <outfile>
  local out=$1 line
  : > "$out" || return 3
  while IFS= read -r line; do
    case $line in ''|'#'*) continue ;; esac
    split_rule "$line"
    case ${R_READS:-} in
      ''|scope|base) ;;
      *) echo "FAIL: rule $R_NAME declares reads=$R_READS, which is not scope or base - a class this runner cannot reason about is refused rather than defaulted" >&2; return 2 ;;
    esac
    printf '%s\t%s\t%s\t%s\n' "$R_NAME" "${R_READS:-}" "$R_SCOPE" "$(printf '%s' "$R_CMD" | grep -oE "$BASE_TOKENS" | sort -u | tr '\n' ' ')" >> "$out"
  done < <(rules)
}

if [ "${RULES_JSON:-}" = "1" ] || [ "${CHECK_BASE_READS:-}" = "1" ]; then
  command -v python3 >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no python3 here, so the rule table could not be written as data"; exit 3; }
  RT=$(mktemp) || { echo "COULD-NOT-RUN: no temp file for the rule table"; exit 3; }
  rules_tsv "$RT"; rc=$?
  [ "$rc" -eq 0 ] || { rm -f "$RT"; exit "$rc"; }
  if [ "${RULES_JSON:-}" = "1" ]; then
    python3 -c '
import json, sys
out = []
for line in sys.stdin:
    parts = line.rstrip("\n").split("\t")
    if len(parts) < 3:
        continue
    name, declared, scope = parts[0], parts[1], parts[2]
    tokens = (parts[3] if len(parts) > 3 else "").strip()
    # THE DECLARATION WINS WHERE IT IS MORE CAREFUL THAN THE DETECTOR, AND THE DETECTOR WINS WHERE THE
    # DECLARATION IS ABSENT. A rule may declare reads=base with no base ref in its command (the ref is an
    # argument inside a script); a rule may not declare content or scope while naming a base ref, because
    # --check-base-reads refuses that.
    reads = declared or ("base" if tokens else "scope")
    out.append({"name": name, "reads": reads, "declared": declared, "scope": scope, "base_tokens": tokens})
json.dump(out, sys.stdout, indent=1)
print()
' < "$RT"
    rm -f "$RT"
    exit 0
  fi
  # --check-base-reads: a rule that names a base ref and does not say so is a rule whose reuse decision would
  # be made from a fact the runner had to guess. This is a gate rule, so the declaration is checked, not trusted.
  BAD=$(awk -F'\t' '$4 != "" && $2 != "base" { printf "%s  reads=%s  names: %s\n", $1, ($2 == "" ? "(nothing, so it defaults to scope)" : $2), $4 }' "$RT")
  rm -f "$RT"
  if [ -n "$BAD" ]; then
    echo "FAIL: a rule whose command names a base ref must declare reads=base, because the base can move its answer and a receipt that reuses it would be reusing a verdict about a different world:"
    printf '%s\n' "$BAD" | sed 's/^/  /'
    exit 1
  fi
  echo "PASS: every rule that names a base ref declares reads=base, so no reuse decision has to guess what a rule reads"
  exit 0
fi

command -v node >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no node here, so none of these rules could be read"; exit 3; }
command -v python3 >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no python3 here, so the i18n source rule could not be read"; exit 3; }

# The paths this push touches, in one file the rules can read. Derived from git, not typed, so a rule
# cannot be scoped by someone's memory of what they changed.
CHANGED=
# defaulted-input-ok: SCOPED=0 is the deliberate operating value - unscoped means every rule runs, which is the opposite of comparing nothing. It is not a fallback for a missing input: --all sets it to 0 on purpose.
if [ "${SCOPED:-0}" = "1" ]; then
  if [ -n "${CHANGED_IN:-}" ]; then
    CHANGED=$CHANGED_IN
  elif [ -n "${CHANGED_PATHS:-}" ]; then
    CHANGED=$(mktemp) || { echo "COULD-NOT-RUN: no temp file"; exit 3; }
    printf '%s\n' $CHANGED_PATHS > "$CHANGED"
  else
    CHANGED=$(mktemp) || { echo "COULD-NOT-RUN: no temp file"; exit 3; }
    # defaulted-input-ok: origin/main is the deliberate base for a scoped run, and an unreachable base does not compare nothing - the branch below refuses with COULD-NOT-RUN naming the base it tried.
    if ! git diff --name-only "${BASE:-origin/main}...HEAD" > "$CHANGED" 2>/dev/null; then
      # defaulted-input-ok: the same base, second spelling of the same diff - both are refused by the COULD-NOT-RUN below when neither form resolves.
      if ! git diff --name-only "${BASE:-origin/main}..HEAD" > "$CHANGED" 2>/dev/null; then
        echo "COULD-NOT-RUN: cannot diff against ${BASE:-origin/main} here, so no rule can be scoped to this push"
        echo "  run git fetch, or name the base: bash tools/ci/pre-push-consistency.sh --changed <sha>"
        echo "  or check the whole repo: bash tools/ci/pre-push-consistency.sh --all"
        exit 3
      fi
    fi
  fi
  if [ -s "$CHANGED" ]; then
    echo "scoped to the $(wc -l < "$CHANGED" | tr -d ' ') path(s) this push touches against ${BASE:-origin/main}"
  else
    echo "COULD-NOT-RUN: this push touches no path against ${BASE:-origin/main}, so there is nothing to scope to"
    exit 3
  fi
fi
# The rules run through bash -c, so the path list has to be in their environment, not just this shell's.
# Without this export every rule silently measures the whole repo while the summary says the run was
# scoped -- a scoped runner that quietly is not scoped looks exactly like a clean one. If you add a rule
# that reads the list, read $CHANGED, and if you add a way to run rules, keep this export.
export CHANGED
# Does any path this push touches start with one of a rule's prefixes?
scope_hit() {
  local pre
  for pre in $1; do
    case $pre in
      */) grep -q "^$pre" "$CHANGED" && return 0 ;;
      *) grep -qx "$pre" "$CHANGED" && return 0 ;;
    esac
  done
  return 1
}
ran=0; failed=0; failed_names=; passed=0; skipped=0; skipped_names=; couldnotrun=0; couldnotrun_names=; externalblind=0; external_names=
TMP=$(mktemp -d) || { echo "COULD-NOT-RUN: no temp dir"; exit 3; }
trap 'rm -rf "$TMP"' EXIT
while IFS= read -r line; do
  case $line in ''|'#'*) continue ;; esac
  split_rule "$line"; name=$R_NAME; cmd=$R_CMD; scope=$R_SCOPE
  # SOME RULES NEED A TREE THIS REPOSITORY DOES NOT CARRY. build-id asks eon's web tree to name its own id and
  # generated-copies asks a generator whose node_modules live in another lane's build; a local clone has neither,
  # and CI supplies both by checking the owning repository out. Their COULD-NOT-RUN is a fact about this checkout,
  # not about the tree, so it is reported in the same bucket and does not refuse a push made from a partial
  # clone. Every other rule must be able to run here: a gate that cannot run is a refusal.
  external=0
  case $name in
    build-id*|generated-tree*|generated-copies*|vendored-copies*|derived-copies*|generator-loads*|i18n-*) external=1 ;;
  esac
  [ -n "$ONLY" ] && case $name in *"$ONLY"*) ;; *) continue ;; esac
  # A rule that measures none of the paths in this push is not this lane's to answer for. It is printed
  # rather than dropped: the inherited red is real, and the next person to touch that tree owns it.
  # defaulted-input-ok: SCOPED=0 means unscoped, and unscoped runs the rule rather than skipping it - the default cannot make this branch skip a rule it should have run.
  if [ "${SCOPED:-0}" = "1" ] && [ -n "$scope" ] && ! scope_hit "$scope"; then
    skipped=$((skipped + 1)); skipped_names="$skipped_names
  - $name"
    printf 'SKIP  %s  (inherited: this push touches none of %s)\n' "$name" "$scope"
    continue
  fi
  ran=$((ran + 1))
  # 3 seconds of the lane's time is the budget per rule; a rule that needs more is a build, not a check.
  # A RULE THAT WRITES WHAT IT READS IS NOT A CHECK. Measured 2026-12-22: derived-copies runs ident-console's
  # build, which regenerates android/sentrix/assets/index.html in place, so every gate run left the tree
  # different from the one the next run read - generated-copies reported NEW RED, PASS, PASS, NEW RED across
  # four runs of one unchanged commit, and a verdict about its own last run is not a verdict about this one.
  # The tracked bytes are snapshotted without touching the worktree (git stash create writes a commit), and
  # whatever a rule changed is put back from that snapshot. A developer's own uncommitted edits survive,
  # because they are in the snapshot instead of being checked out over.
  # REFRESH THE INDEX FIRST, because the snapshot below is only as honest as the stat cache. Measured
  # 2026-12-24: two gates run back to back on one base, same tree, gave FAIL then PASS. The first accused
  # `parses` of rewriting `.github/actions/android-emu/action.yml` and `.github/workflows/prism-build-desktop.yml`,
  # files a checkout had just written; the second accused `name-transliterations` of rewriting eighteen Java
  # sources and a shell script while that rule's own verdict line said "ok: no listed spelling of a product
  # name appears in any value". Three content snapshots - before gate one, after gate one, after gate two -
  # were byte-identical and `git status` was empty after both. The rules were innocent and the detector was
  # lying: the snapshot read an index whose stat data was stale from a checkout, and the runner blamed
  # whichever rule happened to be running. `git update-index --refresh` clears stale stat data without
  # touching content, so the snapshot that follows describes bytes, not the last time the filesystem said
  # they changed.
  git update-index --refresh -q >/dev/null 2>&1 || true
  before_tree=$(git stash create 2>/dev/null || true)
  [ -n "$before_tree" ] || before_tree=$(git rev-parse HEAD 2>/dev/null || true)
  timeout 300 bash -c "$cmd" > "$TMP/out" 2>&1; rule_rc=$?
  # The same refresh before the comparison, so a rule's own write is detected by CONTENT rather than by a
  # stat entry the rule's own write left stale. Both halves are needed: the snapshot must describe bytes, and
  # the comparison must compare bytes.
  git update-index --refresh -q >/dev/null 2>&1 || true
  touched=$(git diff --name-only "$before_tree" -- . 2>/dev/null | head -20)
  if [ -n "$touched" ]; then
    while IFS= read -r p; do
      [ -n "$p" ] || continue
      git checkout -q "$before_tree" -- "$p" 2>/dev/null || true
      git reset -q -- "$p" 2>/dev/null || true
    done <<< "$touched"
    [ "$rule_rc" -eq 0 ] && rule_rc=97
  fi
  if [ "$rule_rc" -eq 0 ]; then
    passed=$((passed + 1))
    printf 'PASS  %s\n' "$name"
  else
    rc=$rule_rc
    # Exit 3 is this repo's convention for COULD-NOT-RUN: the rule measured nothing (tools/ci/run-verdict.sh,
    # tools/release/ident-offline-executor.py). It is counted apart from a red, and it is not a pass. On
    # 2026-12-19 build-id exited 3 because eon's tree is not in that clone, and the gate printed the rule as
    # a failure with no reason at all - an unmeasured rule wearing a red's clothes.
    #
    # IT IS NOT COUNTED AS A FAILURE EITHER. Measured 2026-12-21: this counter was incremented before the exit
    # code was read, so a rule that could not run appeared in BOTH the failed list and the could-not-run list,
    # and the summary said "7 of 33 rules ran and failed" when two of the seven had measured nothing. The
    # buckets are only separate if the counters are.
    if [ "$rc" -eq 3 ]; then
      if [ "$external" = "1" ]; then
        externalblind=$((externalblind + 1)); external_names="$external_names
  - $name"
        # THE RAW LINE CARRIES ITS BUCKET, because the bucket is the only thing that says whether a reader may
        # record this as unmeasured-here or must refuse. Measured 2026-12-22 on run 51069386927: every raw line
        # read "COULD-NOT-RUN  <rule>" including the four external ones, so gate-baseline.sh counted five
        # unmeasured rules and one external one - the header - and refused to record main's baseline on a run
        # whose only unmeasured rules were external. The fold's baseline step was red every five minutes.
        printf 'COULD-NOT-RUN-external  %s  (exit 3: it needs a tree this checkout does not carry, so it is measured in the repository that owns that tree)\n' "$name"
      else
        couldnotrun=$((couldnotrun + 1)); couldnotrun_names="$couldnotrun_names
  - $name"
        printf 'COULD-NOT-RUN  %s  (exit 3: the rule checked nothing, so this is not a pass)\n' "$name"
      fi
    else
      failed=$((failed + 1)); failed_names="$failed_names
  - $name"
      printf 'FAIL  %s\n' "$name"
      # Exit 97 is this runner's own code for "the rule rewrote the tree it reads". It is a failure and not a
      # could-not-run: the rule measured something, and what it measured was a tree it had already changed.
      if [ "$rc" -eq 97 ]; then
        printf '      it rewrote the tree it reads, and the bytes were put back: %s\n' "$(printf '%s' "$touched" | tr '\n' ' ')"
      fi
    fi
    # Every line the rule printed, verbatim and unfiltered. This used to grep for FAIL|Error|error|missing|
    # tracked|differ, so a rule whose words were COULD-NOT-MEASURE or COULD-NOT-RUN printed nothing and read
    # as a rule that failed for no stated reason. The rule's own words are the reason; a word filter over
    # them is a second rule nobody wrote down, and it hid exactly the case that matters most.
    # defaulted-input-ok: 20 is the deliberate reading budget for one rule's own words; GATE_VERBOSE_LINES
    # raises it, and the elision below says how many lines it did not show and which command prints them.
    if [ -s "$TMP/out" ]; then
      out_lines=$(wc -l < "$TMP/out")
      if [ "$out_lines" -le "${GATE_VERBOSE_LINES:-20}" ]; then
        sed 's/^/      /' "$TMP/out"
      else
        # The first lines say what the rule was reading and the LAST line is almost always the reason it
        # failed, so the cap never elides the end: it shows the first budget-1 lines, says how many middle
        # lines it left out and which command prints them, then shows the last line. A cap that can swallow
        # the reason puts the defect it replaced back in a smaller place.
        head -n "$(( ${GATE_VERBOSE_LINES:-20} - 1 ))" "$TMP/out" | sed 's/^/      /'
        echo "      ... $((out_lines - ${GATE_VERBOSE_LINES:-20})) line(s) elided from the middle; run it to read them all: $cmd"
        tail -n 1 "$TMP/out" | sed 's/^/      /'
      fi
    else
      echo "      (it exited $rc and printed nothing, so it did not say why)"
    fi
  fi
done < <(rules)

echo
if [ "$ran" -eq 0 ]; then
  if [ "$skipped" -gt 0 ]; then
    printf 'RESULT: all %s rule(s) skipped - this push touches none of what they measure, so this lane caused nothing here:%s\n' "$skipped" "$skipped_names"
    echo "Run with --all before a release, or when you want the whole repo's state."
    exit 0
  fi
  echo "nothing matched --only '$ONLY'"; exit 2
fi
# THREE BUCKETS, ALWAYS SEPARATE, ALWAYS IN THIS ORDER: FAIL, COULD-NOT-RUN, INHERITED.
#
# Measured 2026-12-21: a full run in a partial clone listed seven "reds" and four of them were the clone
# describing itself - build-id could not find eon's web tree, generated-tree could not find node_modules - and
# they were printed in one list with the two real ones. A reader has no way to tell "this tree is broken" from
# "this checkout cannot see that tree", and the build lane spent an evening looking for a cortex defect that
# did not exist. The rule ran and found something, and the rule could not run here, are different facts.
if [ "$failed" -gt 0 ] || [ "$couldnotrun" -gt 0 ]; then
  printf 'RESULT: %s of %s rule(s) ran (%s passed, %s skipped by scope).\n' "$ran" "$ran" "$passed" "$skipped"
  if [ "$failed" -gt 0 ]; then
    printf 'FAIL (%s) - the rule ran and found something, and the fleet would catch it after the push:%s\n' "$failed" "$failed_names"
  fi
  if [ "$couldnotrun" -gt 0 ]; then
    printf 'COULD-NOT-RUN (%s) - the rule measured nothing in THIS checkout, which is not the same as a red and is not a pass. Each line below says what it needs:%s\n' "$couldnotrun" "$couldnotrun_names"
  fi
  if [ "$externalblind" -gt 0 ]; then
    printf 'COULD-NOT-RUN-external (%s) - these need a tree from another repository, so this checkout cannot measure them and CI does:%s\n' "$externalblind" "$external_names"
  fi
  if [ "$skipped" -gt 0 ]; then
    printf 'INHERITED (%s) - real rules this push does not touch, so they are not answerable by this lane:%s\n' "$skipped" "$skipped_names"
  fi
  echo "Fix the tree, or fix what has to agree with it, then commit. Nothing here needs the network."
  exit 1
fi
# A PASSING RUN STILL SAYS WHAT IT COULD NOT MEASURE. "All rules passed" over a run where three rules measured
# nothing is the same lie as calling them reds, one bucket over: the difference is that this one flatters.
if [ "$skipped" -gt 0 ]; then
  printf 'RESULT: all %s cheap consistency rule(s) in this push passed (%s skipped by scope, %s could not run); the %s inherited rule(s) not run measure none of what this push touches:%s\n' "$ran" "$skipped" "$couldnotrun" "$skipped" "$skipped_names"
else
  printf 'RESULT: all %s cheap consistency rule(s) passed - the strings, the brand names and the build id in this tree agree with each other.\n' "$ran"
fi
if [ "$externalblind" -gt 0 ]; then
  printf 'COULD-NOT-RUN-external (%s) - these need a tree from another repository, so this checkout could not measure them and CI does. Not a red, and not a pass:%s\n' "$externalblind" "$external_names"
fi
exit 0
