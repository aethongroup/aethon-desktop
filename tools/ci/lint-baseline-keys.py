#!/usr/bin/env python3
"""A baseline entry names a defect. It must not name where the defect currently sits.

THE QUESTION, and it is the reason this file exists:

    Does this key name the thing, or where the thing currently sits?

Ask it before you add an entry to any baseline in tools/ci, and ask it of the key you are writing, not of the
entry you are copying. If the answer is "where it sits", the entry goes stale the next time somebody
honestly edits the file, and the gate reports its own bookkeeping as new debt. That is not a small annoyance:
a gate that goes red on an unrelated edit is a gate people stop reading, and a gate people stop reading is the
one that stays green while 652 icons are missing.

On 2026-12-11 I proved it on myself. Adding the held-platform marker to desktop-release.yml moved a publish
from line 107 to line 141 inside its step, and the publish-gate baseline keyed that entry on
"finalize :: ... (line 141 of the step)". Same publish, same debt, no new publish anywhere, and hygiene went
red naming a site that did not exist. Patching the number is the wrong repair, because the next honest edit to
a long step does it again. That key now names the step, and this file asks every other baseline the same
question.

Four instruments that week reported on their own bookkeeping instead of on the thing they measured, and all
four were the same fault wearing different clothes: that publish-gate key, a feed comparison that stripped
rows to a fixed field list, a LUCID answer file frozen at a moment inside the deploy-lag window, and an audit
that inferred a placeholder from a page's size. So this is not one baseline's problem. It is a class.

WHAT THIS CHECKS. Every baseline and frozen record in tools/ci is classified in BASELINES below: which part of
the document is the key, what shape it has, and whether a line field in it has been checked against the reader
that matches on it. Then, for each key:

  FAIL  the key carries a line number ("(line 141 of the step)", ":799", "@12", "L40"). The literal
        "(line N)" placeholder is fine: that is what gate-rows-frozen.json writes, and it is the correct
        form - it says a line exists there without saying which one.
  FAIL  the key carries a run, job or attempt id, a bare seven-digit-or-longer number, or a commit sha.
        Those name one execution, and an entry naming one execution is stale before the next push.
  FAIL  the key carries a date or a clock time. A date belongs in the reason ("frozen 2026-12-09: ..."),
        never in the identity.
  FAIL  a file in tools/ci is not classified below. That is the ask: somebody added a baseline, and the
        question has to be answered in this table before the check can pass.
  FAIL  a record carries a field named "line" or "*_line" and its file is not marked hint_line_ok. A line
        field is safe only when the gate matches on something else and prints the line as a hint - the
        difference between lint-pipe-status.py (safe: it matches on file and text and prints a moved finding
        as MOVED) and the publish-gate key (fatal: the line was the identity). The mark is a claim about the
        reader, so the entry names the reader.

  REVIEW a map whose values are counts (a count per file, a count per gate). A count is not a key and cannot
        be one: it freezes how many defects there were at a moment. Both count maps here are correct for a
        different reason - they fail on growth and prompt on shrink - and they print as REVIEW on every run
        so the next person sees why a count is allowed there and would not be allowed as a key elsewhere.

A count printed beside rows must also be computed from those rows. That is a different rule for a different
file; see version-parity.mjs and the note in derive-downloads.

WHAT THIS DOES NOT CHECK, so nobody reads a green as more than it is. It cannot see a key that names the thing
badly - a step description copied from another step, a rule string that matches two different defects. It
reads keys as text and knows the shapes that go stale on an honest edit, which is the class that bit us. It
only sees the baselines listed here: a frozen record outside tools/ci is out of scope until somebody
classifies it here too.

Endings, from tools/gate/codes.json: 0 every baseline classified and every key names a thing, 1 a key that
names a position or a run, or an unclassified file, 3 a baseline that could not be read or parsed.

Usage:
  python3 tools/ci/lint-baseline-keys.py              # sweep tools/ci
  python3 tools/ci/lint-baseline-keys.py --self-test  # prove it still catches planted keys
"""
import glob
import json
import os
import re
import sys

from annotate import error as annotate_error

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

# Fields that are prose: a reason, a note, a header comment. Never an identity, so never checked for dates or
# ids - "frozen 2026-12-09: almahdy owns this file" is exactly what a reason should look like.
# 'date' is here because gate_verdict.py requires a date beside every waiver row: the row is the key and
# the date says when somebody decided, which is metadata about the key, not part of it.
PROSE = {'why', 'reason', 'note', '_comment', '_doc', '_note', 'carried', 'retired_reason', 'date',
         'recorded'}  # 'recorded' names the tree a fixture was taken from; provenance, not identity

