#!/usr/bin/env python3
"""A gate that gains a rule must gain a fixture for it in the same change.

Why this exists. The fleet's rule is that every refusal in a gate file carries a fixture that must fail it, and
nothing enforced it: the count of files with refusals and no self-test at all was measured at 84 on 11 December,
by hand, twice, with two different grep patterns and two different answers. A rule enforced by remembering is
not enforced.

One blind spot, said out loud: this file is not in the record it writes, so the counts of the measuring
tool itself are the one number the record cannot audit. Every audit has one at its own centre; the honest
version is to say where it is rather than leave it as a curiosity for whoever notices next.

What it measures, and what it does not. For each gate file it counts two things: the refusals the file can raise
(lines that print FAIL, COULD-NOT-RUN or CANNOT) and the assertions its own self-test makes (lines that record a
case passing or failing). Neither count is the truth about coverage - a refusal in a shared helper is counted
where the helper is, and one assertion can exercise several rules - so the numbers are recorded as a ratio that
may only improve, not as a claim that every rule is proved. What it does catch, exactly, is the case the rule is
about: a change that adds a refusal without adding a case.

    python3 tools/ci/lint-fixture-coverage.py            # compare against the record
    python3 tools/ci/lint-fixture-coverage.py --write    # record today's numbers (a debt, not an amnesty)
    python3 tools/ci/lint-fixture-coverage.py --report    # print the worst files and say what the count means
    python3 tools/ci/lint-fixture-coverage.py --self-test

Converting a file to the declared-refusals contract, in this order, because the other order costs an hour:

  1. convert the file (declare_refusal / declare at each refusal site, fired_refusal / fired in each case,
     and a --refusals mode that runs the self-test and then dumps the two lists)
  2. set "contract": "declared" on that file's entry in the record - by hand, one entry, nothing else
  3. python3 tools/ci/lint-fixture-coverage.py --write-changed --only <path>

Step 2 is the one that is easy to miss, and it does not fail loudly: --write-changed reads the record to
decide HOW to measure a file, so a file whose entry is not yet flagged is measured by the old spelling
count and the write records those numbers - 27 refusals and 11 cases for a file that declares 26 ids and
fires 26, which then looks like a regression the conversion did not cause. Flag first, write second.
"""
import datetime
import glob
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import importlib.util as _ilu
_spec = _ilu.spec_from_file_location('refusal_contract', os.path.join(HERE, 'refusal-contract.py'))
refusal_contract = _ilu.module_from_spec(_spec)
_spec.loader.exec_module(refusal_contract)  # a reader of declared ids, not a counter of spellings
ROOT = os.path.dirname(os.path.dirname(HERE))
RECORD = os.path.join(HERE, 'fixture-coverage.json')
# The record this repository ships. The debt file excuses findings in that record only; the self-test
# swaps RECORD for a temporary one, and a debt list applied to it would be all stale entries.
REAL_RECORD = RECORD
# Writing a case in Python: put the diagnostic behind a helper named st_ok/st_bad rather than printing
# "FAIL ..." at the call site. This pattern counts a print carrying FAIL as a refusal site, so three inline
# case diagnostics read as three more rules with no cases behind them - measured on
# tools/ci/lint-defaulted-inputs.py on 2026-12-14, where the cases existed, ran, and were invisible to the
# count until they went through helpers.
REFUSAL = re.compile(r'(?:echo|print|printf|console\.log|console\.error)[^\n]{0,80}'
                     r'(?:FAIL|COULD-NOT-RUN|COULD NOT MEASURE|CANNOT MEASURE|COULD NOT LOOK)')
# A self-test records its cases as they run. Anything that says a case passed or failed is an assertion, in any
# spelling the tree uses - the first version of this file's own measurement missed --selftest entirely.
# `selftest` bare, not only `selftest ok`: three suites print "selftest passed" and the record read them as
# having no cases at all. This is not a widened measurement to buy a green - those suites run their cases and
# print them - it is the record learning the word the tree already uses.
# A refusal does not have to be written inside an echo. page-run-verdict.mjs builds its sentence in a returned
# {code, line} object and the caller prints it, so when the file moved from console.log to a returned verdict the
# record's count fell from 7 to 5 while both refusals stayed, with their exit codes, in the file. A message that
# names a verdict in a returned or assigned field is a refusal site too.
VERDICT_LINE = re.compile(r'(?:line|why|message|detail|reason)\s*:\s*[`\'"][^`\'"\n]{0,160}?'
                          r'(?:FAIL|COULD-NOT-RUN|COULD NOT MEASURE|CANNOT MEASURE|COULD NOT LOOK|COULD-NOT-MEASURE)')
# `st_case` and `st_bad` are how deploy-prism.sh and the other deploy scripts record their cases: every case
# is a call to one of the two, and neither word was in this pattern. On 2026-12-13 deploy-prism's own suite
# printed "selftest passed: 10 cases" while the record said 4 - the counter was reading the file correctly and
# counting the wrong words. A file's own case count disagreeing with the number this gate records is the same
# defect as a refusal nobody has watched fire, one layer down: the thing measuring was wrong, not the thing
# measured. The spellings below are the ones the tree actually uses, taken from the files, not invented here.
# expectFail was in this pattern until 2026-12-18 and no file in the tree counts on it any more: removing it
# changed nothing in the whole-tree run, which is the measurement that makes it safe to delete rather than the
# claim that it was unused. It is gone so that the next file written with it is counted as having no case, which
# is the truth - the gate does not read that word.
# A CASE IS A NAMED ASSERTION, and these are the spellings the fleet uses for one. Two were missing and the
# record reported their files as having none, which is the blindness-as-absence defect sitting inside the thing
# that counts the fixtures - the same class this whole record exists to expose:
#   check('a .txt that is not digest text is still a payload', ...)   assert-published.mjs: 12 of them, and the
#       record said "0 cases, nobody-runs-it" while running the file printed "selftest: 12/12 case(s) behaved".
#   echo "self-test ok: ..."                                          check-cortex-routes.sh: the hyphenated
#       spelling was matched and the two-word one was not.
# Both are narrow on purpose: `check(` only counts when its first argument is a quoted description, and
# "self-test ok" only when it is followed by one, so a file that calls check() for something else does not move.
ASSERT = re.compile(r'(?:PASS self-test|selftest|PASS\b.*self|SELF-TEST FAIL|SELFTEST FAIL|self-test:|'
                    r'self-test ok|self_test|assert |problems\.append|failures\.push|st_case|st_bad|ap_case|st_ok|'
                    r'check\(\s*[\'"`]|expectPass)', re.I)
# A suite that exists but prints nothing the record recognises is not a suite with no cases: it is one whose
# count could not be read. That is the same blindness-as-absence defect the gates spent a night clearing,
# sitting inside the thing that counts the fixtures.
SUITE = re.compile(r'--self-?test\b', re.I)
# A suite may declare its own case count, and then the declaration is the claim and the run is what checks it.
# Why this exists: the counts above read the SPELLING of an assertion in the source, so a suite whose cases are
# rows in a table never moved its number. Measured 2026-12-14: apk-vs-site.py had 18 cases in its table and was
# counted as 8; build-lucid-desktop-linux.sh gained three real rows and stayed at 4; verdict-test.sh prints ten
# "PASS:" lines and was counted as 0. The lint was inferring from text instead of reading what happened, which
# is the defect it exists to catch, one layer down.
#
# So a file may say CASES_DECLARED=<n>, and then it must print CASES RUN: <n> from a counter that increments
# where a case is executed - not a constant typed beside the declaration, because then we would have replaced an
# unreliable inference with a reliable falsehood. The suite itself fails when the two disagree, and this lint
# fails a declaration that nothing backs.
# A wrapper does not refuse anything. build-lucid-desktop-linux.sh calls deb-sandbox-gate.sh and turns its verdict
# into its own exit; the refusal is that gate's, and that gate's suite proves it in both directions. Counting the
# wrapper's `|| { echo FAIL; exit 1; }` as a refusal of its own asks for a case that would have to rebuild the deb
# to reach it, which is a case nobody can write and nobody should. So a line may say where the refusal really
# lives: `# delegated: <file>` on the line or the one above it. It is subtracted from this file's count, but only
# when that file exists and has cases of its own - a pointer at a file that proves nothing is not a delegation,
# it is an excuse, and it is named as one.
DELEGATED = re.compile(r'delegated:\s*([A-Za-z0-9_./-]+\.(?:sh|py|mjs|js))')
DECLARED = re.compile(r'^\s*(?:export\s+)?CASES_DECLARED\s*=\s*(\d+)\s*$', re.M)
CASES_RUN = re.compile(r'CASES RUN:')
COUNTER = re.compile(r'cases\s*=\s*\$\(\(\s*cases\s*\+\s*1\s*\)\)|\$?\(\(\s*cases\s*\+\s*1\s*\)\)'
                     r'|cases\s*\+=\s*1|cases\s*\+\+|len\(passed\)\s*\+\s*len\(failed\)'
                     r'|len\(cases\)|len\(CASES\)')
