#!/usr/bin/env python3
"""Two facts about downloads-page.yml that cost an hour to establish tonight, held as a guard.

1. A RELEASE RUN MUST NOT DEPLOY THE SITE. Measured 2026-12-22: run 51117076584, the Al-Hayat Room 1.5.79
   Android release on product branch alhayat-room-android-v1.5.79 at f4250f5, deployed the production
   download project from its own branch tree. build.json on the live host named f4250f5 - the branch point,
   which predates the /gh door transform on main - so a product release rolled the site back to a tree main
   had already moved past and undid the transform's deployment. Nothing on the release page would have
   suggested it. The deploy job's condition now carries `github.ref == 'refs/heads/main'`.

2. A RUN THAT UPLOADED AND THEN FAILED IS NOT A RUN THAT MEASURED NOTHING. The same run uploaded and then
   exited 3; the verdict job called it "the deploy of that generation: NOT MEASURED - failure" and "this run
   published no generation and read nothing back". Both false, and the live host moved while two runs denied
   it. The upload now records itself (steps.publish.outputs.uploaded, with the deployment address), and the
   verdict's PUBLISHED THEN FAILED branch reads it - BEFORE the UNMEASURED branch, which is the ordering this
   file exists to hold: a published run must not be swallowed by a sentence about not measuring.

WHAT KIND OF CHECK THIS IS, SAID PLAINLY: a structural one. It reads the workflow text and asserts the guard,
the outputs, the branch and their order. It does not simulate the shell, and it cannot prove the sentence
prints - the case that proves that is a real deploy that uploads and then fails. A structural check catches
the regression that matters (someone deleting the guard or moving the branch below UNMEASURED) at the cost of
not being a behavioural proof, and pretending otherwise is the thing this file is about.

  release-cannot-deploy.py [--file PATH]     exit 0 pass, 1 finding, 3 could-not-run
"""
import sys
from pathlib import Path


def text(path):
    try:
        return Path(path).read_text(encoding='utf-8')
    except OSError as e:
        print(f'COULD-NOT-RUN: {path} could not be read ({e}), so neither fact was checked')
        raise SystemExit(3)


def job_block(wf, name):
    """The lines of one job, from its `  <name>:` to the next job at the same indent."""
    lines = wf.split('\n')
    try:
        start = lines.index(f'  {name}:')
    except ValueError:
        return None
    out = [lines[start]]
    for line in lines[start + 1:]:
        if line.startswith('  ') and not line.startswith('    ') and line.strip().endswith(':'):
            break
        out.append(line)
    return '\n'.join(out)


def main(argv):
    path = argv[argv.index('--file') + 1] if '--file' in argv else '.github/workflows/downloads-page.yml'
    wf = text(path)
    findings = []

    deploy = job_block(wf, 'deploy')
    if deploy is None:
        print('COULD-NOT-RUN: no deploy job in the file, so nothing here applies')
        return 3
    if "github.ref == 'refs/heads/main'" not in deploy:
        findings.append('the deploy job has no main-branch guard, so a release run on a product branch can deploy the site from a tree main has moved past')
    for out in ('uploaded:', 'deployment:'):
        if out not in deploy:
            findings.append(f'the deploy job publishes no `{out}` output, so the verdict cannot tell "did not run" from "ran and then failed"')

    verdict = job_block(wf, 'verdict') or wf
    marker = 'PUBLISHED THEN FAILED'
    if marker not in verdict:
        findings.append('the verdict has no PUBLISHED THEN FAILED branch, so a run that uploaded and then failed is reported as not measured')
    if 'needs.deploy.outputs.uploaded' not in verdict:
        findings.append('the PUBLISHED THEN FAILED branch does not read the deploy job\'s uploaded output, so it cannot know whether anything was published')
    if marker in verdict and 'UNMEASURED: a job failed' in verdict:
        if verdict.index(marker) > verdict.index('UNMEASURED: a job failed'):
            findings.append('the PUBLISHED THEN FAILED branch sits BELOW the UNMEASURED branch, so a run that published is swallowed by a sentence about not measuring')

    for f in findings:
        print('FAIL: ' + f)
    if findings:
        print(f'{len(findings)} finding(s)')
        return 1
    print('ok: only a run on main deploys the site, and a run that uploaded and then failed is reported as published, naming its deployment')
    return 0


def self_test():
    """The case that makes this check real: the file as it was before tonight's fix must go red.

    A structural check that passes on the fixed file proves nothing on its own - it could be asserting
    something that was always there. So the plant is the OLD workflow, with the guard and the branch
    removed, and the case fails unless the check finds them missing.
    """
    import subprocess
    import tempfile
    here = Path(__file__).resolve().parents[2]
    real = here / '.github' / 'workflows' / 'downloads-page.yml'
    if not real.exists():
        print('COULD-NOT-RUN: downloads-page.yml is not in this tree')
        return 3
    wf = real.read_text(encoding='utf-8')
    broken = wf.replace("github.ref == 'refs/heads/main' && ", '')
    broken = broken.replace('PUBLISHED THEN FAILED', 'published')
    if broken == wf:
        print('FAIL: the plant changed nothing, so this self-test is not testing the guard')
        return 1
    with tempfile.NamedTemporaryFile('w', suffix='.yml', delete=False) as fh:
        fh.write(broken)
        planted = fh.name
    ok_real = main(['--file', str(real)])
    ok_plant = main(['--file', planted])
    if ok_real != 0:
        print('FAIL: the real workflow does not pass this check, so the guard it holds is not in place')
        return 1
    if ok_plant == 0:
        print('FAIL: a workflow with the main-branch guard and the PUBLISHED THEN FAILED branch removed still passed')
        return 1
    print('self-test: 2/2 - the real file passes, and the same file with the guard and the branch removed goes red')
    return 0


if __name__ == '__main__':
    if '--self-test' in sys.argv:
        sys.exit(self_test())
    sys.exit(main(sys.argv[1:]))
