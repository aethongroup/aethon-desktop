#!/usr/bin/env python3
"""Every sweep step that can go red says why on the run page, not only in its log.

Measured 2026-12-30 on the hygiene full run 52639774754: of 33 failing jobs, 31 carried no annotation beyond
the runner's own "Process completed with exit code N", two said why, and none could not be read once the site
lane's own job-list bug was fixed. A page where a lint that fired and an instrument that could not run look
identical reads as one shared cause, and the person reading it has a count and nothing to act on. The sentence
existed in every one of those steps - each lint prints its finding - one click into a log a receipt does not
link.

The rule: a `run:` step in the sweep workflow must either call tools/ci/gate-step.sh (which prints an ::error
titled with the step's own name and the body's last sentence, and passes the exit code through) or carry an
::error of its own. Anything else is refused by name and line.

Blind spots, written down so silence means something:
- A step with `shell: pwsh` is counted and named as out of scope, not refused: the wrapper is bash, and
  rewriting twenty PowerShell bodies is its own change rather than a line in this one.
- A `uses:` step is not a `run:` step and is not looked at.
- This reads the workflow's text, not the shell: a body that calls the wrapper and then swallows its exit is
  not caught here. The wrapper's own fixture covers the exit code it returns.
"""
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
SWEEP = os.path.join(ROOT, '.github/workflows/workflow-hygiene.yml')
WRAPPER = 'tools/ci/gate-step.sh'


def steps(path):
    """[(line_no, name, body_text, shell)] for every `run:` step in the file.

    THE STEP IS READ AS A WHOLE, not from the `run:` line forward: `shell:` is written above `run:` as often as
    below it, and a reader that only looks one way reports a PowerShell body as bash and then demands an
    annotation from a wrapper that cannot run it.
    """
    lines = open(path, encoding='utf-8').read().split('\n')
    # split into steps at the 6-space "- " that begins one
    starts = [i for i, l in enumerate(lines) if re.match(r'^      - ', l)]
    out = []
    for n, s0 in enumerate(starts):
        s1 = starts[n + 1] if n + 1 < len(starts) else len(lines)
        block = lines[s0:s1]
        name = None
        shell = 'bash'
        for l in block:
            m = re.match(r'^      - name:\s*(.+?)\s*$', l)
            if m:
                name = m.group(1).strip('\'"')
            ms = re.match(r'^\s+shell:\s*(\S+)', l)
            if ms:
                shell = ms.group(1)
        for k, l in enumerate(block):
            m2 = re.match(r'^(?:      - |        )run:\s*(.*)$', l)
            if not m2:
                continue
            rest = m2.group(1).strip()
            line_no = s0 + k + 1
            if rest in ('|', '>', '|-', '>-', '|+', '>+'):
                body = []
                j = k + 1
                while j < len(block) and (block[j].strip() == '' or block[j].startswith(' ' * 10)):
                    body.append(block[j])
                    j += 1
                text = '\n'.join(body)
            else:
                text = rest
            out.append((line_no, name or '(unnamed step at line %d)' % line_no, text, shell))
            break
    return out


def check(path):
    findings, counted = [], {'bash': 0, 'pwsh': 0, 'ok': 0}
    for line_no, name, text, shell in steps(path):
        if shell != 'bash':
            counted['pwsh'] += 1
            continue
        counted['bash'] += 1
        if WRAPPER in text or '::error' in text:
            counted['ok'] += 1
            continue
        findings.append('%s:%d: %s - this step can go red with no annotation, so the run page shows an exit '
                        'code and no sentence. Call %s, or emit an ::error of its own'
                        % (os.path.relpath(path, ROOT), line_no, name, WRAPPER))
    return findings, counted


def main(argv):
    if '--self-test' in argv:
        return self_test()
    if not os.path.exists(SWEEP):
        print('COULD-NOT-RUN: %s is not in this tree, so whether its steps annotate was not measured' % SWEEP)
        return 3
    findings, counted = check(SWEEP)
    print('sweep steps: %d bash step(s), %d of them annotated, %d step(s) with another shell counted and not '
          'refused' % (counted['bash'], counted['ok'], counted['pwsh']))
    for f in findings:
        print(f)
    if findings:
        print('FAIL: %d step(s) in the sweep can go red without saying why' % len(findings))
        return 1
    print('PASS: every bash step in the sweep annotates its own reason')
    return 0


def self_test():
    import tempfile
    work = tempfile.mkdtemp()
    bad = os.path.join(work, 'workflow-hygiene.yml')
    open(bad, 'w', encoding='utf-8').write(
        'jobs:\n'
        '  a:\n'
        '    steps:\n'
        '      - name: A wrapped step\n'
        '        run: |\n'
        "          bash tools/ci/gate-step.sh 'A wrapped step' python3 tools/ci/x.py\n"
        '      - name: A step that annotates itself\n'
        '        run: |\n'
        '          echo "::error::FAIL: it named its own reason"\n'
        '          exit 1\n'
        '      - name: A bare step\n'
        '        run: python3 tools/ci/y.py\n'
        '      - name: A bare pwsh step\n'
        '        shell: pwsh\n'
        '        run: Write-Output hi\n')
    findings, counted = check(bad)
    fails = 0
    if len(findings) != 1:
        print('self-test FAILED: expected exactly one finding, got %d: %s' % (len(findings), findings))
        fails += 1
    elif 'A bare step' not in findings[0]:
        print('self-test FAILED: the finding does not name the bare step: %s' % findings[0])
        fails += 1
    if counted['pwsh'] != 1:
        print('self-test FAILED: the pwsh step was not counted as out of scope (%r)' % (counted,))
        fails += 1
    if counted['ok'] != 2:
        print('self-test FAILED: the two annotated steps were not read as annotated (%r)' % (counted,))
        fails += 1
    if fails:
        return 1
    print('SELF-TEST PASS: a wrapped step and a self-annotating step are accepted, a bare bash step is refused '
          'by name, and a bare pwsh step is counted and named rather than refused')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