# The classification. Adding a baseline to tools/ci means adding a line here, and the line is where the
# question gets answered: parts=[(kind, where)], note = what the key is, hint_line_ok = whether a "line"
# field in this file has been checked against the reader that matches on it.
BASELINES = {
    # THE THREE FILES THIS MORNING'S OWN WORK ADDED, answered 2027-01-02. The question is the one at the top of this
    # file, and the answers are different for each: one is a decision map whose keys are check names, one is a
    # measurement whose fields are not identities at all, and one is a single sentence with its measurement in a
    # trailing comment.
    'red-owners.json': dict(
        parts=[('map', 'jobs')],
        note='key is the job name, or "<workflow>::<job>" when the name is not unique across the fleet ("deploy" is a '
             'job in a dozen workflows), and the value is the lane that acts on that red. The check is the thing; the '
             'lane beside it is a decision recorded against it, and a check that changes workflow keeps the same name. '
             'The reader is tools/ci/red-owners.py, and tools/ci/gate-red-reaches-a-person.yml fails the receipt that '
             'names a red no lane owns'),
    'open-reds.json': dict(
        parts=[('map', '.')],
        note='the top-level fields are the reading, not keys: open, failed, cancelled, window, since, newest. A red '
             'has no identity that survives an hour - its run id names one execution and its workflow name repeats - so '
             'this file does not key anything and the run id inside newest is evidence about the newest red rather than '
             'an identity the reader matches on. The reader is tools/ci/open-reds.py, which is also the only writer; '
             'the file carries the time it was measured'),
    'open-reds.txt': dict(
        parts=[('lines', None)],
        note='one sentence, and the key is the whole sentence before the trailing comment: the counts, the cancellation '
             'split and the newest red named by its workflow and its own sentence. The measured time and the newest '
             "red's timestamp sit in the comment after it, because a date in an identity is stale by tomorrow and here "
             'the date IS the measurement. tools/ci/open-reds.py writes it and tools/ci/open-reds.py --line prints it '
             'with no network, so a wake can open the file cheaply'),
    # FIFTEEN THAT WERE NEVER CLASSIFIED, answered 2026-12-25. Each one had a reader and a key that
    # names a thing; nobody had said which. The question for each is the one at the top of this file.
    # THE ONE THAT WAS LEFT UNCLASSIFIED, answered 2026-12-27. The gate was red on the tree it guards - "1 baseline
    # file(s) in tools/ci are not classified in BASELINES, so their keys were never read" - for a file whose reader has
    # existed all along. The question is the one at the top of this file, and the answer is the thing, not the line: a
    # record names the package, the field and where the value comes from, and that triple survives a build moving.
    'packaged-path-producers.json': dict(
        parts=[('records', 'produced')],
        note='key is the triple in produced[] - the package that names a path, the field it names it in, and where the '
             'value comes from - which is the thing the reader (tools/ci/lint-packaged-path-producers.py) matches on; '
             'the producers list and the why are the evidence beside it, not keys, and a build that produces the path '
             'somewhere else keeps the same triple'),
    'retired-workflows.json': dict(
        parts=[('records', 'entries')],
        note='key is the workflow path in entries[]; the reader is tools/ci/check-workflows.py, which maps each entry '
             'by that path and drops the retirement the moment the file changes by a byte or gains a trigger other '
             'than workflow_dispatch. "generated_from_commit" and "count" are measurements beside the rows, not keys - '
             'the rows name workflow files, and a file keeps its path when the tree moves under it'),
    'failing-steps-say-why-baseline.json': dict(
        parts=[('map', 'files')],
        note='key is the workflow path and the value is how many of its steps can exit non-zero without an '
             '::error line - a count per file, which the reader (tools/ci/lint-failing-steps-say-why.py) fails '
             'on when it grows and prompts to lower when it falls. A count is allowed here for the same reason '
             'as the pipefail baseline: the file is the identity and the number is how much of that file is '
             'still silent'),
    'artifact-names-baseline.txt': dict(
        parts=[('lines', None)],
        note='key is "<path> <platform>": the config whose published name carries no ${version} at all, and the '
             'platform it is built for. The reader is tools/ci/lint-artifact-names.py, which matches on that pair; a '
             'line leaves the file by fixing the name, and the file says so'),
    'gate-baseline-main.json': dict(
        parts=[('nested', 'rules')],
        note='key is the rule name inside each section, with its state beside it; the reader is tools/ci/gate-baseline.sh. '
             'The "_commit" field is the tree the baseline was taken on, which is a measurement beside the rows and not '
             'their identity - the rows name rules, and a rule keeps its name when the tree moves under it'),
    'gate-exit-unadopted.json': dict(
        parts=[('records', 'unadopted')],
        note='key is the workflow and the step that re-exits a gate code without going through gate-exit.sh - the step '
             'is the defect, and converting it deletes its row. The reader is tools/ci/lint-gate-exit-adapter.mjs'),
    'gate-rule-owners.json': dict(
        parts=[('map', '.')],
        note='key is the rule name and the value is the lane that owns fixing it, which is what the reader '
             '(tools/ci/gate-baseline.sh) prints beside an unmeasured rule. The rule is the identity; the lane is a '
             'decision recorded next to it'),
    'i18n-version-literals-baseline.txt': dict(
        parts=[('lines', None)],
        note='key is the file, the key-or-value and the string itself, which is what the reader '
             '(tools/ci/lint-i18n-version-literals.py) matches on; a line leaves when the string is deleted or the '
             'version comes out of it, never by editing the line'),
    'lucid-web-copy-baseline.json': dict(
        parts=[('map', 'files')],
        note='key is the path inside lucid-web and the value is the blob sha it had when the drift check was written. '
             'The path is the identity; the sha is the measurement beside it, and the reader '
             '(tools/ci/lucid-web-copy-drift.mjs) compares against it rather than matching on it'),
    'product-list-baseline.json': dict(
        parts=[('nested', 'names')],
        note='key is the file that carries a copy of the product vocabulary and then the names it carries; the reader is '
             'tools/ci/lint-product-lists.py. Each entry is a decision still owed, and the list may only shrink'),
    'readback-baseline.json': dict(
        parts=[('nested', 'named')],
        note='key is the workflow, the job and the step that reads a host it just uploaded to without a named wait '
             'window; the step is the debt. The reader is tools/ci/lint-readback-waits.py, which reports a named step '
             'that stops reading as stale so the list can only shrink'),
    'release-atomicity.json': dict(
        parts=[('nested', 'workflows')],
        note='key is the workflow, classified into "snapshots" (a tag written into the file, never meant to run again) '
             'or "live" (a lane that must publish through publish-platforms.sh). The file is the identity and the list '
             'it sits in is the classification; the reader is tools/ci/lint-release-atomicity.mjs'),
    'step-phases-unadopted.json': dict(
        parts=[('records', 'unadopted')],
        note='key is the workflow, the job and the step whose body does more than one phase - upload, push, live proof, '
             'deployment record - so it can only report that one of them failed. The step is the defect and splitting '
             'it deletes the row; the reader is tools/ci/lint-step-phases.mjs'),
    'step-token-unmeasured-baseline.txt': dict(
        parts=[('lines', None)],
        note='key is <workflow>::<job>::<step> with the reason its token cannot be read on the same line. The reader is '
             'tools/ci/lint-step-token.py, which owns the shrink: a step that stops being unmeasured is reported stale '
             'so it is deleted, and a new unmeasured step fails until it is named here with a reason. The count was 83 '
             'on 2026-12-25 and the list may only fall'),
    'suite-steps-baseline.json': dict(
        parts=[('nested', 'counts')],
        note='key is the workflow and the job, and the numbers beside it are how many of its steps are suites and how '
             'many can be skipped - measurements beside the job, which is the identity. The reader is '
             'tools/ci/suite-steps-can-be-skipped.py, which fails when the count grows'),
    'version-owes-build.json': dict(
        parts=[('map', 'products')],
        note='key is the package.json whose version moved and the value is the output directory it owes in the same '
             'commit. The manifest is the identity and the directory is what it owes; the reader is '
             'tools/ci/version-owes-build.mjs, and adding a product is adding a line'),
    'workflow-filename-baseline.txt': dict(
        parts=[('lines', None)],
        note='key is the workflow file whose name carries a version number, already in the tree when the rule landed. '
             'The reader is tools/ci/lint-workflow-filenames.py, which reports a line for a file that no longer exists '
             'as stale so the list shrinks with the retirement rather than aging into a pass'),
    'workflow-steps.json': dict(
        parts=[('nested', 'jobs')],
        note='key is the workflow and the job, and the value is the ordered list of steps it is supposed to run; the '
             'reader is tools/ci/check-workflow-steps.mjs, which matches the list, so a step cannot disappear as a side '
             'effect of an edit. Adding a step is a deliberate change in two places'),
    'android-identity-baseline.json': dict(
        parts=[('records', 'unchecked')],
        identity=['workflow', 'job'],
        note='key is the workflow and the job in it that ships a package with no build identity of its own - the leg is '
             'the thing, and guarding a leg means deleting its row in the same commit, which the file says. It was '
             'unclassified until 2026-12-17, which made tools/ci/lint-baseline-keys.py exit 1 on every run and kept '
             'workflow-hygiene red by construction'),
    'dispatch-baseline.json': dict(
        parts=[('map', 'named')],
        note='key is the file that dispatches directly, with the reason beside it - the file is the debt, and a file '
             'that stops dispatching is reported as stale so the list can only shrink'),
    'asset-baseline.json': dict(
        parts=[('map', 'assets')],
        numeric_key_ok=True,
        note='key is the asset id and the value is its digest. The id names the thing; the digest is the measurement '
             'beside it, and the file says what to do when one changes: do not update it, that is a replaced kit'),
    'credential-probes.json': dict(
        parts=[('records', 'credentials')],
        identity=['name'],
        note='key is the credential name; the probe and the interval beside it say how it is proved and how often, '
             'which is evidence about the credential and not part of its name'),
    'direct-publishes.json': dict(
        parts=[('map', 'lanes'), ('strings', 'placeholder_lanes')],
        note='key is the workflow file - the lane that publishes without the gate - which is the thing, not a line. '
             'The lanes carry "lines" as evidence of where the publish sits, which is not identity; the '
             'placeholder_lanes list is the same workflow names, written before a reason was recorded for each'),
    'secret-guard-debt.json': dict(
        parts=[('map', 'pairs'), ('map', 'unguarded')],
        note='key is <workflow>:<job>:<secret> in pairs and <workflow> in unguarded - the job that reads a secret, '
             'which is the defect; a job that starts guarding is a row to delete'),
    'served-doc-commit-debt.txt': dict(
        parts=[('lines', None)],
        key_words=1,
        note='key is the surface name and the reason beside it. The surface is the thing; a document URL or a line '
             'would move, and the file only shrinks - a carried surface that starts naming a written commit fails'),
    'unbounded-reads-allowlist.txt': dict(
        parts=[('lines', None)],
        key_words=2,
        note='a count per script, not a key: fails on growth, prompts on shrink (lint-unbounded-reads.py). The '
             'script path is the identity and the number is how many unbounded reads it still carries'),
    'build-checkout-refs-baseline.json': dict(
        parts=[('count', 'moving_ref_build_checkouts')],
        note='one count: build checkouts that take a ref that moves. It is a count and not a key on purpose - the '
             'identity of each site is its file and line, which move every time a file above them changes, and a '
             'key that moved would read as a new defect every day. The lint prints the count and fails on growth.'),
    'release-create-baseline.json': dict(
        parts=[('count', 'ask_then_create')],
        note='one count: create sites that are not idempotent. Same reason as the checkout baseline - a line-number '
             'key would move under every edit above it, so the count is the record and growth is the failure.'),
    'workflow-reader-exceptions.json': dict(
        parts=[('records', 'exceptions')],
        note='key is the reader file plus the workflow family it does not cover, with the reason beside it'),
    'defaulted-inputs-exceptions.json': dict(
        parts=[('records', 'entries')],
        note='key is the file plus the variable name'),
    'emulator-inline-files.json': dict(
        parts=[('paths', 'files')],
        note='key is the workflow path'),
    'gate-rows-frozen.json': dict(
        parts=[('strings', 'entries')],
        note='key is file|rule|the function and the text, with "(line N)" as a placeholder'),
    'gate-rules-baseline.json': dict(
        parts=[('paths', 'files'), ('map', 'retired')],
        note='key is the workflow path'),
    'gate-waivers.json': dict(
        parts=[('records', 'waivers')],
        note='key is the row name, with the reason and date beside it'),
    'inert-set-e-baseline.json': dict(
        parts=[('paths', 'files'), ('map', 'retired')],
        note='key is the file path, the prose says what retired it'),
    'lost-reason-baseline.json': dict(
        parts=[('counts', 'files')],
        note='a count per file, not a key: fails on growth, prompts on shrink (lint-lost-reason.py)'),
    'org-gate-scripts-baseline.json': dict(
        parts=[('strings', 'findings')],
        note='key is org|rule|file|the exact line of shell'),
    'orphan-scripts.json': dict(
        parts=[('map', '.')],
        note='key is the script path, the prose says why it is run by hand'),
    'pipe-status-baseline.json': dict(
        parts=[('records', 'findings')],
        note='key is the file plus the exact pipeline text; the line is printed as a hint only',
        hint_line_ok=True),
    'pre-existing-gates.json': dict(
        parts=[('counts', 'entries')],
        note='a count per gate, not a key: fails on growth, fails while above zero after a fix'),
    'publish-gate-baseline.json': dict(
        parts=[('records', 'entries')],
        note='key is the file, the rule and the step name'),
    'shared-gate-scripts-baseline.json': dict(
        parts=[('records', 'findings')],
        note='key is the rule, the file and the text of the copy; the line is written as 0 and only printed',
        hint_line_ok=True),
    'swallowed-failures-baseline.json': dict(
        parts=[('strings', 'entries')],
        note='key is file|rule|the exact line'),
    'job-permissions-baseline.txt': dict(
        parts=[('lines', None)],
        note='key is <workflow>:<job>'),
    'finding-fixtures.json': dict(
        parts=[('map', '.'), ('nested', 'findings')],
        note='key is the fixture name plus the gate script; the recorded findings inside are compared on the '
             'file and the objection, and a line that moved is a note (lint-finding-shape.py)',
        hint_line_ok=True),
    'windows-image-baseline.txt': dict(
        parts=[('lines', None)],
        note='key is <workflow>:<job>; the comment carries the reason and the deadline, which is prose'),
    'job-writers-baseline.txt': dict(
        parts=[('lines', None)],
        note='key is <workflow>:<job>'),
    'body-writers-baseline.txt': dict(
        parts=[('lines', None)],
        note='key is <workflow>::<job> - the writer, which is the defect; the reader matches on that pair'),
    'build-id-baseline.txt': dict(
        parts=[('lines', None)],
        note='key is the served file path, and the id beside it is the value that file holds. The path is the '
             'thing; a line number would move under every edit above the stamp'),
    'child-failure-baseline.json': dict(
        parts=[('records', 'files')],
        note='key is the file that catches a failed child, which is the defect'),
    'defaulted-inputs-debt.txt': dict(
        parts=[('lines', None)],
        note='key is <file> and the count of defaulted inputs in it; the file is the thing and the count is '
             'the size, never a line'),
    'evidence-exceptions.txt': dict(
        parts=[('lines', None)],
        note='key is <evidence id> and the reason beside it; the id names the committed evidence, not where it sits'),
    'family-assets.json': dict(
        parts=[('nested', 'families')],
        note='key is the product family; each entry names the assets it must carry'),
    'fixture-coverage-debt.txt': dict(
        parts=[('lines', None)],
        note='key is <file> and the count of refusals with no case; the file is the thing'),
    'gate-exit-bypass-baseline.txt': dict(
        parts=[('lines', None)],
        note='key is the file that wraps, copies or flattens the adapter - the file is the defect, and the '
             'finding inside it is re-derived on every run'),
    'gates-without-adapter.txt': dict(
        parts=[('lines', None)],
        note='key is the workflow that runs a gate without gate-exit.sh - the workflow is the debt'),
    'job-timeouts-baseline.json': dict(
        parts=[('records', 'jobs')],
        note='key is <workflow>:<job>, which is the job that has no timeout; the count is the size'),
    'no-has-selector-debt.txt': dict(
        parts=[('lines', None)],
        note='key is the file that carries a :has() selector, which is the defect; empty today'),
    'push-gates-debt.json': dict(
        parts=[('records', None)],
        note='key is the workflow file and its recorded reason; the file is the thing'),
    'selftest-suites.json': dict(
        parts=[('nested', 'runs'), ('nested', 'skip')],
        note='key is the script path in each bucket; a script in none of the three is the finding'),
    'surfaces.json': dict(
        parts=[('nested', 'surfaces')],
        note='key is the surface name; each entry names where it is served and who deploys it'),
    'swallowed-failures-debt.txt': dict(
        parts=[('lines', None)],
        note='key is <file> and the count of swallowed failures in it; the file is the thing'),
    'worker-host-debt.txt': dict(
        parts=[('lines', None)],
        note='key is "<check> <file>" - the rule letter and the file that carries the host literal, which is '
             'the defect; the reader is .github/scripts/no-literal-worker-host.mjs, and it matches on that '
             'string, never on a line'),
    'actionlint-baseline.json': dict(
        parts=[('records', 'entries')],
        note='key is the file, the rule kind and the message - the defect, not the line it sits on'),
    'apk-install-evidence-baseline.json': dict(
        parts=[('records', 'silent')],
        note='key is <workflow>:<job>, which is the publisher; a publisher that starts measuring is a row to '
             'delete in the commit that made it measure'),
    'fixture-coverage.json': dict(
        parts=[('counts', 'files')],
        note='a count per gate file, not a key: how many refusals and cases that file has. The refresh reads the '
             'file itself, and a rule that moved is re-pointed rather than counted twice '
             '(tools/ci/refresh-fixture-coverage.mjs)'),
    'fixture-red-proof.json': dict(
        parts=[('records', 'proofs')],
        identity=['gate', 'case'],
        note='key is the gate and the case. The run id, the job id and the date beside it are the evidence that '
             'the case was seen red, which is a fact about one execution and is frozen on purpose - naming the '
             'execution is the point of a proof, so those fields are named here as evidence and are not identity'),
    'flattened-exit-exceptions.json': dict(
        parts=[('map', 'exceptions')],
        note='key is the caller file and the script it calls, which is the pair that loses the exit code'),
    'keystore-environment-exceptions.json': dict(
        parts=[('records', 'entries')],
        note='key is <workflow>:<job> that reads a keystore name without declaring the signing environment'),
    'pipefail-pipes-baseline.json': dict(
        parts=[('counts', '.')],
        note='a count per file, not a key: fails on growth, prompts on shrink (lint-pipefail-pipes.py)'),
    'scheduled-workflows.json': dict(
        parts=[('map', 'watched')],
        note='key is the workflow file path; the owner and the reason it is watched are prose beside it'),
    'step-token-baseline.txt': dict(
        parts=[('lines', None)],
        note='key is <workflow>::<job>::<step>; the comment on the same line carries why that step is accepted'),
    'sh-script-inputs-allowlist.txt': dict(
        parts=[('lines', None)],
        key_words=1,
        note='key is the script path and the count of bash-only constructs it may carry, with the reason after it; '
             'the reader is tools/ci/lint-sh-script-inputs.py, which fails a file that grows past its count, fails a '
             'file not listed that has any, and reports a line whose construct is gone so it gets removed. The path '
             'is the identity; the number is how much of that file is still carried'),
    'workflow-needs-baseline.json': dict(
        parts=[('records', 'offenders')],
        note='key is the job and the need it names, which is the pair the lint reads'),
    'hygiene-full-known-reds.json': dict(
        parts=[('map', 'reds')],
        note='key is the job name as the full run names it, with the calling job\'s prefix dropped, so the same '
             'job keeps one identity whether it runs in the sweep alone or inside the full run; the owner and the '
             'reason are prose beside it'),
    # SIX THAT WERE NEVER CLASSIFIED, answered 2026-12-30. Each was added by a lane that wrote a baseline and did not
    # answer the question at the top of this file, so their keys had never been read and the check could not say
    # whether they named a thing or a position. The question is the same for all six; the answers are not, and one of
    # them is not a key map at all. That is said here rather than being forced into a shape it does not have.
    'android-body-gate-baseline.txt': dict(
        parts=[('lines', None)],
        note='key is the workflow file that publishes an APK without running tools/release/check-body-says-install.py; '
             'the reason after the comment marker is prose beside it. The reader is tools/ci/lint-android-body-gate.py, '
             'which matches on the file name and reports a line whose workflow now runs the gate as stale, so the list '
             'shrinks when a lane wires the gate rather than ageing into a pass'),
    'generated-trees.json': dict(
        parts=[('records', 'trees')],
        identity=['tree'],
        note='key is the tree path in trees[] - the directory that is generated from a source by a build script. '
             '"regenerates" is the command that rebuilds it and "refused_by" is the guard that refuses a stale one, '
             'both evidence about that tree rather than its identity; the reader is tools/ci/lint-generated-trees.py, '
             'which searches for build scripts and matches each tree by its path. The what/why/discovery fields are '
             'the document explaining itself'),
    'mode-flag-refusal-baseline.json': dict(
        parts=[('records', 'entries')],
        identity=['script'],
        note='key is the script a workflow invokes with a self-test flag it never parses, so a misspelling runs the '
             'live check; the owner and the due date are the decision recorded beside it, not identity. The reader is '
             'tools/ci/lint-mode-flag-refusal.py, which matches on the script path, and fixing the script deletes its '
             'row'),
    'release-create-target-baseline.json': dict(
        parts=[('strings', '.')],
        note='key is "<workflow path>: <the gh release create command as written>", whitespace collapsed, with an '
             'ordinal only when one file creates two identical releases. The site is the command and not its line '
             'number - the reader collapses whitespace so a re-indent is not a new site, and its own self-test proves '
             'a create that moves down a line is the same site. It is the only file here whose key is a command '
             'rather than a path, and that is deliberate: the defect is the command, and the command is what has to '
             'gain --target'),
    'surface-unreadable-baseline.json': dict(
        parts=[('strings', 'unreadable')],
        note='key is the surface name in unreadable[] - a surface that could not be read when this record was taken. '
             'THIS FILE IS A RECORD AND NOT A KEY MAP, and it says so: date, writer and note are the reading\'s own '
             'header, and the rows are what that reading found. The reader is tools/ci/surface-unreadable.mjs, which '
             'compares the set against what can be read now'),
    'version-literal-exceptions.json': dict(
        parts=[('records', '.')],
        identity=['path', 'input'],
        note='key is the file and the workflow input whose default is a version literal - the pair the reader '
             '(tools/ci/check-version-literal-defaults.mjs) matches on. The reason is the argument beside it, and an '
             'exception leaves the file when the default stops being a literal'),
}