# Who owns which part, because two lanes edit this file. The record's write path - --write, --write-changed,
# plan_changes and what a refresh prints - belongs to the Al-Hayat lane. The coverage rule - what counts as a
# refusal and a case, the case-region credit, the fragments, and the fields this adds to each record entry -
# belongs to the hygiene lane. Proposed by hygiene on 2026-12-13 and NOT yet confirmed by that lane, which is
# why it is written here rather than assumed: if the split changes, change it here first, so the next person
# reads one owner per part instead of two lanes' proofs colliding in a rebase nobody reads.
#
# What the no-refusal-without-a-case rule guarantees now, and what it does not. A file that adds a refusal must
# also change the part of itself that runs its cases: the record carries a hash of that part, so one new refusal
# answered by a case that moved is credited instead of failed. That is not proof of dependence. It was measured
# the other way on 2026-12-13: a refusal and an echo naming its sentence were added to tools/release/tag-exact.sh,
# this lint credited it, and with the refusal removed the suite still passed - the case named the message and
# depended on nothing. So the division of labour is written here rather than implied: this lint guarantees that
# every new refusal comes with a case that moved and names it, and removing the rule and watching a case go red is
# what proves dependence, which the lane does by hand and says in its commit. A credit is one refusal deep on
# purpose - a record whose cases are stale would otherwise credit every later refusal that touches nothing - and
# the note it prints asks for the record to be re-pointed with --write once the proof is in, so it cannot be reused.
#
# A file that is not a suite and should not be asked for a case. Recorded with its reason, printed on every
# run: a runner executes other rules and has no cases of its own, and inventing a self-test for it would be a
# count filled with theatre.
NON_SUITE = {
    'tools/ci/gates-local.sh': 'a runner, not a suite: it executes every rule in the tree and prints their '
                               'verdicts. It has no cases of its own, so a count here would measure nothing',
    'tools/desktop/check-window-dots.mjs': 'a checker whose cases live beside it: every refusal in it is '
                                           'driven by tools/ci/window-dots.test.sh, which renders a bar '
                                           'through it and repaints one dot to prove the refusal fires',
    # Read on 2026-12-13, when the record counted these eight as gates nobody runs. They are not gates: asking
    # them for a case would be asking a report to prove itself. The reasons are the ones a reader needs.
    'tools/lang-census.mjs': 'a report, not a gate: how much of LUCID each language has, printed for a person '
                             'deciding what to translate next',
    'tools/release/ai-account-spend.mjs': 'a report, not a gate: Workers AI spend per model and per hour, read '
                                          'with a token the caller supplies',
    'tools/release/prism-fill-keys.mjs': 'an authoring tool: it writes a translation into every pack and leaves '
                                         'a record; the gate that judges the result is i18n-script-gate.mjs',
    'tools/release/prism-i18n-fill.mjs': 'an authoring tool: it fills English strings into the packs, and the '
                                         'checks that judge them are the i18n gates',
    'tools/release/ota-card-shot.mjs': 'a screenshot tool: it photographs the update card in a language, for a '
                                       'person to look at',
    'tools/release/read-package-credit.mjs': 'a reader, not a check: it prints the credit out of a built '
                                             'package, documented in docs/build-notes.md',
    'tools/smoke/lucid-island-touch.sh': 'a device gate: it needs the island up over another app on a real '
                                         'device, so it cannot run in CI and cannot have a case here',
    'tools/smoke/nur-back-row.sh': 'a device gate: it needs an APK installed on a device and taps it, so it '
                                   'cannot run in CI and cannot have a case here',
}

# A case does not have to live in the file it proves. The desktop assembler's fixture is the smoke workflow that
# builds a package from a product name carrying a quote and Arabic, a credit with a backslash and a C:\temp path,
# then reads it back - that workflow is the case, and a measurement that reads only the .mjs reports the case as
# absent. So a workflow that names a gate script and asserts something about the result is one case for that
# script. One workflow is one case however many lines it asserts: the case is the workflow, not its line count,
# which is also what stops a chatty workflow from paying for a file's whole debt.
WORKFLOW_SCRIPT = re.compile(r'(tools/[A-Za-z0-9_./-]+\.(?:sh|py|mjs))')

# A case can cover a rule without the count moving: one assertion may name two refusals, and a lane that
# strengthens an existing case instead of adding a second one keeps the case count flat while the rule count
# rises. On 2026-12-13 that read as "a rule was added without a fixture" for tools/release/tag-exact.sh, whose
# collision case did fail when the refusal was removed - a red on a compliant file.
#
# So the count is no longer the only question. Each refusal in the *body* of a file has a message; the words in
# that message that do not depend on a variable are a fragment, and a case that asserts on the fragment names
# the refusal. A refusal whose message yields no such fragment is unreadable and is reported as unreadable, not
# as covered - a fragment list a person maintains would be the same object as a count a person maintains.
#
# What this guarantees, and what it does not: every refusal added after a file's record carries a fragment has
# a case that names its message. It does NOT prove the case depends on the rule - only removing the rule and
# watching a case go red proves that, which the lane does by hand for each new refusal and which the commit
# message has to say. A lint cannot see dependence; it can see that somebody wrote a case about this sentence.
REGION_START = [re.compile(r'^\s*if\s+.*SELFTEST.*=\s*yes', re.M),
                re.compile(r'^\s*(?:async\s+)?function\s+self_?test', re.M),
                re.compile(r'^\s*def\s+self_?test', re.M),
                re.compile(r'^\s*if\s+.*--self-?test', re.M)]
REFUSAL_SITE = re.compile(r'(?:echo|print|printf|console\.log|console\.error)\b[^\n]*?'
                          r'(?:FAIL|COULD-NOT-RUN|COULD NOT MEASURE|CANNOT MEASURE|COULD NOT LOOK|COULD-NOT-MEASURE)')

# A refusal is not always an echo. deploy-cortex.sh routes every one of its refusals through a one-line helper -
#   fail() { echo "FAIL: $*" ; exit 1; }
#   [ -s "$OUT/wall-blur.png" ] || fail "the tree carries no wall-blur.png, so the wallpaper fix is not in it"
# - and the record read the helper's own `echo "FAIL: $*"` as one refusal whose message no case can name, while
# missing the twelve calls that carry the sentences. Measured 2026-12-14: that file had a case for every refusal
# and this lint still called three of them unreadable, so the debt it reported was its own blindness. The
# mechanism is not a rule; the calls are. And a line that says SELF-TEST FAIL is the harness telling a person
# which case went red - an assertion, not a refusal.
HELPER_DEF = re.compile(r'^[ \t]*([A-Za-z_][\w-]*)[ \t]*\(\)[ \t]*\{[^\n]*'
                        r'(?:FAIL|COULD-NOT-RUN|CANNOT MEASURE)[^\n]*$', re.M)
CASE_DIAG = re.compile(r'(?:SELF-TEST FAIL|SELFTEST FAIL)')


def helper_calls(text):
    """The messages of the calls to the file's own refusal helper, which are the refusals themselves."""
    names = sorted(set(HELPER_DEF.findall(text)))
    if not names:
        return []
    rx = re.compile(r'(?:^|[\s;|&(])(?:' + '|'.join(map(re.escape, names)) + r")[ \t]+([\"'])([^\"']{8,})\1", re.M)
    return [m.group(2) for m in rx.finditer(text)]


def case_region(text):
    """The part of a file that runs its cases, or None. A refusal inside it is case machinery, not a rule."""
    starts = [m.start() for rx in REGION_START for m in [rx.search(text)] if m]
    return text[min(starts):] if starts else None


def fragments_of(line):
    """The words of a refusal's own message that do not depend on a variable: no variables, at least three."""
    q = re.search(r'(["\'`])((?:(?!\1).)*)\1', line)
    msg = q.group(2) if q else line
    msg = re.sub(r'\$\{[^}]*\}|\$[A-Za-z_][A-Za-z0-9_]*|\$\d', '|', msg)
    out = []
    for part in msg.split('|'):
        part = re.sub(r'^[^A-Za-z]+|[^A-Za-z.]+$', '', part).strip()
        if len(part.split()) >= 3:
            out.append(part)
    return out


def count_refusals(text, rel=''):
    """Refusal sites in a file, minus the ones it delegates to another gate. Returns (count, unbacked delegations)."""
    n = len(REFUSAL.findall(text)) + len(VERDICT_LINE.findall(text))
    for line in text.splitlines():
        if HELPER_DEF.match(line):
            n -= len(REFUSAL.findall(line)) + len(VERDICT_LINE.findall(line))
        elif CASE_DIAG.search(line):
            n -= len(REFUSAL.findall(line)) + len(VERDICT_LINE.findall(line))
    n += len(helper_calls(text))
    unbacked = []
    lines = text.splitlines()
    for i, line in enumerate(lines):
        m = DELEGATED.search(line) or (DELEGATED.search(lines[i - 1]) if i else None)
        if not m:
            continue
        here = len(REFUSAL.findall(line)) + len(VERDICT_LINE.findall(line))
        if not here:
            continue
        owner = m.group(1)
        path = os.path.join(ROOT, owner)
        try:
            owner_text = open(path, encoding='utf-8', errors='replace').read()
        except OSError:
            unbacked.append('%s:%d delegates to %s, which does not exist' % (rel, i + 1, owner))
            continue
        if not (SUITE.search(owner_text) and ASSERT.search(owner_text)):
            unbacked.append('%s:%d delegates to %s, which has no cases of its own to prove it' % (rel, i + 1, owner))
            continue
        n -= here
    return n, unbacked


