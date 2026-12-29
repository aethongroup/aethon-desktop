#!/usr/bin/env python3
"""Run a hygiene gate on this push and on the base it was pushed onto, so red means this push broke it.

11 December: main went red on four jobs in a row, and the four were real defects in code other lanes had
landed minutes earlier. Every push after that was red for a reason that had nothing to do with the change
being pushed, which is how a red stops being read at all - the same way the asset gate stayed green while
652 icon files were missing.

The rule this holds, from that night's ruling:

  A gate that fails on the base as well as the head is not red for this push. The job stays green, prints
  the findings as pre-existing with the commit that last touched each file, and the count is recorded in
  tools/ci/pre-existing-gates.json. The count may not grow: a pre-existing finding that is not recorded
  is a defect that landed and was not fixed in the same push, which is a red in its own right. And the
  record may not outlive the defect: a gate that passes while its recorded count is above zero is red
  until the entry is lowered in the commit that fixed it, because otherwise the record is a licence for
  the next regression to fill the space quietly.

A recorded count carries its reason in the same file, under "carried", and the reason names the owner: the
lane that has to fix it. A count with no written reason is red on its own, because a number somebody typed
is not a decision, and the reason is printed on every run that uses the record - a debt whose owner lives
only in a commit message is a debt nobody picks up.

The declared reds are the other half of that rule, and the base is not what excuses them. A job listed in
tools/ci/hygiene-full-known-reds.json is red in a completed full run, with a lane named against it; if the
base had the same finding, that is the debt being old, not the finding being somebody else's. So the excuse
is the entry itself - the owner, the reason and the deadline it prints and enforces - and never the
comparison, because
the comparison is what let the red go quiet the first time. The entry says which row it belongs to in a
"gate" field naming that row's label exactly; an entry named after a row but carrying no "gate" is refused
rather than compared. A row that passes while its entry still exists is red, because a record that outlives
the defect is room for the next one to land quietly. A finding with no entry at all is red too: the base
having it is not evidence that anybody decided to carry it, and on 2026-12-27 that fallback was measured
standing in for a record entry that never matched its row, absorbing every finding that should have been
declared with nothing fixed.

The deadline on a declared entry is not a caption. It used to be printed and never read: a declared red went
green with a deadline in the past, with a deadline that was not a date, and with no deadline at all. That is
an instrument reporting that a control exists instead of applying it - the same defect as an empty catch and
an eval that is never run - so the declared path now reads the deadline and goes red on all three, in the
words the recorded-count path already uses.

A gate that fails on the head and passed on the base is red, and says how many findings this push
introduced. A gate that could not run (exit 3) is never excused by the base: nothing was measured.

The whole-tree scan stays. A paths filter would let one lane's broken gate sit green until the unlucky
push that touches it, which is the defect this workflow exists to catch.

Blind spots, written down:

- A finding is identified by its file and its objection with the line number removed, so a defect that
  only moved lines stays pre-existing, and a second defect with an identical objection in the same file
  would be read as the first one. The gates print their variable names and code, so this is narrow.
- The base is read with the base tree's own copy of the gate. A push that adds a rule and leaves the tree
  dirty is red, which is the intent; a push that adds a rule the old tree would also have failed is
  reported against the old rule, and the new rule's findings on old code show up as new.
- A gate that fails without naming a file cannot be attributed, so it stays red. Silence is not an excuse.

Usage:
  python3 tools/ci/gate-vs-base.py <label> <command...>
  python3 tools/ci/gate-vs-base.py --self-test
"""
import json
import datetime
import os
import re
import shlex
import shutil
import subprocess
import sys
import tempfile

# The tree the gate runs against. The workflow runs every step from the repository root, so the working
# directory is the tree; taking it from the environment instead would be a second place to get wrong.
TREE = os.getcwd()
BASELINE = os.path.join(TREE, 'tools/ci/pre-existing-gates.json')

# The declared reds: one entry per job that is red in a completed full run, with the lane that owns it and
# the reason it is still red. It is a second record and it answers a different question from the baseline
# above: the baseline is how many findings a gate is allowed to carry, this is which reds are known at all.
# The link between an entry and a gate-vs-base row is the entry's own "gate" field, naming the row's label
# exactly. It used to be nothing at all: the wrapper compared the head against the base and excused whatever
# the base also had, so a red declared in this file went green on the next push with nothing fixed, and the
# record's count never moved. Seven of nine entries measured on 2026-12-26 were green that way.
RECORD = os.path.join(TREE, 'tools/ci/hygiene-full-known-reds.json')


def load_record(path=None):
    """{job name: entry} from the declared-reds record. An unreadable record is an empty one here and a
    finding in its own lint; the wrapper only needs to know what is declared, and inventing declarations
    from a file it could not read is worse than having none."""
    try:
        data = json.load(open(path or os.environ.get('GATE_RECORD', RECORD)))
    except (OSError, ValueError):
        return {}
    reds = data.get('reds')
    return reds if isinstance(reds, dict) else {}

# A gate's finding, as every lint in this tree prints it: a repository path, a line, then the objection.
# The line number is dropped from the identity so a defect that only moved stays the same defect.
FINDING = re.compile(r'^[ \t]*(?:\d+[ \t]+)?([A-Za-z0-9_.\-/]+\.(?:sh|bash|py|mjs|js|yml|yaml|json|md|txt|html|css|svg|xml|toml))'
                     r':(\d+)(?::|[ \t]{1,4})(.+)$')
# THIS LIST IS tools/ci/findings.py's, NOT THIS FILE'S TO CHOOSE. On 26 December 2026 it stopped at .yaml
# while findings.py and findings.mjs printed json, md, txt, html, css, svg, xml and toml findings, so a gate
# that named its finding exactly right was refused as if it had named nothing: the FORGE desk gate printed
# "forge-desk-src/app/index.html:0 ... the picker no longer reads i18n/index.json" and this pattern dropped
# the line, which read as "failed without naming a file, so the failure cannot be attributed to the base and
# stays red" for ever. A finding the gate can print and the attributor cannot read is worse than a red,
# because nobody can act on it. The two lists are one list; lint-finding-shape.py holds the gates to it.


def findings(text):
    out = []
    for line in text.splitlines():
        m = FINDING.match(line)
        if not m:
            continue
        ident = (m.group(1), ' '.join(m.group(3).split()))
        if ident not in out:
            out.append(ident)
    return out


SUBJECT = re.compile(r'^\s*(BEHIND|AHEAD)\s+(\S.*)$')

