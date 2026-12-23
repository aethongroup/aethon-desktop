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
      rm -rf "$d"
      [ "$bad" -eq 0 ] && echo "self-test passed: a passing rule passes, a failing rule fails, a rule's own reason reaches the lane, the count is right, and the run exits 1 so the commit stops, and a rule outside the push is skipped and named rather than failed"
      exit "$bad"
      ;;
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
i18n-half-strings: eon pack keys are the English keys, by count|node tools/release/i18n-key-identity.mjs --dir eon-android-src/www/i18n --by-count --ext js|eon-android-src/
i18n-half-strings: eon packs hold no English sentence|node tools/release/i18n-english-words.mjs --dir eon-android-src/www/i18n|eon-android-src/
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
version-with-copies: a commit that moves a product's number carries the tree that number derives into, in the same commit|node tools/release/version-with-copies.mjs --base origin/main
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
version-owes-its-build: a version that moved carries the build it names|node tools/ci/version-owes-build.mjs --range origin/main..HEAD|cortex/ lucid-web/ lucid-desk-src/ tools/ci/
generated-tree: cortex's site tree is what its build produces, and a tree nobody could build is not verified|bash tools/ci/generated-tree-rule.sh cortex/site-src/public --range origin/main..HEAD --install cortex/site-src --mask-key version.json:source_commit -- sh -c 'cd cortex/site-src && node build.mjs'|cortex/site-src/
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

# A rule line is name|command|scope. The command may contain a pipe of its own (|| { echo ...; exit 1; }),
# so the scope is the last field and only counts as a scope when every token in it is a path prefix.
split_rule() {
  R_NAME=${1%%|*}; local rest=${1#*|}; local maybe_scope=${rest##*|}; local maybe_cmd=${rest%|*}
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
    if [ -n "$R_SCOPE" ]; then echo "$R_NAME  [$R_SCOPE]"; else echo "$R_NAME  [whole repo]"; fi; done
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
  before_tree=$(git stash create 2>/dev/null || true)
  [ -n "$before_tree" ] || before_tree=$(git rev-parse HEAD 2>/dev/null || true)
  timeout 300 bash -c "$cmd" > "$TMP/out" 2>&1; rule_rc=$?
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