def region_sha(text):
    """A hash of the part of the file that runs its cases, so a strengthened case shows up as a change."""
    region = case_region(text)
    if region is None:
        return None
    body = '\n'.join(l.rstrip() for l in region.splitlines() if l.strip())
    return hashlib.sha256(body.encode('utf-8')).hexdigest()[:16]


def refusal_coverage(text):
    """(fragments the cases name, refusals with no readable fragment) for the refusals in the body."""
    region = case_region(text)
    if region is None:
        return [], []
    assertable = '\n'.join(l for l in region.splitlines() if not l.lstrip().startswith(('#', '//')))
    body = text[:text.index(region)] if region and region in text else text
    covered, unreadable = [], []
    for m in REFUSAL_SITE.finditer(body):
        line = body[m.start():body.find('\n', m.start())]
        # The whole line, from its start: a helper definition is `fail() { echo "FAIL: $*" ; exit 1; }`, and the
        # site this loops over begins at the echo inside it. Tested against the fragment alone, the definition
        # looked like a rule with a message nobody could read.
        whole = body[body.rfind('\n', 0, m.start()) + 1:body.find('\n', m.start())]
        if HELPER_DEF.match(whole) or CASE_DIAG.search(line):
            continue
        frags = fragments_of(line)
        hit = next((f for f in frags if f in assertable), None)
        if hit:
            covered.append(hit)
        elif not frags:
            unreadable.append(line.strip()[:120])
    for msg in helper_calls(body):
        hit = next((f for f in fragments_of('"' + msg + '"') if f in assertable), None)
        if hit:
            covered.append(hit)
        else:
            unreadable.append(msg[:120])
    return covered, unreadable


def workflow_credit(pairs):
    """[(workflow path, its text)] -> {script path: [workflow path, ...]}."""
    out = {}
    for wf, text in pairs:
        # A comment that happens to contain the word "assert" is not a case: line 99 of the desktop assemble smoke
        # workflow says the fixture's own values "would assert against" themselves, and that comment alone was
        # paying for the assembler's whole debt. Only text a shell will execute counts.
        code = '\n'.join(l for l in text.splitlines() if not l.lstrip().startswith('#'))
        if not ASSERT.search(code):
            continue
        for script in sorted(set(WORKFLOW_SCRIPT.findall(text))):
            out.setdefault(script, []).append(wf)
    return out


def workflows_on_disk():
    paths = sorted(glob.glob(os.path.join(ROOT, '.github', 'workflows', '*.yml')))
    return [(os.path.relpath(p, ROOT), open(p, encoding='utf-8', errors='replace').read()) for p in paths]


def gate_files():
    out = []
    for pat in ('tools/**/*.sh', 'tools/**/*.py', 'tools/**/*.mjs', 'gate-common/*'):
        out += glob.glob(os.path.join(ROOT, pat), recursive=True)
    return sorted({p for p in out if os.path.isfile(p) and p.endswith(('.sh', '.py', '.mjs'))})


def reached_through_a_runner(pairs, texts):
    """{file: [runner, ...]} for files a workflow reaches through a script it does name.

    A workflow names a runner; the runner names the gate. The record called those gates "nobody runs it" because
    it looked one hop deep, and on 2026-12-13 that counted ten working device and deploy gates as debt. This is
    the hop, and only one of it: a chain three deep is still a chain nobody can read from the record.
    """
    named = set()
    for _wf, text in pairs:
        named.update(WORKFLOW_SCRIPT.findall(text))
    out = {}
    for runner in sorted(named):
        body = texts.get(runner)
        if not body:
            continue
        for rel in texts:
            if rel == runner:
                continue
            if os.path.basename(rel) in body:
                out.setdefault(rel, []).append(runner)
    return out


def measure(path, credit=None, one_hop=None, contracts=None):
    try:
        text = open(path, encoding='utf-8', errors='replace').read()
    except OSError:
        return None
    rel = os.path.relpath(path, ROOT)
    if rel.startswith('tools/ci/lint-fixture-coverage'):
        return None
    if rel in (contracts or set()):
        # Converted to the declared-refusals contract: the ids are the count, and there is no fallback. A file
        # whose declarations cannot be read is reported by name rather than measured the old way - falling
        # back would be the coverage narrowing this conversion exists to end.
        v = refusal_contract.read(path)
        state = {'ok': 'cases', 'unfired': 'contract-unfired', 'unreadable': 'contract-unreadable'}[v['state']]
        return rel, {'refusals': len(v['declared']), 'cases': len(v['fired']), 'state': state,
                     'kind': 'declared-contract', 'covered': [], 'unreadable': [],
                     'region': region_sha(text), 'declared': None, 'backed': None,
                     'unbacked_delegations': [], 'contract': 'declared',
                     'declared_ids': sorted(v['declared']), 'unfired': v.get('unfired') or [],
                     'contract_why': v.get('why')}
    refusals = count_refusals(text, rel)[0]
    decl = DECLARED.search(text)
    declared = int(decl.group(1)) if decl else None
    if declared is None:
        cases = len(ASSERT.findall(text)) + len((credit or {}).get(rel, []))
        backed = None
    else:
        # The number comes from the file's own declaration, and the run is what checks it. Backed means the file
        # prints CASES RUN and increments a counter where a case runs; a declaration with no print, or a print of
        # a constant, is a claim nobody checks and this lint says so by name.
        cases = declared
        backed = bool(CASES_RUN.search(text)) and bool(COUNTER.search(text))
    covered, unreadable = refusal_coverage(text)
    if refusals < 3:
        return None
    if cases:
        state, kind = 'cases', 'suite'
    elif rel in NON_SUITE:
        state, kind = 'not-a-suite', 'runner'
    elif SUITE.search(text):
        state, kind = 'unreadable', 'suite-no-count'   # it has a self-test and prints nothing to count
    elif any(rel in t or os.path.basename(rel) in t for t in workflow_texts()):
        state, kind = 'none', 'inline-checked'         # a workflow runs it, so its refusals run there
    elif (one_hop or {}).get(rel):
        # A state of its own, not 'none': a refresh records what moved, and it compares state, so a file that
        # stopped being "nobody runs it" has to say so in the field the refresh reads. Otherwise the record keeps
        # the old verdict and the next reader sees debt that is not there.
        state, kind = 'reached', 'reached-through-a-runner'  # a workflow names the runner that names this
    else:
        state, kind = 'none', 'nobody-runs-it'         # nothing runs it: this is the debt that matters
    return rel, {'refusals': refusals, 'cases': cases, 'state': state, 'kind': kind,
                 'covered': sorted(set(covered)), 'unreadable': unreadable, 'region': region_sha(text),
                 'declared': declared, 'backed': backed,
                 'unbacked_delegations': count_refusals(text, rel)[1]}


def workflow_texts():
    import glob as _glob
    out = []
    for f in _glob.glob(os.path.join(ROOT, '.github', 'workflows', '*.yml')):
        try:
            out.append(open(f, encoding='utf8', errors='replace').read())
        except OSError:
            pass
    return out


def head_commit():
    """The commit the record was first written at, so its date is a fact and not a guess."""
    try:
        return subprocess.run(['git', 'rev-parse', '--short', 'HEAD'], cwd=ROOT, capture_output=True,
                              text=True).stdout.strip() or 'unknown'
    except OSError:
        return 'unknown'


def snapshot():
    pairs = workflows_on_disk()
    credit = workflow_credit(pairs)
    texts = {}
    for p in gate_files():
        try:
            texts[os.path.relpath(p, ROOT)] = open(p, encoding='utf-8', errors='replace').read()
        except OSError:
            pass
    one_hop = reached_through_a_runner(pairs, texts)
    contracts = declared_contract_files()
    out = {}
    for p in gate_files():
        m = measure(p, credit, one_hop, contracts)
        if m:
            out[m[0]] = m[1]
    return out


def contract_findings(rel, cur):
    """The reds a converted file's own declaration carries, before any count is believed.

    Kept as a function so the self-test can plant each state: a lint whose new branch is only ever seen on a
    file that happens to be converted is a branch nobody has watched refuse.
    """
    if cur.get('contract') != 'declared':
        return []
    if cur.get('state') == 'contract-unreadable':
        return ['%s declares its refusals by id and the gate could not read them: %s. A converted file is never '
                'measured by counting spellings again, so this is a red until the flag answers'
                % (rel, cur.get('contract_why') or 'no reason given')]
    if cur.get('unfired'):
        return ['%s declares %d refusal id(s) that no case fires: %s - a rule nothing has watched refuse is the '
                'rule the coverage gate exists to find' % (rel, len(cur['unfired']), ', '.join(cur['unfired']))]
    return []


def declared_contract_files(path=None):
    """The files recorded as converted to the declared-refusals contract.

    Read from the record and nowhere else: a file that imports the module but is not recorded is not
    measured by ids, and a recorded file whose declarations cannot be read fails rather than falling back.
    """
    try:
        with open(path or RECORD, encoding='utf-8') as fh:
            files = json.load(fh).get('files') or {}
    except (OSError, ValueError):
        return set()
    return {rel for rel, e in files.items() if isinstance(e, dict) and e.get('contract') == 'declared'}


def credit_note(rel, credit):
    """Name the workflows that paid for a case, so the credit is never silent."""
    wfs = credit.get(rel) or []
    if not wfs:
        return ''
    return ' (%d case(s) from %s)' % (len(wfs), ', '.join(os.path.basename(w) for w in wfs))