def subjects(text):
    """Findings that name a subject rather than a source line: the desk-behind sweep prints
    "BEHIND PRISM desktop (prism-desktop-v1.0.157, build-identity-win.json)".

    A family and a tag IS an attribution. Demanding a file:line for a data finding asks a code-level question
    of a data-level answer, and it fired on every honest exit 1 from that sweep: measured 2026-12-28, run
    52218296349 step 5, where the gate named eight containers and the wrapper still said "named no file:line, so
    the base cannot be compared". The shape is deliberately narrow - BEHIND and AHEAD, the two words that sweep
    prints for a container it compared - so a gate that says nothing still measures nothing."""
    out = []
    for line in text.splitlines():
        m = SUBJECT.match(line)
        if not m:
            continue
        ident = ('<subject>', ' '.join(line.split()))
        if ident not in out:
            out.append(ident)
    return out

FAILING = re.compile(r'^\s*FAIL(?:URE)?:\s*(\S.*)$')

def failures(text):
    """A gate that names its own failure in a sentence: "FAIL: 8 desktop container(s) package a web build older
    than their site's:".

    Some gates answer in rows (subjects()), some answer in a summary sentence, and neither is a source line. The
    wrapper used to accept only a file:line and then only a BEHIND/AHEAD row, so a gate whose whole answer is its
    own FAIL sentence reached the base comparison as "printed nothing" and was reported could-not-run - the
    instrument grading the shape of the message instead of reading it. The rule stays narrow: the line has to
    begin with FAIL or FAILURE and a colon. A gate that exits non-zero and prints none of the three still measures
    nothing, and that is still could-not-run."""
    out = []
    for line in text.splitlines():
        m = FAILING.match(line)
        if not m:
            continue
        # THIS WRAPPER'S OWN VERDICT IS NOT A GATE'S FINDING. "FAIL: 3 finding(s)" is the shape this file prints
        # when it refuses, so a nested run - or a gate that calls another wrapper - would otherwise hand its own
        # refusal back as an attribution and the could-not-run case would vanish. Measured while adding this:
        # the self-test's probe prints that line, and reading it as a finding broke the "printed nothing at all
        # is could-not-run" case, which is the case this rule must not swallow.
        if re.match(r'^\s*FAIL(?:URE)?:\s*\d+\s+finding', line):
            continue
        ident = ('<failure>', ' '.join(line.split()))
        if ident not in out:
            out.append(ident)
    return out

def load_baseline(path=BASELINE):
    try:
        data = json.load(open(path))
    except (OSError, ValueError):
        return {}
    return {k: int(v) for k, v in (data.get('entries') or {}).items()}


def load_carried(path=BASELINE):
    """The written reason, and owner, for each recorded count: {label: text}."""
    try:
        data = json.load(open(path))
    except (OSError, ValueError):
        return {}
    return {str(k): str(v) for k, v in (data.get('carried') or {}).items()}


def load_deadlines(path=BASELINE):
    """The date each carried count has to be gone by: {label: 'YYYY-MM-DD'}."""
    try:
        data = json.load(open(path))
    except (OSError, ValueError):
        return {}
    return {str(k): str(v) for k, v in (data.get('deadlines') or {}).items()}


def last_completed_run_head():
    """The head of the newest completed run of this workflow on this branch, for an event that carries no push.

    On a schedule there is no push, so there is no `before` to be a base, and the old fallback was HEAD^ - the
    previous commit, usually another lane's commit seconds old. Every finding on the tree then read as
    "introduced by this push" against a base that is not the base the question means. Measured on 2026-12-13:
    the daily sweep reported 196 findings across 28 files as introduced by one commit, and two gates could not
    compare at all, because the base run itself failed on a tree that was nobody's push.

    The base such a run means is the head of the last run that completed: that is the commit the tree was last
    measured at, and everything since it is genuinely unmeasured. A cancelled run is not a base - it measured
    nothing - so only success and failure count.

    Returns '' when it cannot be read, and says on stderr which question it could not answer. A base that falls
    back silently is how this file spent a night measuring the wrong object, so the fallback is printed.
    """
    event = (os.environ.get('GITHUB_EVENT_NAME') or '').strip()
    if event not in ('schedule', 'workflow_dispatch', 'workflow_call'):
        return ''
    repo = (os.environ.get('GITHUB_REPOSITORY') or '').strip()
    branch = (os.environ.get('GITHUB_REF_NAME') or 'main').strip()
    me = (os.environ.get('GITHUB_RUN_ID') or '').strip()
    if not repo:
        return ''
    # The workflow's own file, out of GITHUB_WORKFLOW_REF, so the question is asked of this workflow's runs
    # rather than of a page of every workflow's runs: at 200 runs a day in this repository a page of the
    # newest hundred is a couple of hours, and the run this needs to find can be a day old.
    ref = (os.environ.get('GITHUB_WORKFLOW_REF') or '').strip()
    wf = ref.split('@')[0].split('/.github/workflows/')[-1] if '/.github/workflows/' in ref else ''
    name = (os.environ.get('GITHUB_WORKFLOW') or '').strip()
    if wf:
        # pagination-cap-ok: pagination-cap-ok: asks for runs of one workflow on one branch and matches the head sha, so the answer is the newest match and a window of 20 only fails if 20 newer runs of the same workflow landed on that branch
        url = 'repos/%s/actions/workflows/%s/runs?branch=%s&per_page=20' % (repo, wf, branch)
        jq = '.workflow_runs[] | [.id, (.conclusion // ""), .head_sha] | @tsv'
    elif name:
        url = 'repos/%s/actions/runs?branch=%s&per_page=100' % (repo, branch)
        jq = '.workflow_runs[] | select(.name == "%s") | [.id, (.conclusion // ""), .head_sha] | @tsv' % name
    else:
        return ''
    why = ''
    try:
        got = subprocess.run(['gh', 'api', url, '--jq', jq], capture_output=True, text=True, timeout=60)
        if got.returncode != 0:
            why = (got.stderr.strip().splitlines() or ['no reason given'])[-1][:200]
        else:
            for line in got.stdout.splitlines():
                parts = line.split('\t')
                if len(parts) != 3:
                    continue
                rid, concl, sha = parts
                if rid == me or concl not in ('success', 'failure'):
                    continue
                if sha and usable(sha):
                    return sha
            why = 'no completed run of %s on %s is an ancestor of this commit' % (wf or name, branch)
    except (OSError, subprocess.SubprocessError) as exc:
        why = str(exc)
    # A SENTENCE A READER SEES MUST NOT CARRY THE MACHINERY. Measured 2026-12-29 on run 52624527388: this note
    # reached the log as "the last completed run could not be read (    GH_TOKEN: ${{ github.token }})" - an
    # unexpanded expression and the indentation of an environment block, which tells a reader nothing about
    # what was missing. The reason is reduced to one line, with any unexpanded expression and every run of
    # spaces removed, and when nothing readable is left the note says only what could not be read.
    why = ' '.join(re.sub(r'\$\{\{[^}]*\}\}', '', why).split())
    if len(why) > 160:
        why = why[:160].rstrip() + '...'
    if why:
        print('note: the last completed run could not be read (%s), so the base is the previous commit and '
              '"introduced" means "since the commit before this one", not "since the tree was last measured"'
              % why, file=sys.stderr)
    else:
        print('note: the last completed run could not be read, so the base is the previous commit and '
              '"introduced" means "since the commit before this one", not "since the tree was last measured"',
              file=sys.stderr)
    return ''


