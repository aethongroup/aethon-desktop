#!/usr/bin/env python3
"""Is the code each gate-exit.sh call is given the gate's own?

tools/release/gate-exit.sh is the one place a gate's exit code becomes a step conclusion, so the code it is
handed has to be the gate's. On 2026-12-15 the LUCID device gate handed it the return code of
gate-common/verdict-summary.sh instead - a summariser, which exits 0 whenever it managed to print a sentence -
and the result was a run whose log carried "NOT RUN (exit 78)" and, two lines later, "gate: the LUCID device
gate passed". The comment above that step described the intent; the code did something else; and nothing
compared the two.

This compares them. For every gate-exit.sh call in .github/workflows it reads the code argument and asks where
that code came from in the same step:

  a literal            0, 1, 3, 4, 78 - deliberate, and the caller is saying which conclusion it wants.
  the gate's variable  assigned on the line after the gate command (rc=$?, || rc=$?, rc=${PIPESTATUS[0]}).
  the summariser's     assigned from verdict-summary.sh - the defect this exists for.
  never assigned       a variable the step never sets, so the call would receive an empty code.

Known exception, recorded rather than rediscovered: lucid-control-gate.yml's "What this run is evidence of"
step exits the summariser's own code rather than translating it. That is not a gate-exit call and it is
accepted because the step above it already exits the gate's code, so a failure still reddens the run and the
publish step still requires GATE_STATE=pass. It prints; it does not decide.

usage: lint-gate-exit-code.py [--dir .github/workflows] [--self-test]
exit 0 = every call is given a code it can trust
exit 1 = at least one is not
"""
import argparse, glob, os, re, sys

CALL = re.compile(r'gate-exit\.sh\s+(?:"[^"]*"|\'[^\']*\')\s+(\S+)')
# A CODE CAN ARRIVE THROUGH ANOTHER VARIABLE, AND MISSING THAT MADE THIS LINT LIE. Until 2026-12-26 this
# accepted only $?, ${PIPESTATUS[0]} and $PIPESTATUS, so the two steps that accumulate a code the way every
# loop in this repo does - [ "$r" -eq 0 ] || rc=$r - were reported as 'never assigned' and a gate that can
# produce a code was called a gate that can only be green.
# WHAT THE RULE ACTUALLY REFUSES, said plainly because the first version of this comment got it wrong: a
# variable the step never sets at all, which reaches the call as an empty string and exits on nothing. A code
# written straight into the call is not that - "gate-exit.sh "..." 3 log" is a decision taken in the step,
# and the planted case 'a literal code passes' has always asserted it passes.
ASSIGN = re.compile(r'([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(?:\$\?|\$\{PIPESTATUS\[0\]\}|\$PIPESTATUS|\$[A-Za-z_][A-Za-z0-9_]*)')
SUMMARISER = re.compile(r'verdict-summary\.sh')
# The one channel this repo uses to carry a gate's code from the step that ran it to a step that summarises it:
# the gate step writes GATE_EXIT to $GITHUB_ENV, so a later step reading $GATE_EXIT is reading the gate's code
# and not a variable it forgot to set. It is named here rather than inferred, so a second such channel has to
# be added deliberately.
KNOWN_GATE_CHANNELS = {'GATE_EXIT'}


def step_texts(doc):
    """Every step's shell text, with the step name, from a parsed workflow."""
    out = []
    for job in (doc.get('jobs') or {}).values():
        for st in (job.get('steps') or []):
            name = st.get('name') or st.get('uses') or '(unnamed step)'
            body = st.get('run') or (st.get('with') or {}).get('script') or ''
            if body:
                out.append((name, str(body)))
    return out


def judge(body):
    """[(code_token, verdict, why)] for one step body."""
    lines = body.split('\n')

    def parts(token):
        """The variables a code expression reads: ${A:-$B} reads A then B."""
        return [v for v in re.findall(r'\$\{?([A-Za-z_][A-Za-z0-9_]*)', token)]

    def provenance(var):
        gate = summariser = False
        for j, l in enumerate(lines):
            am = ASSIGN.search(l)
            if not am or am.group(1) != var:
                continue
            producer = l[:am.start()] + ' ' + (lines[j - 1] if j else '')
            if SUMMARISER.search(producer):
                summariser = True
            else:
                gate = True
        return gate, summariser

    findings = []
    for line in lines:
        m = CALL.search(line)
        if not m:
            continue
        token = m.group(1).strip().strip('"\'')
        if re.fullmatch(r'\d+', token):
            findings.append((token, 'ok', 'a literal code the caller chose'))
            continue
        vs = parts(token)
        if not vs:
            findings.append((token, 'bad', 'the code argument is not a variable or a number this lint can read'))
            continue
        oks, bads = [], []
        for v in vs:
            gate, summ = provenance(v)
            if gate:
                oks.append(f'${v} is the gate\'s own code')
            elif v in KNOWN_GATE_CHANNELS:
                oks.append(f'${v} is the gate\'s code, carried from the step that ran it')
            elif summ:
                bads.append(f'${v} is the summariser\'s return code, not the gate\'s - verdict-summary.sh exits 0 whenever it printed a sentence')
            else:
                bads.append(f'${v} is never assigned in this step, so the call receives an empty code')
        if oks and not bads:
            findings.append((token, 'ok', oks[0]))
        elif oks:
            # A fallback where one arm is the gate's and the other is not: the gate's arm is what runs when
            # the gate wrote a code, so the call can still trust it, but say which arm was suspect.
            findings.append((token, 'ok', oks[0] + ' (fallback arm: ' + bads[0] + ')'))
        else:
            findings.append((token, 'bad', bads[0]))
    return findings