# No `@N` here: `wrangler@4` is a version pin in the pipeline text, not a line, and a check that reds on a
# version pin is the same fault it exists to catch, one level up.
LINE_NUMBER = re.compile(r'(?:\bline\s+\d+\b|:\d+\b\s*$|#L\d+\b|\bL\d+\b)', re.I)
RUN_ID = re.compile(r'\b(?:run|job|attempt)\s+\d{4,}\b|\b\d{7,}\b')
SHA = re.compile(r'\b(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,40}\b')
DATE = re.compile(r'\b20\d\d-\d\d-\d\d\b|\b\d\d:\d\d\b|\b20\d\d/\d\d/\d\d\b')

POSITION = [
    (LINE_NUMBER, 'a line number'),
    (RUN_ID, 'a run or job id'),
    (SHA, 'a commit sha'),
    (DATE, 'a date or clock time'),
]


def keys_of(doc, kind, where, identity_fields=None, key_words=None):
    """The identity strings of one part of one baseline document.

    Each item is (key, shape) and, for a record, the record's non-prose fields as a third element, because a
    field called "line" is a claim about how the gate matches and not just another word in the key.

    identity_fields names the fields that ARE the key, for a record whose other fields are evidence about one
    execution. A proof that a case was seen red has to say which run it was seen in, and that run id is a
    fact about the proof rather than a position in the tree - so the file says which two fields name the
    thing, and the rest is allowed to be a date or a run id without this check calling it stale.
    """
    if kind == 'lines':
        # The key is what sits before a trailing comment. windows-image-baseline.txt writes
        # `<workflow>:<job>  # why it is at risk until 2027-01-15`, and the deadline there is deliberate
        # prose - a baseline line with no deadline is a permanent blind spot in a nicer format.
        out = []
        for ln in str(doc).splitlines():
            ln = ln.strip()
            if not ln or ln.startswith('#'):
                continue
            # A tab starts the reason too: evidence-exceptions.txt writes `<evidence id>\t<why it is
            # excepted>`, and the why legitimately names the commit and the date the exception was taken.
            # The same principle as the comment - the key is what sits before the prose, not the prose.
            key = ln.partition('#')[0].split('\t')[0].strip()
            if key_words:
                # Some ratchets write '<identity> <count> <reason>' with no comment marker, so the reason would
                # otherwise become part of the key and a reason that names a date would read as a stale key.
                # key_words says how many leading fields are the identity; the rest is prose.
                key = ' '.join(key.split()[:key_words])
            out.append((key, 'line'))
        return out
    part = doc if where == '.' else (doc.get(where) if isinstance(doc, dict) else None)
    if part is None:
        return []
    if kind == 'paths':
        return [(str(k), 'path') for k in part if isinstance(k, str)]
    if kind == 'strings':
        return [(k, 'line') for k in part if isinstance(k, str)]
    if kind in ('map', 'counts'):
        return [(str(k), 'path') for k in (part.keys() if isinstance(part, dict) else [])]
    if kind == 'nested':
        # A map whose values hold a list of recorded findings, as finding-fixtures.json does: the map key
        # names the fixture and the gate, and the findings inside carry the wording that is compared.
        out = []
        for name, val in (doc.items() if isinstance(doc, dict) else []):
            for rec in ((val or {}).get(where) or [] if isinstance(val, dict) else []):
                if not isinstance(rec, dict):
                    continue
                fields, lines = [], []
                for fname, value in rec.items():
                    if fname.lower() == 'line' or fname.lower().endswith('_line'):
                        lines.append(('LINE_FIELD', str(value)))
                    elif fname.lower() not in PROSE and isinstance(value, (str, int)):
                        fields.append((fname, str(value)))
                identity = ' | '.join(v for _, v in fields)
                out.append(('%s | %s' % (name, identity), 'record', tuple(lines + fields)))
        return out
    if kind == 'records':
        out = []
        for rec in (part if isinstance(part, list) else []):
            if not isinstance(rec, dict):
                out.append((str(rec), 'record', ()))
                continue
            if identity_fields:
                key = ' | '.join(str(rec.get(f, '')).strip() for f in identity_fields)
                line_fields = [(n, str(v)) for n, v in rec.items()
                               if n.lower() == 'line' or n.lower().endswith('_line')]
                out.append((key, 'record', tuple(('LINE_FIELD', v) for _, v in line_fields)))
                continue
            fields = []
            for name, value in rec.items():
                if name.lower() in PROSE:
                    continue
                if name.lower() == 'line' or name.lower().endswith('_line'):
                    # A line is never identity, so it never joins the key text. Whether it is allowed at all
                    # is the hint_line_ok question, asked per file below.
                    fields.append(('LINE_FIELD', str(value)))
                elif isinstance(value, (str, int)):
                    fields.append((name, str(value)))
            vals = [v for n, v in fields if n != 'LINE_FIELD']
            out.append((' | '.join(vals), 'record', tuple(fields)))
        return out
    return []