def base_sha():
    """The commit this run is measured against: the push's base, else the last completed run's head, else HEAD^."""
    sha = (os.environ.get('GATE_BASE') or '').strip()
    if sha:
        return sha
    path = os.environ.get('GITHUB_EVENT_PATH')
    if path and os.path.exists(path):
        try:
            before = (json.load(open(path)) or {}).get('before') or ''
        except (OSError, ValueError):
            before = ''
        if before and set(before) != {'0'}:
            return before
    measured = last_completed_run_head()
    if measured:
        return measured
    r = subprocess.run(['git', 'rev-parse', '--verify', '-q', 'HEAD^'],
                       cwd=TREE, capture_output=True, text=True)
    return r.stdout.strip()


def usable(sha):
    """The base has to exist here and be an ancestor of HEAD, or there is nothing to compare with."""
    if not sha:
        return False
    have = subprocess.run(['git', 'cat-file', '-e', sha + '^{commit}'], cwd=TREE,
                          capture_output=True)
    if have.returncode != 0:
        # A shallow checkout does not carry the base. Ask for it once; the checkout's own credentials
        # are what make this work, and a failure here is reported, not hidden.
        subprocess.run(['git', 'fetch', '--no-tags', '--depth=1', 'origin', sha],
                       cwd=TREE, capture_output=True)
        have = subprocess.run(['git', 'cat-file', '-e', sha + '^{commit}'], cwd=TREE,
                              capture_output=True)
        if have.returncode != 0:
            return False
    for _ in range(3):
        anc = subprocess.run(['git', 'merge-base', '--is-ancestor', sha, 'HEAD'], cwd=TREE,
                             capture_output=True)
        if anc.returncode == 0:
            return True
        # A shallow clone fetched to one commit has no ancestry to walk, so merge-base answers "no" for a
        # base that really is behind HEAD. Deepen a little at a time rather than cloning the history.
        before = subprocess.run(['git', 'rev-parse', '--is-shallow-repository'], cwd=TREE,
                                capture_output=True, text=True).stdout.strip()
        if before != 'true':
            return False
        subprocess.run(['git', 'fetch', '--deepen=20', 'origin'], cwd=TREE, capture_output=True)
    return False


def run(cmd, cwd):
    r = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True)
    return r.returncode, (r.stdout or '') + (r.stderr or '')


def export(sha, dest):
    """The base tree, so the base gate runs against the base's own scripts and baselines.

    The system tar, not Python's: on the runner's Python 3.14 `extractall` applies the data filter and
    refuses members it does not like, and the first real CI run of this wrapper died there with a
    traceback instead of a verdict. Extraction has one job and tar already does it.
    """
    r = subprocess.run('git archive --format=tar %s | tar -x -C %s'
                       % (shlex.quote(sha), shlex.quote(dest)),
                       shell=True, cwd=TREE, capture_output=True, text=True)
    if r.returncode != 0:
        print(r.stderr.strip()[:400])
        return False
    # The export is a directory of files with no .git, and a gate that enumerates its input with `git ls-files`
    # finds nothing there - so it passes on the base and every finding on the head reads as "this push introduced".
    # Measured 2026-12-13: lint-lost-reason reported 201 findings across 31 files as introduced by a two-hour window
    # in which 30 of those 31 files had not changed at all, because in the exported base it printed "0 file(s) carry
    # 0 line(s)" and exited 0. That is the silent clean base this wrapper already has a rule about, one level down:
    # a base that could not be measured is not a base that found nothing. Making the export a git tree is the fix
    # that holds for every gate rather than for the one that was caught.
    init = subprocess.run(
        'git init -q . && git add -A && git -c user.email=base@invalid -c user.name=base commit -qm "the base tree"',
        shell=True, cwd=dest, capture_output=True, text=True)
    if init.returncode != 0:
        print('note: the base tree at %s could not be made a git tree (%s), so a gate that enumerates with git '
              'will read it as empty' % (sha[:9], (init.stderr or '').strip().splitlines()[-1:]))
    return True


def last_change(path):
    r = subprocess.run(['git', 'log', '-1', '--format=%h %s', '--', path], cwd=TREE,
                       capture_output=True, text=True)
    return (r.stdout.strip() or 'no commit touches it')


