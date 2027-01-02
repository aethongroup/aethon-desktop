#!/usr/bin/env python3
"""A reusable workflow's inputs are a contract, and neither side can see the other.

WHY THIS EXISTS. Measured 2027-01-02: chain run 53296298867 completed startup_failure with ZERO jobs, because
release-chain.yml passed `payload` to cortex-desk-584.yml and that workflow's workflow_call contract declared only
expected_app_md5 and publish. GitHub does not warn about an undeclared input and does not skip it: it kills the whole
run at startup and creates no jobs at all, so the run page says "startup_failure" and every lane reads it as "the
press did nothing". The reverse is the same failure with the same silence - a required input the caller never passes.

Both files are individually valid YAML and each is right about itself. The defect lives between them, which is the one
place no other check looks.

WHAT IT MEASURES, in both directions, for every `uses: ./.github/workflows/<file>` in this repository:
  - a name the caller passes that the callee does not declare;
  - a callee input that is REQUIRED (required: true and no default) that the caller never passes.
It reads declarations, not behaviour: it cannot see whether a value is the right one, only whether the contract has a
slot for it. That limit is stated here rather than left to be discovered.

  python3 tools/ci/lint-reusable-call-contracts.py            # the tree
  python3 tools/ci/lint-reusable-call-contracts.py --self-test
Exit: 0 every call matches its callee's contract; 1 a mismatch; 3 the tree could not be read.
"""
import os
import sys

try:
    import yaml
except ImportError:  # pragma: no cover - the runner image has it
    print('COULD-NOT-RUN: PyYAML is not installed, so no contract was read')
    sys.exit(3)

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
WF = os.path.join(ROOT, '.github', 'workflows')


def triggers(doc):
    """The workflow's trigger map, whichever way YAML spelled `on`."""
    for key in (True, 'on'):
        if key in doc:
            return doc[key] or {}
    return {}


def call_inputs(doc):
    """{name: required} for the workflow_call contract, or None when the file is not reusable."""
    t = triggers(doc)
    if not isinstance(t, dict) or 'workflow_call' not in t:
        return None
    # A BARE `workflow_call:` PARSES AS None AND IS STILL A DECLARATION. Measured 2027-01-02 on this repository's own
    # hygiene-checks.yml: it carries `workflow_call:` with no inputs, so `t.get('workflow_call') is None` read it as
    # "not a reusable workflow" and the lint accused a correct caller. The key's presence is the declaration; its
    # value is only the inputs.
    call = t.get('workflow_call') or {}
    inputs = (call or {}).get('inputs') or {}
    out = {}
    for name, spec in inputs.items():
        spec = spec or {}
        out[str(name)] = bool(spec.get('required')) and ('default' not in spec)
    return out


def callers(doc):
    """[(job name, callee path, {passed input names})] for every local reusable-workflow call."""
    out = []
    for job, spec in (doc.get('jobs') or {}).items():
        spec = spec or {}
        uses = spec.get('uses')
        if not isinstance(uses, str) or not uses.startswith('./.github/workflows/'):
            continue
        passed = set((spec.get('with') or {}).keys())
        out.append((str(job), uses[len('./.github/workflows/'):], passed))
    return out


def check(root):
    """[(caller file, job, callee, message)] for every contract mismatch under root's workflows."""
    wf = os.path.join(root, '.github', 'workflows')
    findings = []
    if not os.path.isdir(wf):
        return None
    loaded = {}
    for name in sorted(os.listdir(wf)):
        if not name.endswith(('.yml', '.yaml')):
            continue
        try:
            loaded[name] = yaml.safe_load(open(os.path.join(wf, name), encoding='utf-8')) or {}
        except Exception as e:  # noqa: BLE001 - an unreadable workflow is a finding, not a skip
            findings.append((name, '-', '-', 'could not be parsed as YAML (%s), so its contracts were not read' % e))
    for name, doc in loaded.items():
        for job, callee, passed in callers(doc):
            if callee not in loaded:
                findings.append((name, job, callee, 'calls %s, which is not in this repository' % callee))
                continue
            declared = call_inputs(loaded[callee])
            if declared is None:
                findings.append((name, job, callee,
                                 'calls %s as a reusable workflow, and that file declares no workflow_call trigger - '
                                 'GitHub refuses the run at startup' % callee))
                continue
            for extra in sorted(passed - set(declared)):
                findings.append((name, job, callee,
                                 'passes "%s", which %s does not declare in workflow_call.inputs - GitHub kills the '
                                 'whole run at startup with startup_failure and creates no jobs' % (extra, callee)))
            for missing in sorted(n for n, req in declared.items() if req and n not in passed):
                findings.append((name, job, callee,
                                 'never passes "%s", which %s declares required - the run fails at startup with the '
                                 'same silence' % (missing, callee)))
    return findings