def scan_file(path, spec):
    """(fails, reviews, key count) for one baseline file."""
    fails, reviews, keys = [], [], 0
    try:
        text = open(path, encoding='utf-8').read()
        doc = json.loads(text) if path.endswith('.json') else text
    except Exception as exc:  # a baseline that cannot be read is a 3, never a pass
        return [('COULD NOT READ %s: %s' % (path, exc), 3)], [], 0
    for kind, where in spec['parts']:
        got = keys_of(doc, kind, where, spec.get('identity'), spec.get('key_words'))
        if not got and where is not None and kind in ('records', 'paths', 'strings', 'map', 'counts') and (
                doc if where == '.' else doc.get(where)) is None:
            fails.append(('%s: the part %r named in BASELINES is not in the file' % (path, where), 1))
            continue
        if kind == 'counts' and got:
            reviews.append('%s: %d count(s), one per key - a count is not an identity, and it is allowed here '
                           'only because the gate fails on growth and prompts on shrink' % (path, len(got)))
        for item in got:
            key = item[0]
            fields = item[2] if len(item) > 2 else ()
            keys += 1
            if kind == 'counts':
                continue
            if not key.replace('|', '').strip():
                fails.append(('%s: a record names nothing - the fields this file says are its identity are all '
                              'empty, so the entry cannot be matched to anything: %r' % (path, key[:160]), 1))
                continue
            for pattern, why in POSITION:
                # A numeric id is a run or job id unless the file says its ids ARE the artifacts. GitHub's
                # release asset ids are numbers, they name the file rather than an execution, and they are what
                # asset-baseline.json compares a re-upload against - so the file declares that, with a reason.
                if pattern is RUN_ID and spec.get('numeric_key_ok'):
                    continue
                if pattern.search(key):
                    fails.append(('%s: a key carries %s: %r' % (path, why, key[:160]), 1))
                    break
            for name, value in fields:
                if name == 'LINE_FIELD' and not spec.get('hint_line_ok'):
                    fails.append(('%s: a record carries a line field (%s) and this file is not marked '
                                  'hint_line_ok, so nothing has said the gate matches on something else: %r'
                                  % (path, value, key[:160]), 1))
    return fails, reviews, keys