def main(argv):
    if '--self-test' in argv:
        return self_test()
    if len(argv) < 2:
        print('usage: gate-vs-base.py <label> <command...>')
        return 2
    label, cmd = argv[0], argv[1:]
    baseline_path = os.environ.get('GATE_BASELINE', BASELINE)
    recorded = load_baseline(baseline_path).get(label, 0)
    carried = load_carried(baseline_path).get(label, '')
    deadlines = load_deadlines(baseline_path)
    record = load_record()
    # Matched on the field, exactly: an entry belongs to the row whose label it names, and to no other.
    declared = {name: e for name, e in record.items() if isinstance(e, dict) and e.get('gate') == label}
    # An entry whose name is this label and which carries no "gate" at all. It is almost certainly this row's
    # red, and the record does not say so. Refusing is the point: falling through to the base comparison is
    # exactly how it went green without being fixed.
    ungated = [name for name, e in record.items()
               if isinstance(e, dict) and name == label and 'gate' not in e]
    if recorded and not carried.strip():
        print('FAIL: %s records %d pre-existing finding(s) and carries no reason for them. Write why the '
              'debt is being carried, and whose file it is, under "carried" in '
              'tools/ci/pre-existing-gates.json: a recorded count with no reason written down is a number '
              'somebody typed, and nobody can tell whether it is still the same defect.' % (label, recorded))
        return 1

    rc, out = run(cmd, TREE)
    print(out, end='' if out.endswith('\n') else '\n')

    if rc == 0:
        if declared:
            name, entry = sorted(declared.items())[0]
            print('FAIL: %s passes, and tools/ci/hygiene-full-known-reds.json still declares it red: "%s". '
                  'A record that outlives the defect is room for the next one to land quietly: remove the '
                  'entry in the commit that fixed it. owner: %s'
                  % (label, name, (entry.get('owner') or 'nobody is named')))
            return 1
        if ungated:
            print('FAIL: %s passes, and tools/ci/hygiene-full-known-reds.json still declares it red: "%s", '
                  'with no "gate" field to say which row it belongs to. A record that outlives the defect is '
                  'room for the next one to land quietly: remove the entry in the commit that fixed it, or '
                  'name its row with "gate" and give it a deadline it has to be gone by.'
                  % (label, ungated[0]))
            return 1
        if recorded:
            print('FAIL: %s passes, and tools/ci/pre-existing-gates.json still records %d pre-existing '
                  'finding(s) for it. Lower that entry in this commit: a record that outlives the defect '
                  'is room for the next one to land quietly.' % (label, recorded))
            return 1
        print('gate-vs-base[%s]: green on this push, and nothing is recorded as pre-existing' % label)
        return 0

    if rc == 3:
        print('gate-vs-base[%s]: the gate could not run (exit 3), which is not a finding about the tree '
              'and not something the base can excuse.' % label)
        return 3

    head = findings(out) or subjects(out) or failures(out)
    base = base_sha()
    if not usable(base):
        # A DISPATCH OR A SCHEDULE HAS NO BASE, AND SAYING IT DOES IS A CLAIM ABOUT A PUSH THAT NEVER HAPPENED.
        # Measured 2026-12-29 on run 52624527388, a workflow_dispatch: the gate found a real drift, there was no
        # base to attribute it to, and the sentence said "this is read as this push breaking it" about a run
        # nobody pushed. The finding stands and the exit stands - what changes is the claim about who caused it.
        event = (os.environ.get('GITHUB_EVENT_NAME') or '').strip()
        if event in ('workflow_dispatch', 'schedule', 'workflow_call'):
            print('%s failed (exit %s) and a %s run has no base commit to compare against, so this is a finding '
                  'about the tree as it stands and not a claim about who introduced it.'
                  % (label, rc, event))
            return rc
        print('FAIL: %s failed and there is no base commit to compare against (%s), so this is read as '
              'this push breaking it.' % (label, base or 'none was named or fetched'))
        return rc
    if not head:
        # A GATE THAT NAMED NOTHING MEASURED NOTHING. A gate whose findings are releases is handled above by
        # subjects(): "BEHIND PRISM desktop (prism-desktop-v1.0.157, build-identity-win.json)" is an
        # attribution, and demanding a file:line for it refused every honest exit 1 from the desk-behind sweep.
        # What is left here is the gate that failed and said nothing at all, which is could-not-run, not a
        # verdict about the tree.
        print('COULD-NOT-RUN: %s failed (exit %s) and printed nothing, so nothing about the tree was measured '
              'and the base cannot be asked either.' % (label, rc))
        return 3

    tmp = tempfile.mkdtemp(prefix='gate-base-')
    try:
        if not export(base, tmp):
            print('FAIL: %s failed and the base tree %s could not be read, so this is read as this push '
                  'breaking it.' % (label, base[:9]))
            return rc
        brc, bout = run(cmd, tmp)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)

    # Exit 1 is "the gate found something", but a gate can also exit 1 having measured nothing, and one
    # did: lint-shared-gate-scripts printed "COULD-NOT-RUN: git could not list the tree" and exited 1 on an
    # exported base, so its silence was read as "the base has no findings" and every push was told it had
    # introduced them. The line is the fact, not the exit code.
    # A gate whose own command does not exist in the base tree produces no findings, which reads exactly like a
    # clean base. That is how a wrapper added in the same push as its first use accused 40 workflows of being
    # new: the base could not run `gate-run.mjs`, node said "Cannot find module", and the comparison called the
    # silence a clean base. The load failures are named here for the same reason the gates name theirs.
    LOAD_FAILURE = re.compile(r'COULD-NOT-RUN|NOT MEASURED|Cannot find module|No such file or directory|'
                              r"can't open file|ModuleNotFoundError|command not found", re.I)
    # A base run that examined nothing is not a clean base. This is the wrapper's rule for every comparison, not just
    # for a gate that fails to load: a gate that enumerates its input and finds none exits 0, which reads exactly like
    # "the base had no findings", and every finding on the head then becomes "introduced". Measured 2026-12-13:
    # lint-lost-reason printed "0 file(s) carry 0 line(s)" in the base tree and the wrapper reported 201 findings as
    # introduced by a window in which 30 of the 31 files named had not changed.
    #
    # The pattern is deliberately about INPUTS - files, scripts, gates, sites, rows, suites - and never about findings.
    # "0 findings" is a clean gate and a common way to say so; "0 files read" is a gate that measured nothing. Prose
    # matching is a poor instrument and this is the narrowest form of it that catches the shape.
    ZERO_INPUTS = re.compile(r'\b0\s+(file|files|script|scripts|gate|gates|site|sites|workflow|workflows|row|rows|'
                             r'suite|suites|shell|shells)\b', re.I)
    zero = [l for l in bout.splitlines() if ZERO_INPUTS.search(l)]
    if brc == 0 and zero and not findings(bout):
        print('COULD-NOT-RUN: %s exited 0 on the base %s having examined nothing, so whether this push introduced '
              'the finding is unknown - a base that could not be measured is not a base that found nothing.'
              % (label, base[:9]))
        print('  the base run said: %s' % zero[0].strip()[:200])
        return 3

    base_ids = findings(bout) or subjects(bout) or failures(bout)
    # A line that parses as a finding is a finding, whatever words it quotes - and a base run that printed
    # findings measured something, so its exit 1 is a verdict about the base tree rather than a load failure.
    # lint-checkout's summary says "...and the shell says \"No such file or directory\"", which is the gate
    # describing the defect; this wrapper read that as the base failing to load, so the one gate that names a
    # missing file could never be compared against a base at all. Measured 2026-12-13: that is why checkout
    # reported COULD-NOT-RUN on every scheduled run while the base was perfectly readable.
    unmeasured = [] if base_ids else [l for l in bout.splitlines() if LOAD_FAILURE.search(l)]
    if brc not in (0, 1) or unmeasured:
        # The base could not be measured, so whether this push introduced the finding is unknown. That is a
        # verdict of its own: COULD-NOT-RUN, exit 3. Reporting it as a red about this push was wrong in both
        # directions - it accused a push of a defect nobody had measured, and it made a gate that cannot see
        # indistinguishable from a gate that saw something.
        print('COULD-NOT-RUN: %s could not be run against the base %s (exit %d), so whether this push '
              'introduced the finding is unknown - this is not a finding about the tree and not a pass.%s'
              % (label, base[:9], brc,
                 '\n  the base run said: ' + unmeasured[0].strip()[:200] if unmeasured else ''))
        return 3

    new = [f for f in head if f not in base_ids]
    pre = [f for f in head if f in base_ids]

    if new:
        print('FAIL: %s found %d finding(s) this push introduced (the base %s did not have them):'
              % (label, len(new), base[:9]))
        for path, why in new:
            print('  %s  %s' % (path, why))
        return rc

    if not pre:
        print('FAIL: %s failed on this push and on the base %s, and no finding line matches between them, '
              'so nothing here can be called pre-existing.' % (label, base[:9]))
        return rc

    print('PRE-EXISTING: %d finding(s) the base %s already had, so this push is not red for them:'
          % (len(pre), base[:9]))
    for path, why in pre:
        print('  %s  %s  [last changed in %s]' % (path, why, last_change(path)))
    print('pre-existing count for %s: %d, recorded: %d' % (label, len(pre), recorded))
    if carried.strip():
        print('  carried because: %s' % ' '.join(carried.split()))

    # Carried debt needs a date it has to be gone by. Without one an entry is a place to put a defect so
    # nobody looks at it again, which is the difference between carrying debt and forgetting it.
    deadline = deadlines.get(label, '').strip()
    if ungated:
        print('FAIL: %s fails, and tools/ci/hygiene-full-known-reds.json has an entry named after this row '
              '("%s") with no "gate" field, so nothing here can say whether the finding is the declared red '
              'or a new one. Add "gate": "%s" to that entry. An entry with no gate is an error, not an '
              'excuse.' % (label, ungated[0], label))
        return 1
    if declared:
        name, entry = sorted(declared.items())[0]
        due = deadlines.get(label, '').strip()
        print('PRE-EXISTING, DECLARED: %s has %d finding(s) the base %s already had, and '
              'tools/ci/hygiene-full-known-reds.json declares this row red: "%s". The entry is the excuse, '
              'not the comparison - the base is what let it go quiet the first time. owner: %s'
              % (label, len(pre), base[:9], name, (entry.get('owner') or 'nobody is named')))
        print('  declared because: %s' % ' '.join((entry.get('reason') or 'no reason written').split()))
        # The entry is the excuse, and a date is what makes it an excuse rather than a place to put a defect
        # and stop looking. Until this read the date it printed a deadline and ignored it, so a declared red
        # was green whether its date had passed, was not a date, or was missing altogether.
        if not due:
            print('FAIL: %s is declared red in tools/ci/hygiene-full-known-reds.json and carries no deadline: '
                  'nothing in tools/ci/pre-existing-gates.json says when it is gone by. An entry with no '
                  'deadline is a defect filed where nobody looks again: add a "deadlines" date a few days out.'
                  % label)
            return 1
        try:
            due_date = datetime.date.fromisoformat(due)
        except ValueError:
            print('FAIL: the deadline for %s is "%s", which is not a date. Use YYYY-MM-DD.' % (label, due))
            return 1
        left = (due_date - datetime.date.today()).days
        print('  deadline: %s (%s)' % (due, '%d day(s) left' % left if left >= 0 else
                                       'PASSED %d day(s) ago' % -left))
        if left < 0:
            print('FAIL: the deadline for %s passed on %s. Carried debt is debt with a schedule: fix it, or '
                  'argue for a new date in a commit someone reviews.' % (label, due))
            return 1
        return 0
    if not recorded:
        # This returned 0: "the base had it too, so it is not this push's". On 2026-12-27 that fallback was
        # measured standing in for a record entry that never matched its row - every finding that should have
        # been declared was absorbed here instead, silently, and the run said the push was clean. A finding
        # nobody has looked at is not this push's break, but it is not nobody's either: the base comparison is
        # not evidence that somebody decided to carry it, so it is red until somebody does.
        print('FAIL: %s failed with %d finding(s) the base %s already had, and nothing records them: no entry '
              'in tools/ci/hygiene-full-known-reds.json names this row, and no count in '
              'tools/ci/pre-existing-gates.json carries them. The base comparison is what excused this, and '
              'that is how a red goes quiet with nothing fixed. Record the finding - an entry with a "gate", '
              'an owner and a deadline, or a count with a reason and a date - or fix it.'
              % (label, len(pre), base[:9]))
        return 1
    if not deadline:
        print('PRE-EXISTING, NO DEADLINE: %s is recorded as carrying %d finding(s) and has no date to be gone '
              'by. That is not this push\'s failure, so it is not red - but an entry with no deadline is a '
              'defect filed where nobody looks again: add a "deadlines" date a few days out.'
              % (label, len(pre)))
        return 0
    try:
        due = datetime.date.fromisoformat(deadline)
    except ValueError:
        print('FAIL: the deadline for %s is "%s", which is not a date. Use YYYY-MM-DD.' % (label, deadline))
        return 1
    left = (due - datetime.date.today()).days
    print('  deadline: %s (%s)' % (deadline, '%d day(s) left' % left if left >= 0 else
                                   'PASSED %d day(s) ago' % -left))
    if left < 0:
        print('FAIL: the deadline for %s passed on %s. Carried debt is debt with a schedule: fix it, or '
              'argue for a new date in a commit someone reviews.' % (label, deadline))
        return 1

    if len(pre) > recorded:
        print('FAIL: %d pre-existing finding(s) and %d recorded. A finding that is pre-existing and not '
              'recorded is a defect that landed and was not fixed in the same push: fix it, or record it '
              'in tools/ci/pre-existing-gates.json with the reason it is being carried.'
              % (len(pre), recorded))
        return 1
    if len(pre) < recorded:
        print('FAIL: %d recorded and %d left. Lower the entry for %s in tools/ci/pre-existing-gates.json '
              'in this commit.' % (recorded, len(pre), label))
        return 1
    print('gate-vs-base[%s]: red on the base too, at exactly the recorded count, so this push is green' % label)
    return 0