def self_test():
    import tempfile
    fails = []

    def ok(cond, what, detail=''):
        if not cond:
            fails.append(what + ((' - ' + detail) if detail else ''))

    def tree(callee_inputs, caller_with, caller_uses='./.github/workflows/callee.yml'):
        root = tempfile.mkdtemp()
        wf = os.path.join(root, '.github', 'workflows')
        os.makedirs(wf)
        callee = {'on': {'workflow_call': {'inputs': callee_inputs}}}
        caller = {'on': {'push': None}, 'jobs': {'x': {'uses': caller_uses, 'with': caller_with}}}
        open(os.path.join(wf, 'callee.yml'), 'w').write(yaml.safe_dump(callee))
        open(os.path.join(wf, 'caller.yml'), 'w').write(yaml.safe_dump(caller))
        return root

    # THE CASE THAT SHIPPED: a caller passing a name the callee never declared.
    f = check(tree({'payload': {'type': 'string', 'default': ''}, 'publish': {'type': 'string', 'default': 'false'}}, {'publish': 'true', 'payload': 'x'}))
    ok(f == [], 'a call whose names all match is clean', str(f))
    f = check(tree({'publish': {'type': 'string', 'default': 'false'}}, {'publish': 'true', 'payload': 'x'}))
    ok(len(f) == 1 and 'payload' in f[0][3] and 'startup_failure' in f[0][3],
       'THE PLANTED CASE: a caller passing an undeclared name is refused, naming it', str(f))

    # THE OTHER DIRECTION, which fails with the same silence.
    f = check(tree({'payload': {'type': 'string', 'required': True}, 'publish': {'type': 'string', 'default': 'false'}}, {'publish': 'true'}))
    ok(len(f) == 1 and 'required' in f[0][3], 'a required input the caller never passes is refused', str(f))
    # A required input WITH a default is not required in this sense.
    f = check(tree({'payload': {'type': 'string', 'required': True, 'default': ''}}, {}))
    ok(f == [], 'a required input that carries a default is not a missing one', str(f))
    # A callee with no workflow_call trigger at all.
    root = tempfile.mkdtemp(); wf = os.path.join(root, '.github', 'workflows'); os.makedirs(wf)
    open(os.path.join(wf, 'callee.yml'), 'w').write(yaml.safe_dump({'on': {'push': None}}))
    open(os.path.join(wf, 'caller.yml'), 'w').write(yaml.safe_dump({'on': {'push': None}, 'jobs': {'x': {'uses': './.github/workflows/callee.yml'}}}))
    f = check(root)
    ok(len(f) == 1 and 'no workflow_call' in f[0][3], 'a callee that declares no workflow_call is refused', str(f))
    # A required input passed: clean.
    f = check(tree({'payload': {'type': 'string', 'required': True}}, {'payload': 'x'}))
    ok(f == [], 'a required input that is passed is clean', str(f))

    print('lint-reusable-call-contracts: %s' % ('all cases as expected' if not fails else '%d case(s) did not behave' % len(fails)))
    for x in fails:
        print('  FAIL ' + x)
    return 0 if not fails else 1


def main():
    if '--self-test' in sys.argv:
        return self_test()
    findings = check(ROOT)
    if findings is None:
        print('COULD-NOT-RUN: %s is not a directory, so no contract was read' % WF)
        return 3
    for caller, job, callee, why in findings:
        print('%s (%s -> %s): %s' % (caller, job, callee, why))
    if findings:
        print('FAIL: %d contract mismatch(es) between a caller and a reusable workflow' % len(findings))
        return 1
    print('every local reusable-workflow call matches its callee\'s declared inputs, in both directions')
    return 0


if __name__ == '__main__':
    sys.exit(main())