def sweep(root, table):
    """Every baseline in <root>/tools/ci, classified or refused. Returns (fails, reviews, lines)."""
    ci = os.path.join(root, 'tools', 'ci')
    present = sorted({os.path.basename(p) for p in
                      glob.glob(os.path.join(ci, '*.json')) + glob.glob(os.path.join(ci, '*.txt'))})
    fails, reviews, lines = [], [], []
    unclassified = []
    for name in present:
        path = os.path.join(ci, name)
        if name not in table:
            unclassified.append(name)
            continue
        spec = table[name]
        f, r, n = scan_file(path, spec)
        fails.extend(f)
        reviews.extend(r)
        lines.append('  %-6s %s  %d key(s): %s' % ('FAIL' if f else ('review' if r else 'ok'),
                                                   os.path.relpath(path, root), n, spec['note']))
    # ONE RED, NOT FIFTEEN. Measured 2026-12-25: fifteen baseline files were unclassified, and the check
    # printed fifteen failures that all said the same sentence. A gate that fails for one reason fifteen
    # times reads like fifteen problems and costs everyone a pass to find out it is one, so the whole set
    # is reported once, with the count and the list, and the annotation says the same thing.
    if unclassified:
        fails.append(('%d baseline file(s) in tools/ci are not classified in BASELINES, so their keys were '
                      'never read: %s - answer the question at the top of this file about each one (does the '
                      'key name the thing, or where the thing currently sits?) and add a line for it.'
                      % (len(unclassified), ', '.join(unclassified)), 1))
    return fails, reviews, lines, unclassified