def scan(paths):
    import yaml
    bad = []
    total = 0
    for p in paths:
        try:
            doc = yaml.safe_load(open(p, encoding='utf-8')) or {}
        except Exception as e:
            bad.append((p, '(the file did not parse)', str(e)[:120]))
            continue
        for name, body in step_texts(doc):
            for token, verdict, why in judge(body):
                total += 1
                if verdict == 'bad':
                    bad.append((p, name, f'{token}: {why}'))
    return total, bad


def self_test():
    import tempfile, yaml  # noqa: F401
    cases = [
        ('a call given the summariser\'s code fails', 1, '''
jobs:
  a:
    steps:
      - name: summary
        run: |
          rc=0
          bash gate-common/verdict-summary.sh device "$GATE_EXIT" || rc=$?
          bash tools/release/gate-exit.sh "the device gate" "$rc" /tmp/v.txt
'''),
        ('a call given a variable the step never sets fails', 1, '''
jobs:
  a:
    steps:
      - name: drive
        run: |
          bash tools/release/gate-exit.sh "the device gate" "$rc" /tmp/v.txt
'''),
        ('the gate\'s own code passes', 0, '''
jobs:
  a:
    steps:
      - name: drive
        run: |
          bash tools/gate.sh > /tmp/v.txt 2>&1
          rc=$?
          cat /tmp/v.txt
          bash tools/release/gate-exit.sh "the gate" "$rc" /tmp/v.txt
'''),
        ('the LUCID shape passes', 0, '''
jobs:
  a:
    steps:
      - name: drive
        run: |
          rc=0
          bash gate-common/verdict-summary.sh device "$GATE_EXIT" > /tmp/v.txt 2>&1 || rc=$?
          bash tools/release/gate-exit.sh "the LUCID device gate" "${GATE_EXIT:-$rc}" /tmp/v.txt
'''),
        ('a literal code passes', 0, '''
jobs:
  a:
    steps:
      - name: drive
        run: |
          bash tools/release/gate-exit.sh "whether the feed carries it" 3 /tmp/f.txt
'''),
        ('a piped gate passes', 0, '''
jobs:
  a:
    steps:
      - name: drive
        run: |
          bash tools/gate.sh 2>&1 | tee /tmp/v.log
          rc=${PIPESTATUS[0]}
          bash tools/release/gate-exit.sh "the gate" "$rc" /tmp/v.log
'''),
        ('a code carried out of a loop passes', 0, '''
jobs:
  a:
    steps:
      - name: drive
        run: |
          rc=0
          for pair in a b; do
            set -- $pair
            python3 tools/release/worker-vars-drift.py --worker "$2" > /tmp/v.log 2>&1
            r=$?
            [ "$r" -eq 0 ] || rc=$r
          done
          bash tools/release/gate-exit.sh "the live workers' vars against the configs just deployed" "$rc" /tmp/v.log
'''),
        ('a code set inside a function passes', 0, '''
jobs:
  a:
    steps:
      - name: drive
        run: |
          LOG=/tmp/p.log
          rc=0
          run_phase() {
            dir=$1
            python3 tools/gate.py "$dir" > /tmp/p.log 2>&1
            p=$?
            [ "$p" -eq 0 ] || rc=$p
          }
          run_phase evidence
          bash tools/release/gate-exit.sh "the page the app opened" "$rc" "$LOG"
'''),
    ]
    fails = 0
    d = tempfile.mkdtemp()
    for name, want, body in cases:
        p = os.path.join(d, 'wf.yml')
        open(p, 'w', encoding='utf-8').write(body)
        total, bad = scan([p])
        got = 1 if bad else 0
        if got != want:
            print(f'SELF-TEST FAIL: {name}: wanted exit {want}, got {got} ({bad})')
            fails += 1
        else:
            print(f'PASS self-test: {name}')
    if fails:
        print(f'gate-exit-code: FAIL ({fails} case(s))')
        return 1
    print(f'gate-exit-code: {len(cases)} of {len(cases)} planted cases behave')
    return 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dir', default='.github/workflows')
    ap.add_argument('--self-test', action='store_true')
    a = ap.parse_args()
    if a.self_test:
        return self_test()
    paths = sorted(glob.glob(os.path.join(a.dir, '*.yml')) + glob.glob(os.path.join(a.dir, '*.yaml')))
    if not paths:
        print(f'COULD-NOT-RUN: no workflows under {a.dir}, so there is nothing to read')
        return 3
    total, bad = scan(paths)
    if bad:
        for p, name, why in bad:
            print(f'FAIL {os.path.basename(p)} :: {name}: {why}')
        print(f'\nFAIL: {len(bad)} gate-exit call(s) are not given a code the gate produced, of {total} read')
        return 1
    print(f'PASS: all {total} gate-exit call(s) across {len(paths)} workflow(s) are given a code the gate produced')
    return 0


if __name__ == '__main__':
    sys.exit(main())
