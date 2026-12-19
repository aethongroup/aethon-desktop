"""A workflow file's name must not carry a version number.

Why: the CORTEX family grew cortex-apk-511, -512, -5121, -5150 and cortex-desk-511, -512, -578, -579, -581,
-583-linux, one file per cut, each copied from the last. Nobody could tell from the names which of them were
redundant - and four of them turned out to be the only place a device gate ran, so deleting them by name would
have taken the gate with them. The version in the filename is what makes a copy look like a new workflow.

The rule: a file named for a version is refused. The files that already exist are listed in
tools/ci/workflow-filename-baseline.txt and are not re-reported; they are being retired product by product.
A new one fails. A baseline entry for a file that no longer exists is reported as stale, so the list shrinks
when the retirement lands instead of aging into a permanent exemption.

Usage:
  lint-workflow-filenames.py [--self-test] [FILE...]
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WORKFLOWS = os.path.join(ROOT, '.github', 'workflows')
BASELINE = os.path.join(ROOT, 'tools', 'ci', 'workflow-filename-baseline.txt')

# A version in a name: a trailing -<two or more digits>, or a dotted number anywhere (-v1.0.145, -5.15.0).
# cortex-360-probe.yml is NOT a version: the number is not at the end and it names a viewport width.
# forge-desktop2.yml and android-icons-1.yml ARE: the trailing number is the only thing that distinguishes them
# from the lane they were copied out of.
VERSIONED = re.compile(r'-\d+\.ya?ml$|-\d+\.\d+|[a-z]\d+\.ya?ml$')


def offenders(names):
    return sorted(n for n in names if VERSIONED.search(n))


def baseline():
    if not os.path.exists(BASELINE):
        return set()
    return {l.strip() for l in open(BASELINE, encoding='utf-8') if l.strip() and not l.startswith('#')}


def self_test():
    ok = True
    caught = offenders(['cortex-apk-5150.yml', 'prism-apk-1035.yml', 'forge-desktop2.yml'])
    if caught != ['cortex-apk-5150.yml', 'forge-desktop2.yml', 'prism-apk-1035.yml']:
        print('SELF-TEST FAIL: the plant was not caught. Got %r' % (caught,))
        ok = False
    else:
        print('PASS self-test: a workflow named for the version it cuts is caught, by its own name')
    clean = offenders(['cortex-android-build.yml', 'cortex-360-probe.yml', 'cortex-desk-publish.yml'])
    if clean:
        print('SELF-TEST FAIL: files that carry no version were reported: %r' % (clean,))
        ok = False
    else:
        print('PASS self-test: a durable lane and a viewport probe are left alone')
    return 0 if ok else 1


def main(argv):
    if '--self-test' in argv:
        return self_test()
    names = [a for a in argv if not a.startswith('-')]
    if not names:
        try:
            names = sorted(os.listdir(WORKFLOWS))
        except OSError as e:
            print('COULD-NOT-RUN: %s could not be listed (%s), so no name was checked' % (WORKFLOWS, e))
            return 3
        names = [n for n in names if n.endswith(('.yml', '.yaml'))]
    known = baseline()
    found = offenders(names)
    new = [n for n in found if n not in known]
    for n in new:
        print('FAIL .github/workflows/%s: the file name carries a version number - a per-cut workflow copied '
              'from the last one is how a family grows eleven files nobody can tell apart. Name it for what '
              'it does, or add the case to the durable lane.' % n)
    if new:
        print('FAIL: %d workflow file(s) named for a version, not in the baseline' % len(new))
        return 1
    stale = sorted(known - set(names))
    if stale:
        print('NOTE: %d baseline entr(ies) name a file that no longer exists - remove them so the list '
              'shrinks with the retirement: %s' % (len(stale), ', '.join(stale[:8])))
    print('PASS: no workflow file is named for a version outside the baseline (%d checked, %d baselined)'
          % (len(names), len(found)))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