def plan_changes(now, was):
    """What a record refresh would change, entry by entry, and why.

    --write rewrites all 270 entries, which is a bulk rewrite: every lane's improvement lands in one
    commit that nobody can review, and the history cannot say which change caused which number. This
    is the same operation restricted to the entries that actually moved, so a refresh is a diff
    somebody can read. Each entry carries its own reason, because "refusals 11 -> 13" does not say
    whether a rule was added, a case was added, or the file arrived.
    """
    out = []
    for rel in sorted(now):
        cur, old = now[rel], was.get(rel)
        if old is None:
            out.append((rel, None, cur, 'new to the record'))
            continue
        if cur.get('refusals') == old.get('refusals') and cur.get('cases') == old.get('cases') \
           and cur.get('state') == old.get('state'):
            continue
        bits = []
        if cur.get('refusals') != old.get('refusals'):
            bits.append('refusals %s -> %s' % (old.get('refusals'), cur.get('refusals')))
        if cur.get('cases') != old.get('cases'):
            bits.append('cases %s -> %s' % (old.get('cases'), cur.get('cases')))
        if cur.get('state') != old.get('state'):
            bits.append('state %s -> %s' % (old.get('state'), cur.get('state')))
        if cur.get('refusals', 0) > old.get('refusals', 0):
            why = 'a rule was added'
        elif cur.get('cases', 0) > old.get('cases', 0):
            why = 'a case was added'
        elif cur.get('refusals', 0) < old.get('refusals', 0):
            why = 'a refusal was removed'
        else:
            why = 'the measurement changed shape'
        out.append((rel, old, cur, why + ' (' + ', '.join(bits) + ')'))
    for rel in sorted(set(was) - set(now)):
        out.append((rel, was[rel], None, 'gone from the tree'))
    return out


def changed_paths(argv=None):
    """The paths this push changed, or None when this run has no scope to judge by.

    The rule this file enforces - a gate that gains a refusal gains a case for it in the same change - can
    only be obeyed one lane at a time, so it has to be judged on the change and not on the tree. Before
    this, every file in the record whose entry had gone stale failed every push: on 2026-12-15 sixteen
    files from four lanes were red on every run, so the rule that exists to make refusals proved was
    blocking the whole fleet's hygiene job and could only be satisfied by everybody at once.
    """
    argv = list(sys.argv if argv is None else argv)
    named = set()
    for i, a in enumerate(argv):
        if a == '--changed' and i + 1 < len(argv):
            named.add(argv[i + 1].replace('\\', '/'))
        elif a.startswith('--changed='):
            named.add(a.split('=', 1)[1].replace('\\', '/'))
    if named:
        return named
    # The push's own range, from the payload GitHub gives every run.
    ev = os.environ.get('GITHUB_EVENT_PATH')
    if ev and os.path.exists(ev):
        try:
            doc = json.load(open(ev))
        except (OSError, ValueError):
            doc = {}
        base = str(doc.get('before') or '').strip()
        if base and set(base) != {'0'}:
            try:
                out = subprocess.run(['git', '-C', ROOT, 'diff', '--name-only', base, 'HEAD'],
                                     capture_output=True, text=True, check=True).stdout
                return {l.strip().replace('\\', '/') for l in out.splitlines() if l.strip()}
            except Exception:
                pass
        paths = set()
        for c in (doc.get('commits') or []):
            for k in ('added', 'modified', 'removed'):
                paths.update(x.replace('\\', '/') for x in (c.get(k) or []))
        if paths:
            return paths
    # A single commit, when this is a local run inside a git tree.
    try:
        out = subprocess.run(['git', '-C', ROOT, 'diff', '--name-only', 'HEAD^', 'HEAD'],
                             capture_output=True, text=True, check=True).stdout
        return {l.strip().replace('\\', '/') for l in out.splitlines() if l.strip()}
    except Exception:
        return None