def report(fails, reviews, lines, unclassified=()):
    print('baseline-keys: does the key name the thing, or where the thing currently sits?')
    for ln in lines:
        print(ln)
    for r in reviews:
        print('  review %s' % r)
    for msg, code in fails:
        print(('COULD NOT MEASURE: ' if code == 3 else 'FAIL: ') + msg)
        # An annotation per bad key, so a phone shows which key is wrong rather than an exit code.
        annotate_error('baseline-keys', ('COULD NOT MEASURE: ' if code == 3 else 'FAIL: ') + msg)
    # The summary counts the unclassified files as examined and as their own number, so "1 key bad" can
    # never stand in for "15 files nobody classified" - the two are different debts.
    bad = sum(1 for _, code in fails if code != 3) - (1 if unclassified else 0)
    print('baseline-keys: %d file(s) examined, %d bad key(s), %d unclassified file(s), %d count map(s) reviewed'
          % (len(lines) + len(unclassified), max(bad, 0), len(unclassified), len(reviews)))
    if any(code == 3 for _, code in fails):
        return 3
    return 1 if fails else 0


SELFTEST = [
    # One case per shape the table learned, and each one is a key that FITS the new shape and is still wrong: a
    # shape that cannot produce a failing case is not a shape, it is a hole with a name.
    #
    # WHICH CASE CATCHES A REMOVED GUARD, because it is not the same one for all three, and the next person will
    # copy whichever pattern looks like the others. Measured by removing each guard in turn:
    #   key_words ignored            -> the PASSING case goes red (the reason's date becomes the key)
    #   numeric_key_ok skipped       -> the PASSING case goes red (the asset id reads as a run id)
    #   the line-field check removed -> the WRONG case goes red
    # So for the first two the wrong-key case proves the shape is not a blanket exemption and proves nothing about
    # whether the shape works; the passing case is what proves that. A fourth shape needs BOTH, and the person
    # adding it should write down which of its two cases actually notices.
    ('key_words: the identity itself carries a run id',
     {'a.txt': dict(parts=[('lines', None)], key_words=2, note='x')},
     {'a.txt': 'tools/ci/run-50065263707.mjs 2 carried over 2026-12-17, not yet given a deadline'}, 1),
    ('key_words: the same line with a clean identity - the date in the reason is prose, not the key',
     {'a.txt': dict(parts=[('lines', None)], key_words=2, note='x')},
     {'a.txt': 'tools/ci/check.mjs 1 carried over 2026-12-17, not yet given a deadline'}, 0),
    ('numeric_key_ok: a key that is a date rather than an artifact id',
     {'a.json': dict(parts=[('map', 'assets')], numeric_key_ok=True, note='x')},
     {'a.json': {'assets': {'2026-12-17': {'sha256': 'abc'}}}}, 1),
    ('numeric_key_ok: an asset id, which is what the flag is for',
     {'a.json': dict(parts=[('map', 'assets')], numeric_key_ok=True, note='x')},
     {'a.json': {'assets': {'826902814': {'sha256': 'abc'}}}}, 0),
    ('records+identity: the name is the key and a line field beside it is still fatal',
     {'a.json': dict(parts=[('records', 'entries')], identity=['name'], note='x')},
     {'a.json': {'entries': [{'name': 'RELEASE_TOKEN', 'line': 41}]}}, 1),
    ('records+identity: a probe beside the name is evidence, not a position',
     {'a.json': dict(parts=[('records', 'entries')], identity=['name'], note='x')},
     {'a.json': {'entries': [{'name': 'RELEASE_TOKEN', 'probe': 'github:private-contents-read'}]}}, 0),
    ('a key carrying a line number',
     {'a.json': dict(parts=[('records', 'entries')], note='x')},
     {'a.json': {'entries': [{'file': 'w.yml', 'where': 'finalize :: Publish (line 141 of the step)'}]}}, 1),
    ('the same key with the line gone',
     {'a.json': dict(parts=[('records', 'entries')], note='x')},
     {'a.json': {'entries': [{'file': 'w.yml', 'where': 'finalize :: Publish the release'}]}}, 0),
    ('the (line N) placeholder, which is the right form',
     {'a.json': dict(parts=[('strings', 'entries')], note='x')},
     {'a.json': {'entries': ['m.sh|one-sample|in dims(): identify is read once (line N) and the row verdicts']}}, 0),
    ('a key carrying a run id',
     {'a.json': dict(parts=[('strings', 'entries')], note='x')},
     {'a.json': {'entries': ['publish.yml|green|published from run 48706055479']}}, 1),
    ('a key carrying a commit sha',
     {'a.json': dict(parts=[('strings', 'entries')], note='x')},
     {'a.json': {'entries': ['publish.yml|green|published from 0d15ce32']}}, 1),
    ('a key carrying a date',
     {'a.json': dict(parts=[('map', '.')], note='x')},
     {'a.json': {'gate-2026-12-11': 'carried'}}, 1),
    ('a reason carrying a date, which is fine',
     {'a.json': dict(parts=[('records', 'entries')], note='x')},
     {'a.json': {'entries': [{'file': 'a.sh', 'var': 'APK', 'reason': 'frozen 2026-12-09: owns this file'}]}}, 0),
    ('a line field the reader only prints',
     {'a.json': dict(parts=[('records', 'entries')], note='x', hint_line_ok=True)},
     {'a.json': {'entries': [{'file': 'w.yml', 'line': 799, 'text': 'sha256sum x | tee y'}]}}, 0),
    ('a line field nobody verified',
     {'a.json': dict(parts=[('records', 'entries')], note='x')},
     {'a.json': {'entries': [{'file': 'w.yml', 'line': 799, 'text': 'sha256sum x | tee y'}]}}, 1),
    ('a version pin in the text is not a line number',
     {'a.json': dict(parts=[('records', 'entries')], note='x', hint_line_ok=True)},
     {'a.json': {'entries': [{'file': 'w.yml', 'line': 145,
                              'text': 'npx --yes wrangler@4 pages deploy x --branch="$BRANCH"'}]}}, 0),
    ('a date beside the key, which gate_verdict.py requires', {'a.json': dict(parts=[('records', 'waivers')], note='x')},
     {'a.json': {'waivers': [{'row': 'nur-android/audio-probe', 'reason': 'no audio device', 'date': '2026-12-11'}]}}, 0),
    ('a baseline line whose comment carries a deadline',
     {'a.txt': dict(parts=[('lines', None)], note='x')},
     {'a.txt': '# header 2026-01-01\nw.yml:build  # runs an exe until 2027-01-15\n'}, 0),
    ('a baseline line whose key carries a line number',
     {'a.txt': dict(parts=[('lines', None)], note='x')},
     {'a.txt': 'w.yml:build (line 40)  # until 2027-01-15\n'}, 1),
    ('a fixture whose recorded findings carry a line the reader only prints',
     {'a.json': dict(parts=[('map', '.'), ('nested', 'findings')], note='x', hint_line_ok=True)},
     {'a.json': {'g/lint-x.py': {'findings': [{'path': 'w.yml', 'line': 106, 'objection': 'no checkout'}],
                                 'recorded': 'recorded 2026-12-11 from the tree at ab9228db5'}}}, 0),
    ('a count map, which is reviewed and not failed',
     {'a.json': dict(parts=[('counts', 'files')], note='x')},
     {'a.json': {'files': {'a.sh': 3}}}, 0),
    ('a baseline nobody classified', {}, {'a.json': {'entries': ['anything']}}, 1),
    # The exception this file grew on 2026-12-13, and the case that keeps it narrow. A proof record says which
    # run the case was seen red in, and that is a fact about one execution: allowed only for the fields the file
    # declares as evidence, never for the fields that name the thing.
    ('a proof record whose run id is evidence, in a file that names its identity',
     {'a.json': dict(parts=[('records', 'proofs')], identity=['gate', 'case'], note='x')},
     {'a.json': {'proofs': [{'gate': 'tools/x.sh', 'case': 'a reader that accepts a refusal',
                             'run_id': '48777026579', 'job_id': '150930457071', 'date': '2026-12-12'}]}}, 0),
    ('the same file with the run id in a field that names the thing',
     {'a.json': dict(parts=[('records', 'proofs')], identity=['gate', 'run_id'], note='x')},
     {'a.json': {'proofs': [{'gate': 'tools/x.sh', 'run_id': '48777026579'}]}}, 1),
    # A file with no identity named must not let the first record's key leak into the second: the parameter
    # that names the identity fields and the local that collects them were the same word, and a two-record
    # fixture is what shows it.
    ('two records in a file with no identity named, the second of which must not inherit the first key',
     {'a.json': dict(parts=[('records', 'entries')], note='x')},
     {'a.json': {'entries': [{'workflow': 'a.yml', 'job': 'one'}, {'workflow': 'b.yml', 'job': 'two'}]}}, 0),
    ('a proof record whose identity fields are all empty',
     {'a.json': dict(parts=[('records', 'proofs')], identity=['gate', 'case'], note='x')},
     {'a.json': {'proofs': [{'gate': '', 'case': '', 'run_id': '48777026579'}]}}, 1),
    # THE SIX CLASSIFIED ON 2026-12-30, one planted case each, so the classification cannot rot back into the
    # unclassified state that kept workflow-hygiene red. Each fixture is the real file's shape, and each is paired
    # with the entry that now reads it.
    ('android-body-gate-baseline.txt: the workflow file is the key and the reason is prose',
     {'android-body-gate-baseline.txt': dict(parts=[('lines', None)], note='x')},
     {'android-body-gate-baseline.txt': '# header 2026-12-11\n'
                                        'almahdy-android.yml  # not wired yet: publishes without the body gate\n'}, 0),
    ('generated-trees.json: the tree path is the key, the command and the guard are evidence',
     {'generated-trees.json': dict(parts=[('records', 'trees')], identity=['tree'], note='x')},
     {'generated-trees.json': {'what': 'trees generated by a build',
                               'trees': [{'tree': 'cortex/site-src', 'regenerates': 'cd cortex/site-src && node build.mjs',
                                          'refused_by': 'cortex-web-deploy.yml step 7, from run 52107572993'}]}}, 0),
    ('mode-flag-refusal-baseline.json: the script is the key, the owner and the due date are the decision',
     {'mode-flag-refusal-baseline.json': dict(parts=[('records', 'entries')], identity=['script'], note='x')},
     {'mode-flag-refusal-baseline.json': {'entries': [{'script': 'almahdy-android-src/gate/airplane.sh',
                                                       'owner': 'product gate lanes', 'due': '2027-01-07',
                                                       'why': 'the catch-all arm runs the live path'}]}}, 0),
    ('release-create-target-baseline.json: the command is the key, not its line number',
     {'release-create-target-baseline.json': dict(parts=[('strings', '.')], note='x')},
     {'release-create-target-baseline.json': ['.github/workflows/android-icons-1.yml: gh release create "$tag" $R',
                                              '.github/workflows/cortex-apk-511.yml: gh release create omniverse-v5.11.0 '
                                              '--draft --title "CORTEX Android 5.11.0"']}, 0),
    ('surface-unreadable-baseline.json: the surface is the key, the date and the writer are the reading\'s header',
     {'surface-unreadable-baseline.json': dict(parts=[('strings', 'unreadable')], note='x')},
     {'surface-unreadable-baseline.json': {'date': '2026-12-30T03:18:49Z', 'writer': 'aethongroup',
                                           'note': 'FIRST READING: the surfaces that could not be read',
                                           'unreadable': ['aethongroup', 'ident-web']}}, 0),
    ('version-literal-exceptions.json: the file and the input are the key, the reason is the argument',
     {'version-literal-exceptions.json': dict(parts=[('records', '.')], identity=['path', 'input'], note='x')},
     {'version-literal-exceptions.json': [{'path': '.github/workflows/sentrix-desk-2216.yml',
                                           'input': 'builder_override',
                                           'reason': 'the NSIS template guard test knob, frozen 2026-12-11'}]}, 0),
    # AND THE SHAPE THAT WOULD UNDO IT. Classified without its identity, generated-trees.json puts the guard beside
    # the tree into the key, and that guard names the run it was measured on - a fact about one execution, which the
    # identity field exists to keep out of the identity. Shown rather than described.
    ('generated-trees.json classified without its identity: the guard\'s run id joins the key',
     {'generated-trees.json': dict(parts=[('records', 'trees')], note='x')},
     {'generated-trees.json': {'trees': [{'tree': 'cortex/site-src', 'regenerates': 'node build.mjs',
                                          'refused_by': 'cortex-web-deploy.yml step 7, from run 52107572993'}]}}, 1),
]


def self_test():
    import tempfile
    bad = 0
    for name, table, files, want in SELFTEST:
        with tempfile.TemporaryDirectory() as tmp:
            os.makedirs(os.path.join(tmp, 'tools', 'ci'))
            for fname, body in files.items():
                with open(os.path.join(tmp, 'tools', 'ci', fname), 'w', encoding='utf-8') as fh:
                    fh.write(body if isinstance(body, str) else json.dumps(body))
            fails, reviews, lines, _unc = sweep(tmp, table)
            got = 3 if any(c == 3 for _, c in fails) else (1 if fails else 0)
            if got != want:
                bad += 1
                print('  WRONG %s: wanted %d, got %d (%s)' % (name, want, got, fails[:1]))
    print('self-test: %d planted case(s), %d wrong' % (len(SELFTEST), bad))
    return 1 if bad else 0


def main():
    if '--self-test' in sys.argv:
        return self_test()
    fails, reviews, lines, unclassified = sweep(ROOT, BASELINES)
    return report(fails, reviews, lines, unclassified)


if __name__ == '__main__':
    sys.exit(main())