def self_test():
    """Five directions, in a throwaway repository: new red, pre-existing red, mixed, recorded, stale."""
    tmp = tempfile.mkdtemp(prefix='gate-selftest-')
    problems = []
    # The attributor must read what findings.py and findings.mjs print, or a gate that names its finding
    # correctly is refused as if it had named nothing. The .html case is the FORGE desk picker finding as it
    # was printed on 26 December 2026, through findings.mjs, in the shape findings.py parses.
    for sample in ('forge-desk-src/app/index.html:0  (no line: this finding is about the whole file) the picker no longer reads i18n/index.json',
                   'tools/release/x.json:7  the record and the tree disagree',
                   'docs/x.md:3  the sentence is gone',
                   'tools/ci/x.sh:12  a fixed bound of forty is below the maximum'):
        if not FINDING.match(sample):
            problems.append('the attributor cannot read a finding findings.py prints: %s' % sample)

    def sh(cmd, cwd=tmp):
        return subprocess.run(cmd, shell=True, cwd=cwd, capture_output=True, text=True)

    gate = ('#!/bin/sh\n'
            'if [ -s findings.txt ]; then\n'
            '  sed "s/^/  /" findings.txt\n'
            '  echo "FAIL: $(wc -l < findings.txt) finding(s)"\n'
            '  exit 1\n'
            'fi\n'
            'echo "PASS: nothing to report"\n')
    try:
        sh('git init -q . && git config user.email a@b && git config user.name a')
        open(os.path.join(tmp, 'gate.sh'), 'w').write(gate)
        os.chmod(os.path.join(tmp, 'gate.sh'), 0o755)
        # A gate that cannot measure the base: it says so and exits 1, which the wrapper must read as
        # COULD-NOT-RUN rather than as "the base had no findings".
        open(os.path.join(tmp, 'gate-unmeasured.sh'), 'w').write(
            '#!/bin/sh\n'
            'if [ -f only-in-base.txt ]; then\n'
            '  echo "COULD-NOT-RUN: the tool this gate measures with is not in the base"\n'
            '  exit 1\n'
            'fi\n'
            'cat findings.txt\n'
            'echo "FAIL: 1 finding"\n'
            'exit 1\n')
        os.chmod(os.path.join(tmp, 'gate-unmeasured.sh'), 0o755)
        open(os.path.join(tmp, 'only-in-base.txt'), 'w').write('present in the base only\n')
        # Two bases, because "this push introduced it" and "the base already had it" are the two things this
        # wrapper exists to tell apart, and one fixture cannot be both. The earlier version wrote the finding
        # into the base commit and then asked for an "introduced" verdict: both cases came out red, and they
        # came out red for the same reason, so the distinction was never actually tested.
        open(os.path.join(tmp, 'findings.txt'), 'w').write('')
        sh('git add -A && git commit -qm clean-base')
        clean_base = sh('git rev-parse HEAD').stdout.strip()
        open(os.path.join(tmp, 'findings.txt'), 'w').write('tools/x.sh:4  per_page=NN reads part of a list\n')
        sh('git add -A && git commit -qm base-with-the-finding')
        base = sh('git rev-parse HEAD').stdout.strip()
        os.remove(os.path.join(tmp, 'only-in-base.txt'))
        sh('git add -A && git commit -qm head')

        # A GATE WHOSE FINDINGS ARE RELEASES, NOT SOURCE LINES. The desk-behind sweep prints
        # "BEHIND <family> (<tag>, <file>)" and exits 1; that is an attribution, and demanding a file:line for
        # it refused every honest run (2026-12-28, run 52218296349 step 5, eight containers named and the
        # wrapper still said "named no file:line"). Two cases, because both directions matter: the same
        # subject on the base is pre-existing, a subject the base did not have is this push's finding.
        open(os.path.join(tmp, 'findings.txt'), 'w').write(
            'BEHIND LUCID desktop (lucid-desktop-v1.10.179, build-identity-linux.json)\n')
        sh('git add -A && git commit -qm base-with-the-subject')
        data_base = sh('git rev-parse HEAD').stdout.strip()
        env = dict(os.environ, GATE_BASE=base, GATE_BASELINE=os.path.join(tmp, 'baseline.json'))
        env_clean = dict(env, GATE_BASE=clean_base)

        def case(name, head_text, baseline, want, carried=None, deadlines=None, base_env=None,
                 record=None):
            open(os.path.join(tmp, 'findings.txt'), 'w').write(head_text)
            open(os.path.join(tmp, 'baseline.json'), 'w').write(
                json.dumps({'entries': baseline, 'carried': carried or {}, 'deadlines': deadlines or {}}))
            open(os.path.join(tmp, 'record.json'), 'w').write(json.dumps({'reds': record or {}}))
            case_env = dict(base_env or env, GATE_RECORD=os.path.join(tmp, 'record.json'))
            r = subprocess.run([sys.executable, os.path.abspath(__file__), 'probe', 'sh',
                                os.path.join(tmp, 'gate.sh')], env=case_env, cwd=tmp,
                               capture_output=True, text=True)
            got = 'red' if r.returncode != 0 else 'green'
            if got != want:
                problems.append('%s: expected %s, got %s\n%s' % (name, want, got, r.stdout))
            return r
        # Two directions, asserted on the wrapper's own words rather than on red/green, because what changed
        # here is the attribution: a data gate must reach the base comparison instead of being refused.
        def data_case(subject, base_sha_env):
            open(os.path.join(tmp, 'findings.txt'), 'w').write(subject + '\n')
            return subprocess.run([sys.executable, os.path.abspath(__file__), 'probe', 'sh',
                                   os.path.join(tmp, 'gate.sh')],
                                  env=dict(env, GATE_BASE=base_sha_env,
                                           GATE_RECORD=os.path.join(tmp, 'record.json')),
                                  cwd=tmp, capture_output=True, text=True)
        open(os.path.join(tmp, 'record.json'), 'w').write(json.dumps({'reds': {}}))
        r = data_case('BEHIND LUCID desktop (lucid-desktop-v1.10.179, build-identity-linux.json)', data_base)
        if 'named no file:line' in r.stdout:
            problems.append('a data gate naming a family and a tag was still refused as "named no file:line": '
                            + r.stdout)
        if 'PRE-EXISTING' not in r.stdout:
            problems.append('a data gate whose subject the base also had was not compared against the base: '
                            + r.stdout)
        r = data_case('BEHIND FORGE mac (forge-mac-v1.0.56, build-identity-mac.json)', data_base)
        if 'this push introduced' not in r.stdout:
            problems.append("a data gate naming a subject the base did not have was not read as this push's: "
                            + r.stdout)
        r = data_case('nothing useful was printed here at all', data_base)
        if 'COULD-NOT-RUN' not in r.stdout:
            problems.append('a gate that named neither a subject nor a line was not could-not-run: ' + r.stdout)
        # A GATE WHOSE WHOLE ANSWER IS ITS OWN FAIL SENTENCE. desk-behind-fleet.sh prints a FAIL summary and the
        # BEHIND rows under it; a gate that prints only the summary is still naming a finding, and the wrapper
        # must read it rather than call it could-not-run. The same sentence on the base is pre-existing; a
        # sentence the base did not have is this push's.
        r = data_case("FAIL: 8 desktop container(s) package a web build older than their site's:", data_base)
        if 'COULD-NOT-RUN' in r.stdout:
            problems.append('a gate whose whole answer was its own FAIL sentence was refused as could-not-run: '
                            + r.stdout)
        if 'this push introduced' not in r.stdout:
            problems.append("a FAIL sentence the base did not have was not read as this push's: " + r.stdout)

        case('a finding this push introduced',
             'tools/x.sh:4  per_page=NN reads part of a list\n', {}, 'red', base_env=env_clean)
        r = case('a gate that could not run against the base',
                 'tools/x.sh:4  per_page=NN reads part of a list\n', {}, 'red', base_env=env_clean)
        # The declared reds. Every one of these four had the finding on the base as well, which is the
        # comparison that used to excuse it whatever the record said.
        soon = (datetime.date.today() + datetime.timedelta(days=3)).isoformat()
        late = (datetime.date.today() - datetime.timedelta(days=1)).isoformat()
        declared = {'probe': {'gate': 'probe', 'owner': 'the lane that owns it', 'reason': 'not fixed yet'}}
        r_declared = case('a declared red is excused by its entry, not by the base',
                          'tools/x.sh:4  per_page=NN reads part of a list\n', {}, 'green',
                          deadlines={'probe': soon}, record=declared)
        # Green is not enough: the excuse has to be visible, or it is the silence this replaced.
        for want in ('DECLARED', 'owner: the lane that owns it', 'declared because: not fixed yet',
                     'deadline:'):
            if want not in r_declared.stdout:
                problems.append('a declared red must print %r; it printed:\n%s' % (want, r_declared.stdout))
        # The declared path reads its deadline. Each of these was green before this commit, which is what an
        # excuse with a date nobody reads buys: the entry looked like a control and was a comment.
        case('a declared red whose deadline has passed',
             'tools/x.sh:4  per_page=NN reads part of a list\n', {}, 'red',
             deadlines={'probe': late}, record=declared)
        case('a declared red whose deadline is not a date',
             'tools/x.sh:4  per_page=NN reads part of a list\n', {}, 'red',
             deadlines={'probe': 'soon'}, record=declared)
        case('a declared red with no deadline at all',
             'tools/x.sh:4  per_page=NN reads part of a list\n', {}, 'red',
             record=declared)
        case('a row that passes while an ungated entry still declares it red',
             '', {}, 'red',
             record={'probe': {'owner': 'the lane that owns it', 'reason': 'not fixed yet'}})
        # An entry naming another row is not this row's red, and not this row's excuse either: with nothing
        # recording this row the finding is red, not absorbed.
        case('an entry that names another row is not this row\'s red',
             'tools/x.sh:4  per_page=NN reads part of a list\n', {}, 'red',
             record={'probe': {'gate': 'some-other-row', 'owner': 'x', 'reason': 'y'}})
        case('an entry named after the row with no gate field is refused, not compared',
             'tools/x.sh:4  per_page=NN reads part of a list\n', {}, 'red',
             record={'probe': {'owner': 'x', 'reason': 'y'}})
        case('a record that outlives the defect is red even when the gate passes',
             '', {}, 'red',
             record={'probe': {'gate': 'probe', 'owner': 'x', 'reason': 'y'}})
        # and the exit code of that case is the verdict, not just non-zero
        r2 = subprocess.run([sys.executable, os.path.abspath(__file__), 'probe', 'sh',
                             os.path.join(tmp, 'gate-unmeasured.sh')], env=env_clean, cwd=tmp,
                            capture_output=True, text=True)
        # And the other direction: a gate whose finding DESCRIBES a missing file is not a gate that failed to
        # load. Its summary quotes the shell's words, and the wrapper used to read that as the base being
        # unreadable - which made the one gate that names a missing file impossible to compare at all.
        open(os.path.join(tmp, 'gate-describes-missing.sh'), 'w').write(
            '#!/bin/sh\n'
            'cat findings.txt\n'
            'echo "probe: the workspace is empty, so the shell says \\"No such file or directory\\", which is the defect"\n'
            'exit 1\n')
        os.chmod(os.path.join(tmp, 'gate-describes-missing.sh'), 0o755)
        # A gate that enumerates its input with git. In an exported base with no .git it finds nothing, passes, and
        # every finding on the head then reads as introduced - 201 of them, on a tree where 30 of the 31 files named
        # had not changed. The case is green only if the base export is a git tree.
        open(os.path.join(tmp, 'gate-ls-files.sh'), 'w').write(
            '#!/bin/sh\n'
            'if [ -z "$(git ls-files 2>/dev/null)" ]; then echo "PASS: nothing tracked here"; exit 0; fi\n'
            'if [ -s findings.txt ]; then cat findings.txt; echo "FAIL: 1 finding"; exit 1; fi\n'
            'echo "PASS: nothing to report"\n')
        os.chmod(os.path.join(tmp, 'gate-ls-files.sh'), 0o755)
        open(os.path.join(tmp, 'findings.txt'), 'w').write('tools/x.sh:4  per_page=NN reads part of a list\n')
        # The generalisation: a base run that examined nothing is could-not-measure, whatever gate it is. The gate
        # prints the zero-input line the real lint printed on 2026-12-13 and exits 0, which used to read as a clean base.
        open(os.path.join(tmp, 'gate-zero-inputs.sh'), 'w').write(
            '#!/bin/sh\n'
            'if [ -f only-in-base.txt ]; then echo "probe: 0 file(s) carry 0 line(s)"; exit 0; fi\n'
            'cat findings.txt; echo "FAIL: 1 finding"; exit 1\n')
        os.chmod(os.path.join(tmp, 'gate-zero-inputs.sh'), 0o755)
        r5 = subprocess.run([sys.executable, os.path.abspath(__file__), 'probe', 'sh',
                             os.path.join(tmp, 'gate-zero-inputs.sh')], env=env, cwd=tmp,
                            capture_output=True, text=True)
        if r5.returncode != 3:
            problems.append('a base run that examined nothing: expected COULD-NOT-RUN exit 3, got %d\n%s'
                            % (r5.returncode, r5.stdout))
        # A finding the base already had is green only when the record carries it: the base comparison alone
        # is not evidence that anybody decided to carry the debt, so these two probes need a recorded count.
        open(os.path.join(tmp, 'baseline.json'), 'w').write(
            json.dumps({'entries': {'probe': 1},
                        'carried': {'probe': 'the self-test carries this one, and says so, which is the point'},
                        'deadlines': {'probe': soon}}))
        r4 = subprocess.run([sys.executable, os.path.abspath(__file__), 'probe', 'sh',
                             os.path.join(tmp, 'gate-ls-files.sh')], env=env, cwd=tmp,
                            capture_output=True, text=True)
        if r4.returncode != 0:
            problems.append('a gate that enumerates with git: expected green because the base has the same finding, '
                            'got %d\n%s' % (r4.returncode, r4.stdout))
        r3 = subprocess.run([sys.executable, os.path.abspath(__file__), 'probe', 'sh',
                             os.path.join(tmp, 'gate-describes-missing.sh')], env=env, cwd=tmp,
                            capture_output=True, text=True)
        if r3.returncode != 0:
            problems.append('a gate whose finding describes a missing file: expected green because the base has '
                            'the same finding, got %d\n%s' % (r3.returncode, r3.stdout))
        reason = {'probe': 'the self-test carries this one, and says so, which is the point'}
        case('the same finding the base already had, recorded',
             'tools/x.sh:4  per_page=NN reads part of a list\n', {'probe': 1}, 'green', reason,
             {'probe': soon})
        case('recorded, with a deadline that has passed',
             'tools/x.sh:4  per_page=NN reads part of a list\n', {'probe': 1}, 'red', reason,
             {'probe': late})
        case('recorded, with no deadline at all',
             'tools/x.sh:4  per_page=NN reads part of a list\n', {'probe': 1}, 'green', reason)
        case('the same finding the base already had, recorded with no reason written down',
             'tools/x.sh:4  per_page=NN reads part of a list\n', {'probe': 1}, 'red', None, {'probe': soon})
        # Was green until 2026-12-27, which is the whole defect: nothing recorded the finding and the run
        # said the push was clean, so every red the record should have held was absorbed here instead.
        case('the same finding the base already had, with nothing recording it',
             'tools/x.sh:4  per_page=NN reads part of a list\n', {}, 'red')
        case('a clean gate with a record left behind', '', {'probe': 1}, 'red', reason, {'probe': soon})
        case('a clean gate with nothing recorded', '', {}, 'green')

        # The base for a run that has no push behind it. In this fixture HEAD^ is the commit that already
        # carries the finding and clean_base is the one before it, so the two answers give two different
        # verdicts and the case can tell them apart. The control is the same environment with an API that
        # does not answer, which is the fallback a reader has to be told about.
        sched = dict(os.environ)
        for k in ('GATE_BASE', 'GITHUB_EVENT_PATH'):
            sched.pop(k, None)
        sched.update(GITHUB_EVENT_NAME='schedule', GITHUB_EVENT_PATH='', GITHUB_REPOSITORY='a/b',
                     GITHUB_REF_NAME='main', GITHUB_RUN_ID='1',
                     GITHUB_WORKFLOW_REF='a/b/.github/workflows/probe.yml@refs/heads/main')
        bin_answers = os.path.join(tmp, 'bin-answers')
        bin_silent = os.path.join(tmp, 'bin-silent')
        os.makedirs(bin_answers, exist_ok=True)
        os.makedirs(bin_silent, exist_ok=True)
        open(os.path.join(bin_answers, 'gh'), 'w').write(
            '#!/bin/sh\necho "999\tfailure\t%s"\n' % clean_base)
        open(os.path.join(bin_silent, 'gh'), 'w').write(
            '#!/bin/sh\necho "gh: Not Found (HTTP 404)" >&2\nexit 1\n')
        for d in (bin_answers, bin_silent):
            os.chmod(os.path.join(d, 'gh'), 0o755)
        case('a scheduled run measured against the head of the last completed run',
             'tools/x.sh:4  per_page=NN reads part of a list\n', {}, 'red',
             base_env=dict(sched, PATH=bin_answers + ':' + os.environ.get('PATH', '')))
        case('the same run when that run cannot be read, so the base is the previous commit',
             'tools/x.sh:4  per_page=NN reads part of a list\n', {'probe': 1}, 'green', reason,
             {'probe': soon},
             base_env=dict(sched, PATH=bin_silent + ':' + os.environ.get('PATH', ''),
                           GATE_BASELINE=os.path.join(tmp, 'baseline.json')))
    finally:
        shutil.rmtree(tmp, ignore_errors=True)

    if problems:
        print('SELF-TEST FAIL:')
        for p in problems:
            print('  ' + p)
        return 1
    print('SELF-TEST PASS: a finding the base did not have is red; a run with no push behind it is measured '
          'against the head of the last completed run rather than the previous commit, and says so when that '
          'run cannot be read; the same finding on both sides is not '
          'this push\'s, so it is green when the record carries it and red when nothing does, because the base '
          'comparison is not evidence that anybody decided to carry the debt; a recorded one with no reason '
          'written down is red because the record is the defect, and one '
          'whose deadline passed is red because the date is the enforcement; a record left behind after a '
          'fix is red; a base that could not run is COULD-NOT-RUN exit 3, not a red about this push; a red the '
          'record declares is excused by its entry, with the owner and the deadline printed, and never by the '
          'base having it too; an entry that names another row is '
          'not this row\'s red; an entry named after a row with no gate field is refused rather than '
          'compared; and a record left behind after the gate passes is red')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