def main(argv):
    if '--self-test' in argv:
        return self_test()
    now = snapshot()
    credit = workflow_credit(workflows_on_disk())
    # One place decides whether anything is written. --dry-run used to be checked inside the refresh path only,
    # so `--write --dry-run` printed "dry run: nothing was written" and then rewrote all 270 entries: a flag
    # whose whole purpose is to prevent a write performed one, inside the lint that exists to catch exactly that
    # kind of claim. It is handled here now, before either write path is reachable, and the case in self_test
    # asserts the record's bytes did not change rather than that the output said so.
    if '--dry-run' in argv and ('--write' in argv or '--write-changed' in argv):
        try:
            was = json.load(open(RECORD)).get('files', {})
        except (OSError, ValueError):
            print('COULD-NOT-RUN: there is no readable record at %s, so there is nothing to plan'
                  % os.path.relpath(RECORD, ROOT))
            return 3
        changes = plan_changes(now, was)
        print('dry run: %d of %d recorded entr%s would change, and nothing is written'
              % (len(changes), len(was), 'y' if len(changes) == 1 else 'ies'))
        for rel, old, cur, why in changes:
            print('  %s %s - %s' % ('remove' if cur is None else ('add' if old is None else 'update'), rel, why))
        return 0
    if '--write-changed' in argv:
        # The scope is an argument, not a default. Without one this refreshed every entry whose measurement
        # had moved - 67 of 292 on 14 December - which turns a targeted refresh into a sweep and is how a
        # reviewer stops reading the diff. A refresh names the entries it is for, or says --all out loud.
        only = []
        for i, a in enumerate(argv):
            if a == '--only' and i + 1 < len(argv):
                only.append(argv[i + 1].replace('\\', '/'))
            elif a.startswith('--only='):
                only.append(a.split('=', 1)[1].replace('\\', '/'))
        if not only and '--all' not in argv:
            print('COULD-NOT-RUN: --write-changed needs a scope. Name the entries it is for with '
                  '--only <path> (repeatable), or pass --all to refresh every entry that moved.')
            return 3
        try:
            prior = json.load(open(RECORD))
        except (OSError, ValueError):
            print('COULD-NOT-RUN: there is no readable record at %s, so there is nothing to refresh. Use --write '
                  'once to create it.' % os.path.relpath(RECORD, ROOT))
            return 3
        was = prior.get('files', {})
        changes = plan_changes(now, was)
        if only:
            named = set(only)
            changes = [c for c in changes if c[0] in named]
            missing = named - {c[0] for c in changes}
            if missing:
                print('nothing to refresh for %s: %s does not move' % (', '.join(sorted(missing)), 'it' if len(missing) == 1 else 'they'))
        if not changes:
            print('nothing to refresh: every recorded entry already matches the tree')
            return 0
        # Say what it is about to do, entry by entry, before it does it. A refresh whose plan cannot be
        # read is the bulk rewrite with extra steps.
        print('this refresh would change %d of %d recorded entr%s:' %
              (len(changes), len(was), 'y' if len(changes) == 1 else 'ies'))
        for rel, old, cur, why in changes:
            if cur is None:
                print('  remove  %s - %s' % (rel, why))
            elif old is None:
                print('  add     %s - refusals %d, cases %d (%s)'
                      % (rel, cur.get('refusals', 0), cur.get('cases', 0), why))
            else:
                print('  update  %s - %s' % (rel, why))
        # The same rule the bulk write enforces, applied to the entries this refresh would add.
        added_without_case = [rel for rel, old, cur, _ in changes
                              if old is None and cur and cur.get('cases', 0) == 0]
        if added_without_case:
            for rel in added_without_case:
                print('FAIL: %s is new, has refusals and no self-test case, so this refresh will not record it. '
                      'A refusal nobody has seen fire is a refusal that may not work.' % rel)
            print('FAIL: %d new file(s) would enter the record without a case; nothing was written'
                  % len(added_without_case))
            return 1
        fresh = dict(was)
        for rel, old, cur, _ in changes:
            if cur is None:
                fresh.pop(rel, None)
            else:
                fresh[rel] = cur
        # EVERY KEY THE RECORD ALREADY CARRIES SURVIVES THE WRITE. This line used to rebuild the document from
        # four fixed keys, so a refresh deleted contract_plan, partial, proved_red and proved_red_definition -
        # measured 2026-12-29, when a one-entry refresh of tree-carries-its-id took 325 lines out of the record
        # and the tool's own doc claimed both writers kept every key. A writer that damages the record it is
        # refreshing is worse than no refresh: the loss is silent, and the next lane inherits it.
        doc = dict(prior)
        doc['note'] = prior.get('note', '')
        doc['recorded_at'] = prior.get('recorded_at') or datetime.date.today().isoformat()
        doc['recorded_commit'] = prior.get('recorded_commit') or head_commit()
        doc['files'] = fresh
        json.dump(doc, open(RECORD, 'w'), indent=1, sort_keys=True)
        open(RECORD, 'a').write('\n')
        # Read it back. The file is the only proof the write happened: on 14 December this path printed
        # "update tools/release/build-lucid-desktop-linux.sh - cases 4 -> 3" and left the file byte-for-byte
        # unchanged, which is a receipt for work nobody did. Every entry the plan named must now read as
        # the plan said it would, or this fails loudly instead of reporting a change it did not apply.
        try:
            after = json.load(open(RECORD)).get('files', {})
        except (OSError, ValueError) as e:
            print('FAIL: the record could not be read back after the write (%s), so whether this refresh '
                  'landed is unknown' % e)
            return 1
        unapplied = []
        for rel, old, cur, _ in changes:
            if cur is None:
                if rel in after: unapplied.append(rel)
            elif after.get(rel) != cur:
                unapplied.append(rel)
        if unapplied:
            for rel in unapplied:
                print('FAIL: the plan said %s would change and the record does not carry the change' % rel)
            print('FAIL: %d entr%s reported as refreshed and not written - nothing here is a receipt for a '
                  'write that happened' % (len(unapplied), 'y was' if len(unapplied) == 1 else 'ies were'))
            return 1
        print('refreshed %d entr%s in %s; %d left alone because they did not move'
              % (len(changes), 'y' if len(changes) == 1 else 'ies',
                 os.path.relpath(RECORD, ROOT), len(was) - len([c for c in changes if c[1] is not None])))
        return 0
    if '--partial-write' in argv:
        # A PARTIAL REFRESH, and it says which entries it did not re-read.
        #
        # --write refuses while any new file in the tree owes a case, which is the right rule for a file and the
        # wrong one for a fleet: on 2026-12-21 forty-nine files from other lanes were waiting on cases, so the
        # record could not be refreshed at all and every number read from it was stale - including the ones
        # ordering work. A record that re-reads what it can and states plainly what it did not is honest and
        # stays current; a record frozen until every lane agrees is neither.
        #
        # What it will not do is record a new file that owes a case. Those are named, counted and left out, and
        # the record says the number it covers rather than implying it covers everything.
        try:
            prior_doc = json.load(open(RECORD))
        except (OSError, ValueError):
            prior_doc = {'files': {}}
        prior = prior_doc.get('files', {})
        reread, added, skipped = 0, [], []
        for rel, cur in now.items():
            cur.pop('unreadable', None)
            cur['covered'] = cur.get('covered') or []
            if rel in prior:
                prior[rel] = cur; reread += 1
            elif cur['cases'] > 0:
                prior[rel] = cur; added.append(rel)
            else:
                skipped.append(rel)
        prior_doc['files'] = prior
        prior_doc['note'] = ('refusals and self-test assertions per gate file, from tools/ci/lint-fixture-coverage.py. '
                             'Both numbers are counts of text, not proof of coverage: a refusal in a shared helper is '
                             'counted at the helper, and one assertion can exercise several rules. The first column '
                             'says how much is claimed; proved_red says how much is known - a rule whose removal was '
                             'watched to turn its case red. That column is empty until somebody does the mutation, and '
                             'an empty entry means exactly that, not "not done yet".')
        prior_doc.setdefault('recorded_at', datetime.date.today().isoformat())
        prior_doc.setdefault('recorded_commit', head_commit())
        prior_doc['proved_red'] = prior_doc.get('proved_red') or {}
        prior_doc['proved_red_definition'] = ('a rule is proved red when removing it from the gate made a named case '
                                              'fail, and restoring it made the case pass. Per rule, not per file: a '
                                              'file with twelve cases can have one proved rule and eleven unproved ones.')
        prior_doc['partial'] = {
            'at': datetime.date.today().isoformat(),
            'reread': reread,
            'added_with_a_case': sorted(added),
            'not_recorded_because_no_case': sorted(skipped),
            'as_of': prior_doc['recorded_at'],
        }
        json.dump(prior_doc, open(RECORD, 'w'), indent=1, sort_keys=True)
        open(RECORD, 'a').write('\n')
        print('partial refresh: re-read %d entr%s, added %d with a case, left %d new file(s) out because they owe one'
              % (reread, 'y' if reread == 1 else 'ies', len(added), len(skipped)))
        print('  the record is current for those %d and as of %s for the rest; it says so in its "partial" block'
              % (reread + len(added), prior_doc['partial']['as_of']))
        if skipped:
            print('  not recorded (new, no case): %s' % ', '.join(sorted(skipped)[:12]) + (' ...' if len(skipped) > 12 else ''))
        return 0
    if '--write' in argv:
        try:
            prior = json.load(open(RECORD))
        except (OSError, ValueError):
            prior = {'files': {}}
        # The record keeps its date and its commit, and its only movement is downward. A file that was not in it
        # may join only if it brings a case: otherwise --write is a slot to buy and a new gate arrives recorded
        # rather than proved. A file with no refusals is not measured here at all, so it lands freely.
        added_without_case = sorted(rel for rel, cur in now.items()
                                    if rel not in prior.get('files', {}) and cur['cases'] == 0)
        if added_without_case:
            for rel in added_without_case:
                print('FAIL: %s is new, has %d refusal(s) and no self-test case, so --write will not record it. '
                      'A refusal nobody has seen fire is a refusal that may not work. Land the case with the rule, '
                      'or land the file without the refusals and add both together later - a file with no refusals '
                      'has nothing to prove and lands freely.' % (rel, now[rel]['refusals']))
            print('FAIL: %d new file(s) would enter the record without a case; nothing was written'
                  % len(added_without_case))
            return 1
        for rel, cur in now.items():
            cur.pop('unreadable', None)
            cur['covered'] = cur.get('covered') or []
        json.dump({'note': 'refusals and self-test assertions per gate file, from tools/ci/lint-fixture-coverage.py; '
                           'a ratio that may only improve. Both numbers are counts of text, not proof of coverage: '
                           'a refusal in a shared helper is counted at the helper, and one assertion can exercise '
                           'several rules. What this record catches is a change that adds a refusal without adding '
                           'a case.',
                   'recorded_at': prior.get('recorded_at') or datetime.date.today().isoformat(),
                   'recorded_commit': prior.get('recorded_commit') or head_commit(),
                   'files': now}, open(RECORD, 'w'), indent=1, sort_keys=True)
        open(RECORD, 'a').write('\n')
        print('WARNING: --write rewrote every entry, not only the ones that moved. Use --write-changed for '
              'a refresh somebody can review.')
        print('recorded %d file(s) to %s (recorded_at %s, from %s)'
              % (len(now), os.path.relpath(RECORD, ROOT),
                 prior.get('recorded_at') or 'today', prior.get('recorded_commit') or head_commit()))
        return 0
    try:
        was = json.load(open(RECORD))['files']
    except (OSError, ValueError):
        print('COULD-NOT-RUN: there is no readable record at %s, so there is nothing to compare against - run '
              '--write once to record the debt, and never again to make a failure go away'
              % os.path.relpath(RECORD, ROOT))
        return 3
    bad, improved, excused, preexisting = [], [], [], []
    changed = changed_paths()
    if changed is None:
        print('COULD-NOT-RUN: this run has no scope to judge coverage by - no --changed <path>, no push payload '
              'and no parent commit - so which refusals this change added was not measured. Name the paths with '
              '--changed (repeatable), or run it where the push payload is available.')
        return 3

    def finding(rel, msg):
        # A finding belongs to the change that made it. A refusal already in the tree from an earlier commit
        # is named and counted below, and does not fail this run: a rule that judges the whole tree can only
        # be satisfied by every lane at once, and until then it blocks all of them.
        if rel in changed:
            bad.append(msg)
        else:
            preexisting.append(msg)

    for rel, cur in sorted(now.items()):
        old = was.get(rel)
        if old is None:
            if cur['refusals'] > 0 and cur['cases'] == 0:
                finding(rel, '%s: %d refusal(s) and no self-test at all, and this file is not in the record. '
                           'A new file must bring a case for its refusals; a file with no refusals has nothing '
                           'to prove and lands freely, so a lane that cannot write the case yet lands the file '
                           'without the refusals and adds both together later' % (rel, cur['refusals']))
            continue
        # A delegation to a file that does not exist, or that proves nothing, is an excuse, not a delegation.
        for why in (cur.get('unbacked_delegations') or []):
            finding(rel, why)
            continue
        # A converted file is judged by ids, and two states are red whatever the counts say.
        reds = contract_findings(rel, cur)
        if reds:
            for r in reds:
                finding(rel, r)
            continue
        # A declaration that nothing backs is not a measurement, so it fails before any count is believed.
        if cur.get('declared') is not None and not cur.get('backed'):
            finding(rel, '%s declares %d case(s) but does not print CASES RUN from a counter that increments where a '
                       'case runs, so its number is a claim nothing checks' % (rel, cur['declared']))
            continue
        # The rule: a new refusal needs a new case. One new case may cover one new rule, so the comparison is
        # against the growth, not against parity.
        if cur['refusals'] > old['refusals'] and cur['cases'] <= old['cases']:
            # One assertion can name two refusals, so a lane can answer a new rule by strengthening an existing
            # case: the rule count rises and the case count does not. The record carries a hash of the part of the
            # file that runs its cases, so a case that changed is visible as a change. That is what this credits -
            # the cases moved - and it is all a lint can see: whether they depend on the new rule is proved by
            # removing the rule and watching a case go red, which the lane does by hand and says in its commit.
            # Exactly one refusal more, and the cases changed: one new rule answered by a case that moved. The
            # one-refusal bound is what stops the credit being reused - a record whose cases are stale would
            # otherwise credit every later refusal that touches nothing.
            moved = (old.get('region') and cur.get('region') and cur['region'] != old['region']
                     and cur['refusals'] - old['refusals'] == 1)
            if moved and not cur.get('unreadable'):
                excused.append('%s: %d refusal(s), was %d, and %d case(s), was %d - the cases changed, and they '
                               'name: %s%s'
                               % (rel, cur['refusals'], old['refusals'], cur['cases'], old['cases'],
                                  ', '.join(cur.get('covered') or []) or 'nothing this lint can read',
                                  credit_note(rel, credit)))
            elif moved:
                finding(rel, '%s: %d refusal(s), was %d, and the cases changed, but %d refusal(s) in the body carry a '
                           'message this lint cannot read mechanically, so no case can be credited for them: %s'
                           % (rel, cur['refusals'], old['refusals'], len(cur.get('unreadable') or []),
                              '; '.join(cur.get('unreadable') or [])))
            else:
                finding(rel, '%s: %d refusal(s), was %d, and %d self-test case(s), was %d - a rule was added without a '
                           'fixture that must fail it%s'
                           % (rel, cur['refusals'], old['refusals'], cur['cases'], old['cases'],
                              credit_note(rel, credit)))
        elif cur['refusals'] < old['refusals'] or cur['cases'] > old['cases']:
            improved.append('%s: refusals %d -> %d, cases %d -> %d%s'
                            % (rel, old['refusals'], cur['refusals'], old['cases'], cur['cases'],
                               credit_note(rel, credit)))
    for rel in sorted(set(was) - set(now)):
        print('note: %s is gone from the tree; delete its record entry' % rel)
    if preexisting:
        print('not this push (%d), named and counted, and not failing this run - the refusals are already in the '
              'tree and belong to the commit that added them:' % len(preexisting))
        for e in preexisting:
            print('   ' + e)
    for i in improved:
        print('improved: ' + i)
    for e in excused:
        print('credited: ' + e)
    for e in excused:
        print('note: %s was credited against the cases this record described. Re-record it once the case is proved '
              'to depend on the rule - remove the rule, watch the case go red, put it back - so the credit cannot '
              'be used twice.' % e.split(':')[0])
    # The debt file: a finding for a listed file, at or below the count it is excused at, is named and
    # does not fail the run; anything else fails it by name; an entry whose finding is gone is an error so
    # the list can only shrink. Same rule as tools/ci/gates-without-adapter.txt.
    debt_path = os.path.join(ROOT, 'tools', 'ci', 'fixture-coverage-debt.txt')
    # The debt excuses findings in the repository's own record. A run against any other record - the
    # self-test's temporary one - is judging a tree this file knows nothing about, so it gets no debt:
    # the entries would all read as stale and the self-test would be failing on its own scaffolding.
    if os.path.abspath(RECORD) != os.path.abspath(REAL_RECORD):
        debt_path = ''
    debt = None
    try:
        if not debt_path:
            raise FileNotFoundError('not the repository record')
        with open(debt_path) as fh:
            debt = {}
            for line in fh:
                line = line.strip()
                if not line or line.startswith('#'):
                    continue
                parts = line.split()
                if len(parts) != 2 or not parts[1].isdigit():
                    print('FAIL: %s: %r is not "<file> <refusal count>", so which finding it excuses is unknown'
                          % (debt_path, line))
                    return 1
                debt[parts[0]] = int(parts[1])
    except OSError:
        # No debt file is an empty debt, not a failure: a tree that has paid its debt has nothing to
        # excuse, and the self-test's temporary trees have no file at all. A file that is there but says
        # something this cannot read is a failure above, because that is a list nobody is maintaining.
        debt = {}
    carried, fresh, stale = [], [], []
    for b in bad:
        rel = b.split(':', 1)[0]
        cur = now.get(rel, {}).get('refusals', 0)
        if rel in debt and cur <= debt[rel]:
            carried.append('%s: %d refusal(s), excused at %d' % (rel, cur, debt[rel]))
        else:
            fresh.append(b)
    # A debt entry is owed while the finding is still in the tree, whether this push made it or an earlier
    # one did: scoping the failure to the change must not make a standing debt entry read as stale.
    bad_rels = {b.split(':', 1)[0] for b in bad} | {p.split(':', 1)[0] for p in preexisting}
    for rel in sorted(debt):
        if rel not in bad_rels:
            stale.append(rel)
    if carried:
        print('known debt (%d), named and not failing this run - tools/ci/fixture-coverage-debt.txt:'
              % len(carried))
        for c in carried:
            print('   ' + c)
    if stale:
        print('FAIL: %d debt entr%s name%s a file that no longer fails this check, so the list would stop '
              'shrinking. Take %s out in the commit that fixed %s:'
              % (len(stale), 'y' if len(stale) == 1 else 'ies', 's' if len(stale) == 1 else '',
                 'it' if len(stale) == 1 else 'them', 'it' if len(stale) == 1 else 'them'))
        for s in stale:
            print('   ' + s)
    for b in fresh:
        print('FAIL: ' + b)
    if fresh or stale:
        print('FAIL: %d file(s) gained a rule without a fixture. Add the case that fails on the new refusal - a '
              'refusal nobody has seen fire is a refusal that may not work.' % len(fresh))
        print('  what this measured: the refusal count and the case count, and whether the part of the file that '
              'runs its cases changed since the record. A file that adds a refusal and strengthens an existing '
              'case is compliant and is credited above, as "credited:" - the case count does not move and the '
              'cases do. A file that adds a refusal and touches nothing is not compliant, however many cases it '
              'already had.')
        print('  what this cannot see: whether the case depends on the rule. Removing the rule and watching a case '
              'go red is the proof, and it is the lane\'s to run and to say in its commit.')
        return 1
    no_fixture = sum(1 for c in now.values() if c['cases'] == 0 and c.get('state', 'none') == 'none')
    unreadable = sorted(rel for rel, c in now.items() if c['cases'] == 0 and c.get('state') == 'unreadable')
    credited = sorted(rel for rel in now if credit.get(rel))
    kinds = {}
    for c in now.values():
        kinds[c.get('kind', 'suite' if c['cases'] else 'unmeasured')] = \
            kinds.get(c.get('kind', 'suite' if c['cases'] else 'unmeasured'), 0) + 1
    print('fixture-coverage: %d file(s) measured, 0 new refusal without a case this push added; %d file(s) carry '
          'a case in a workflow that exercises them; %d file(s) carry a refusal without a case from an earlier '
          'commit, named above and counted here so the number stays in front of someone'
          % (len(now), len(credited), len(preexisting)))
    print('  what each file is: %d suite(s) with cases, %d inline-checked (a workflow runs it, so its refusals '
          'run there), %d reached through a runner a workflow names, %d nobody runs at all, %d suite(s) that '
          'print no count, %d recorded as not a suite'
          % (kinds.get('suite', 0), kinds.get('inline-checked', 0), kinds.get('reached-through-a-runner', 0),
             kinds.get('nobody-runs-it', 0), len(unreadable), kinds.get('runner', 0)))
    print('  every recorded file is measured by the no-refusal-without-a-case rule, build scripts included. A build '
          'that runs and never takes the refusal path has not exercised the refusal, so "the build runs it" is not '
          'a fixture and a refusal added to a build script still owes a case. What is not measured is a file '
          'recorded as not a suite above, which has no refusals of its own. A decorative self-test is still a '
          'count filled with theatre; a table-driven one that walks the guard with named rows is a fixture')
    for rel, why in sorted(NON_SUITE.items()):
        print('  recorded as not a suite: %s - %s' % (rel, why))
    if unreadable:
        print('  a suite that prints nothing this record can count is not a suite with no cases - its lane has '
              'to run it and print the count it actually has, in the shape the record reads:')
        for rel in unreadable:
            print('    could-not-read  %s' % rel)
    return 0


def self_test():
    """The comparison itself, on a made-up record: growth without a case fails, growth with one passes."""
    global snapshot
    real = snapshot
    problems = []
    # The measurement itself, before the comparison: a file that records its cases with failures.push is
    # asserting, and the pattern missed it once - derive-downloads.mjs gained a refusal and a case in the
    # same commit and this gate counted the case as absent.
    if not ASSERT.search('failures.push("a rule with no fixture");'):
        problems.append('the assertion pattern does not count a failures.push case')
    # And the two words the deploy scripts use for the same thing. Both directions: a case recorded by calling
    # st_case counts, and a line that mentions neither does not.
    for spelling in ('st_case "a wrangler that exits non-zero refuses"', 'st_bad "no address wanted exit 1"',
                     'ap_case "an API that cannot be reached"', 'st_ok "a case that passed"',
                     'expectPass("a good tree assembles", r)'):
        if not ASSERT.search(spelling):
            problems.append('the assertion pattern does not count a case recorded with %r' % spelling.split()[0])
    if ASSERT.search('echo "this line records no case at all"'):
        problems.append('the assertion pattern counts a line that records no case')
    # The removed spelling stays removed, and this is the direction that keeps it removed: a line whose only case
    # marker is expectFail must NOT count. Without this case the deletion is unproven in the direction that
    # matters - the next file written with it would be counted as covered by a gate that no longer reads it,
    # which is exactly how four spellings were discovered in one evening.
    if ASSERT.search('expectFail("a refusal is refused", r, "FAIL")'):
        problems.append('the assertion pattern still counts a case recorded with expectFail, a spelling no file in the tree uses any more')
    # A delegation subtracts only when the file it names exists and has cases. Both directions, on real files.
    del_dir = tempfile.mkdtemp()
    try:
        owner = os.path.join(ROOT, 'tools', 'release', 'deb-sandbox-gate.sh')
        backed = os.path.join(del_dir, 'backed.sh')
        # Four refusal sites, one of them delegated, so the probe clears the three-refusal floor that decides
        # whether a file is measured at all - a probe under it measures nothing and would pass this case by
        # never running it.
        open(backed, 'w').write('#!/usr/bin/env bash\n# delegated: tools/release/deb-sandbox-gate.sh\n'
                                'bash x || { echo "FAIL: it did not take"; exit 1; }\n'
                                'echo "FAIL: a plain one"\necho "FAIL: another"\necho "FAIL: a third"\n')
        got = measure(backed)
        if got is None:
            problems.append('a file with four refusal sites, one delegated, was not measured at all')
        elif got[1]['refusals'] != 3:
            problems.append('a delegation to a gate with its own cases was counted as this file\'s refusal '
                            '(counted %d, wanted 2)' % got[1]['refusals'])
        missing = os.path.join(del_dir, 'missing.sh')
        open(missing, 'w').write('#!/usr/bin/env bash\n# delegated: tools/release/no-such-gate.sh\n'
                                 'bash x || { echo "FAIL: it did not take"; exit 1; }\n'
                                 'echo "FAIL: a plain one"\necho "FAIL: another"\necho "FAIL: a third"\n')
        got = measure(missing)
        if got is None:
            problems.append('a file whose delegation names a missing gate was not measured at all')
        elif got[1]['refusals'] != 4 or not got[1]['unbacked_delegations']:
            problems.append('a delegation to a file that does not exist was accepted instead of named')
    finally:
        shutil.rmtree(del_dir, ignore_errors=True)
    # The declaration, measured on real files rather than described: a counter that increments where a case runs
    # is backed, and a constant printed beside the declaration is not. Without this second half, a suite could
    # declare any number and print it, which is a reliable falsehood rather than an unreliable inference.
    decl_dir = tempfile.mkdtemp()
    try:
        def _probe(body):
            path = os.path.join(decl_dir, 'probe.sh')
            open(path, 'w').write('#!/usr/bin/env bash\nCASES_DECLARED=2\n'
                                  'echo "FAIL: one"\necho "FAIL: two"\necho "COULD-NOT-RUN: three"\n' + body)
            m = measure(path)
            return m[1].get('declared'), m[1].get('backed')
        if _probe('cases=0\ncases=$((cases + 1))\necho "CASES RUN: $cases"\n') != (2, True):
            problems.append('a declaration backed by a counter that increments is not read as backed')
        if _probe('echo "CASES RUN: 2"\n') != (2, False):
            problems.append('a declaration printed as a constant is read as backed')
        if _probe('cases=0\necho "CASES RUN: $cases"\n') != (2, False):
            problems.append('a declaration with no counter is read as backed')
    finally:
        shutil.rmtree(decl_dir, ignore_errors=True)
    # The attribution, both directions: a workflow that names the script and asserts something is a case for it,
    # and the same workflow with its assertion removed is not. The second half is the one that matters - a
    # measurement that only ever credits is a measurement that cannot be watched failing.
    script = 'tools/example/gate.mjs'
    with_case = workflow_credit([('.github/workflows/example.yml',
                                 'run: node %s\n        assert the package reads back\n' % script)])
    without = workflow_credit([('.github/workflows/example.yml', 'run: node %s\n' % script)])
    if with_case.get(script) != ['.github/workflows/example.yml']:
        problems.append('a workflow that exercises a script and asserts something is not counted as its case')
    if without:
        problems.append('a workflow that only names a script, asserting nothing, is counted as a case')
    try:
        cases = [
            ('a new refusal with no new case fails', {'a.sh': {'refusals': 5, 'cases': 2}},
             {'a.sh': {'refusals': 4, 'cases': 2}}, 1),
            ('a new refusal with a new case passes', {'a.sh': {'refusals': 5, 'cases': 3}},
             {'a.sh': {'refusals': 4, 'cases': 2}}, 0),
            ('a case added without a refusal passes', {'a.sh': {'refusals': 4, 'cases': 3}},
             {'a.sh': {'refusals': 4, 'cases': 2}}, 0),
            # A file that was not in the record may not buy a slot in it: the comparison above is about growth in
            # a file already recorded, this one about a file arriving with refusals and no case.
            ('a new file with refusals and no case fails', {'b.sh': {'refusals': 3, 'cases': 0}},
             {'a.sh': {'refusals': 4, 'cases': 2}}, 1),
            ('a new file that brings a case passes', {'b.sh': {'refusals': 3, 'cases': 2}},
             {'a.sh': {'refusals': 4, 'cases': 2}}, 0),
            # A refusal answered by strengthening an existing case: the counts move apart, the cases moved, and
            # one refusal is credited. Two at once is not credited - the credit is one refusal deep - and a
            # refusal whose body message cannot be read is never credited, because no case can name it.
            ('a new refusal with a changed case region is credited',
             {'a.sh': {'refusals': 5, 'cases': 2, 'region': 'r2', 'covered': ['x']}},
             {'a.sh': {'refusals': 4, 'cases': 2, 'region': 'r1'}}, 0),
            ('two new refusals with one changed case region still fail',
             {'a.sh': {'refusals': 6, 'cases': 2, 'region': 'r2', 'covered': ['x']}},
             {'a.sh': {'refusals': 4, 'cases': 2, 'region': 'r1'}}, 1),
            ('a new refusal with an unchanged case region fails',
             {'a.sh': {'refusals': 5, 'cases': 2, 'region': 'r1', 'covered': ['x']}},
             {'a.sh': {'refusals': 4, 'cases': 2, 'region': 'r1'}}, 1),
            # A declaration is the file's own claim, and it is only worth reading when the run backs it. Both
            # directions: a declared count that grew with the refusal passes, and a declared count whose print is
            # a constant fails by name before any count is believed.
            ('a declared count that grew with the refusal passes',
             {'a.sh': {'refusals': 5, 'cases': 7, 'declared': 7, 'backed': True}},
             {'a.sh': {'refusals': 4, 'cases': 4}}, 0),
            ('a declaration nothing backs fails by name',
             {'a.sh': {'refusals': 5, 'cases': 7, 'declared': 7, 'backed': False}},
             {'a.sh': {'refusals': 4, 'cases': 4}}, 1),
            ('an unreadable refusal is not credited even when the cases moved',
             {'a.sh': {'refusals': 5, 'cases': 2, 'region': 'r2', 'unreadable': ['echo nope']}},
             {'a.sh': {'refusals': 4, 'cases': 2, 'region': 'r1'}}, 1),
        ]
        # --dry-run must not write, and the assertion is the record's own bytes. The snapshot below would
        # change the record if a write path were reached, so this case fails the day the guard stops guarding.
        import contextlib as _ctx
        import io as _io
        dry_tmp = RECORD + '.selftest-dry'
        json.dump({'files': {'a.sh': {'refusals': 4, 'cases': 2}}}, open(dry_tmp, 'w'))
        dry_before = hashlib.sha256(open(dry_tmp, 'rb').read()).hexdigest()
        saved_dry = globals()['RECORD']
        globals()['RECORD'] = dry_tmp
        snapshot = lambda: {'a.sh': {'refusals': 9, 'cases': 9}}
        dry_buf = _io.StringIO()
        with _ctx.redirect_stdout(dry_buf):
            dry_rc = main(['--write', '--dry-run'])
        dry_after = hashlib.sha256(open(dry_tmp, 'rb').read()).hexdigest()
        globals()['RECORD'] = saved_dry
        os.unlink(dry_tmp)
        if dry_rc != 0 or dry_before != dry_after:
            problems.append('--dry-run wrote the record: exit %d, record %s'
                            % (dry_rc, 'changed' if dry_before != dry_after else 'unchanged'))
        if 'dry run' not in dry_buf.getvalue():
            problems.append('--dry-run did not say it was a dry run')
        # The scope is stubbed for these cases: they are about the comparison itself, and every file in them is
        # the push's business. The scoping rule has its own three cases below.
        real_changed = globals().get('changed_paths')
        for name, now, was, want in cases:
            snapshot = lambda n=now: n
            globals()['changed_paths'] = lambda n=now: set(n)
            tmp = RECORD + '.selftest'
            json.dump({'files': was}, open(tmp, 'w'))
            saved = RECORD
            globals()['RECORD'] = tmp
            import io
            import contextlib
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                rc = main([])
            globals()['RECORD'] = saved
            os.unlink(tmp)
            if rc != want:
                problems.append('%s: exit %d, wanted %d' % (name, rc, want))
            elif want == 1 and 'refusal' not in buf.getvalue():
                # Both failure shapes must name the refusals they are about: the growth one and the new-file one.
                problems.append('%s: failed but did not say why' % name)
        # SCOPING, the rule that makes this lint obeyable one lane at a time: a finding in a file this push
        # did not change is named and counted and does not fail the run; the same finding in a file it did
        # change fails; and a run that cannot tell what the push changed refuses rather than judging the tree.
        import io as _io3
        import contextlib as _ctx3

        def _run_scope(changed, now_doc, was_doc):
            tmp = RECORD + '.selftest-scope3'
            json.dump({'files': was_doc}, open(tmp, 'w'))
            saved_r = globals()['RECORD']
            saved_s = globals()['snapshot']
            globals()['RECORD'] = tmp
            globals()['snapshot'] = lambda: now_doc
            globals()['changed_paths'] = lambda: changed
            buf = _io3.StringIO()
            with _ctx3.redirect_stdout(buf):
                rc = main([])
            globals()['RECORD'] = saved_r
            globals()['snapshot'] = saved_s
            globals()['changed_paths'] = real_changed
            os.unlink(tmp)
            return rc, buf.getvalue()

        scope_was = {'a.sh': {'refusals': 4, 'cases': 2}, 'b.sh': {'refusals': 4, 'cases': 2}}
        scope_now = {'a.sh': {'refusals': 4, 'cases': 2}, 'b.sh': {'refusals': 5, 'cases': 2}}
        rc, out = _run_scope({'a.sh'}, scope_now, scope_was)
        if rc != 0:
            problems.append('a finding outside this push failed the run: exit %d, wanted 0' % rc)
        if 'not this push' not in out or 'b.sh' not in out:
            problems.append('a finding outside this push was not named and counted')
        rc, out = _run_scope({'b.sh'}, scope_now, scope_was)
        if rc != 1:
            problems.append('a finding inside this push passed: exit %d, wanted 1' % rc)
        rc, out = _run_scope(None, scope_now, scope_was)
        if rc != 3:
            problems.append('a run with no scope exited %d, wanted 3' % rc)

        # A refresh with no scope is refused, and it says what to do instead. On 14 December this mode
        # refreshed every entry whose measurement had moved - 67 of 292 - so a targeted refresh was a
        # sweep, and a diff that large is a diff nobody reads.
        scope_tmp = RECORD + '.selftest-scope'
        json.dump({'files': {'a.sh': {'refusals': 1, 'cases': 0, 'state': 'cases'}}}, open(scope_tmp, 'w'))
        saved_scope = RECORD
        globals()['RECORD'] = scope_tmp
        import io as _io2
        import contextlib as _ctx2
        scope_buf = _io2.StringIO()
        with _ctx2.redirect_stdout(scope_buf):
            scope_rc = main(['--write-changed'])
        globals()['RECORD'] = saved_scope
        os.unlink(scope_tmp)
        if scope_rc != 3:
            problems.append('a refresh with no scope exited %d, wanted 3' % scope_rc)
        if '--only' not in scope_buf.getvalue():
            problems.append('a refused refresh did not say how to name its scope')

        # And a refresh that reports a change it did not write fails. The writer is stubbed to leave the
        # record as it was, which is the shape of the 14 December defect: "update X - cases 4 -> 3" and a
        # file byte-for-byte unchanged.
        unapplied_tmp = RECORD + '.selftest-unapplied'
        json.dump({'files': {'a.sh': {'refusals': 1, 'cases': 0, 'state': 'cases'}}}, open(unapplied_tmp, 'w'))
        saved_u = RECORD
        globals()['RECORD'] = unapplied_tmp
        real_dump = json.dump
        def _stub_dump(obj, fp, *a, **k):
            if getattr(fp, 'name', '') == unapplied_tmp:
                # write the record as it was, not as the refresh planned it
                return real_dump({'files': {'a.sh': {'refusals': 1, 'cases': 0, 'state': 'cases'}}}, fp, *a, **k)
            return real_dump(obj, fp, *a, **k)
        globals()['json'].dump = _stub_dump
        u_buf = _io2.StringIO()
        try:
            with _ctx2.redirect_stdout(u_buf):
                u_rc = main(['--write-changed', '--only', 'a.sh'])
        finally:
            globals()['json'].dump = real_dump
            globals()['RECORD'] = saved_u
            os.unlink(unapplied_tmp)
        if u_rc != 1:
            problems.append('a refresh that wrote nothing exited %d, wanted 1' % u_rc)
        if 'not written' not in u_buf.getvalue():
            problems.append('a refresh that wrote nothing did not say the change was not written')

        # The declared-refusals contract: a converted file is judged by ids, and the two states that are not a
        # pass are red. Planted here so the branch is watched refusing, not only seen on a converted file.
        cf_ok = contract_findings('a.mjs', {'contract': 'declared', 'state': 'cases', 'unfired': []})
        if cf_ok:
            problems.append('a converted file whose ids all fire was reported: %s' % cf_ok)
        cf_unfired = contract_findings('a.mjs', {'contract': 'declared', 'state': 'contract-unfired',
                                                 'unfired': ['engine-without-entry']})
        if not any('engine-without-entry' in m for m in cf_unfired):
            problems.append('a converted file declaring an id no case fires was not reported by name')
        cf_unreadable = contract_findings('a.mjs', {'contract': 'declared', 'state': 'contract-unreadable',
                                                    'contract_why': '--refusals exited 4'})
        if not any('never measured by counting spellings' in m for m in cf_unreadable):
            problems.append('a converted file whose declarations could not be read did not say it is not measured '
                            'by spellings again')
        cf_legacy = contract_findings('a.sh', {'refusals': 3, 'cases': 0, 'state': 'cases'})
        if cf_legacy:
            problems.append('an unconverted file was judged by the declared contract: %s' % cf_legacy)

        # The refresh mode: exactly the entries that moved, and nothing else. A mode that rewrote the
        # whole record would mix every lane's improvement into one unreviewable commit, which is why
        # --write is not used for a refresh any more.
        # d.sh is the entry that tells a targeted refresh from a bulk rewrite: its counts did not move,
        # so a refresh must leave it exactly as it stands - including the field this measurement does not
        # read. A bulk write replaces every entry with today's shape and would silently drop it.
        was = {'a.sh': {'refusals': 4, 'cases': 2, 'state': 'cases'},
               'b.sh': {'refusals': 5, 'cases': 3, 'state': 'cases'},
               'c.sh': {'refusals': 2, 'cases': 1, 'state': 'cases'},
               'd.sh': {'refusals': 3, 'cases': 1, 'state': 'cases', 'kept': 'a field a bulk write drops'}}
        now = {'a.sh': {'refusals': 4, 'cases': 2, 'state': 'cases'},          # unchanged
               'b.sh': {'refusals': 6, 'cases': 4, 'state': 'cases'},          # moved: a rule and a case
               'c.sh': {'refusals': 2, 'cases': 1, 'state': 'cases'},          # unchanged
               'd.sh': {'refusals': 3, 'cases': 1, 'state': 'cases'}}          # unchanged, and must stay as it was
        snapshot = lambda n=now: n
        tmp = RECORD + '.refresh'
        # The record carries more than four keys, and a refresh must not be the thing that loses them. The
        # probe key is the one a future writer is most likely to drop silently: nothing reads it, so nothing
        # notices, and the plan it records is gone.
        kept_keys = {'note': 'x', 'recorded_at': '2026-12-11', 'recorded_commit': 'abc1234',
                     'contract_plan': {'carried_by': 'a refresh keeps this', 'measured': '2026-12-18'},
                     'partial': {'as_of': '2026-12-18'},
                     'proved_red': {'a.sh': 'removal watched'},
                     'proved_red_definition': 'a rule is proved red when removing it made a case fail',
                     'files': was}
        json.dump(kept_keys, open(tmp, 'w'))
        saved = globals()['RECORD']
        globals()['RECORD'] = tmp
        import contextlib
        import io as _io
        buf = _io.StringIO()
        with contextlib.redirect_stdout(buf):
            rc = main(['--write-changed', '--only', 'b.sh'])
        whole = json.load(open(tmp))
        after = whole['files']
        plan = plan_changes(now, was)
        globals()['RECORD'] = saved
        os.unlink(tmp)
        if rc != 0:
            problems.append('a refresh with one moved entry exited %d, wanted 0' % rc)
        if len(plan) != 1 or plan[0][0] != 'b.sh':
            problems.append('the refresh plan named %r, wanted exactly b.sh' % [c[0] for c in plan])
        if after.get('a.sh') != was['a.sh'] or after.get('c.sh') != was['c.sh']:
            problems.append('the refresh changed an entry that had not moved')
        for k in ('contract_plan', 'partial', 'proved_red', 'proved_red_definition'):
            if whole.get(k) != kept_keys[k]:
                problems.append('a refresh dropped or changed the record key %s, which nothing else would notice' % k)
        if after.get('d.sh') != was['d.sh']:
            problems.append('the refresh rewrote an entry that had not moved, rather than leaving it as it '
                            'stands - that is the bulk rewrite wearing the refresh\'s name')
        if after.get('b.sh') != now['b.sh']:
            problems.append('the refresh did not write the entry that had moved')
        if 'b.sh' not in buf.getvalue() or 'a.sh' in buf.getvalue():
            problems.append('the refresh did not print which entry it would change and why')
        if 'dry run' in buf.getvalue():
            problems.append('the refresh reported a dry run while it was writing')
    finally:
        snapshot = real
    if problems:
        print('SELF-TEST FAILED')
        for p in problems:
            print('  ' + p)
        return 1
    print('self-test: a refusal added without a case fails the check, the same refusal with a case passes, a '
          'refusal answered by a case that moved is credited once and not twice, a refusal whose message cannot '
          'be read is never credited, a case added on its own passes, a file new to the record fails without a '
          'case and passes with one, a case living in a workflow that exercises the script is counted and stops '
          'counting when it goes, and a refresh moves exactly the entries that moved, printing which and why, '
          'and leaving the rest alone, and a dry run that leaves the record byte-for-byte as it was')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
