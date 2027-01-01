#!/usr/bin/env python3
"""Every `gh release create` names the commit its tag goes on.

Measured 2026-12-30: 164 of the `gh release create` sites in workflows that are not retired named no --target.
Measured 2027-01-01: 145 do, after the twelve live draft creates were fixed; the rest is the baseline below. Without it gh tags the repository's default branch HEAD at the moment it
runs - not the commit the job checked out and built. That is the shape that produced nur-android-v1.0.12: the
tree was built from 4053139f9, the tag landed on 4858d7233, and the provenance step then refused a release whose
bytes and tag named two different facts. It is also why the 1.0.21 leftover tag could not be moved: a create
attaches to a tag that already exists.

The rule this file enforces is the narrow half of the parent's rule - a tag is written by whoever creates the
release, so a create must say which commit it means. The other half (a publisher takes the commit from the build
record rather than from its own idea of it) is per-lane: nur-android names github.sha, which is the commit its
own build record carries, and nur-publish-from-build names BUILD_SHA, the build run's commit. Both are right.

A baseline, because 145 is a real debt and a red that names 145 sites is a red nobody fixes. The list may
only shrink: a site that is fixed must leave the file, and a new site without --target is a finding.

  tools/ci/lint-release-create-target.py                # check
  tools/ci/lint-release-create-target.py --write-baseline
  tools/ci/lint-release-create-target.py --self-test
"""
import glob
import json
import re
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
BASELINE = os.path.join(HERE, 'release-create-target-baseline.json')


def sites(paths):
    out = []
    seen = {}
    for path in paths:
        lines = open(path, encoding='utf-8').read().split('\n')
        for i, line in enumerate(lines):
            stripped = line.strip()
            if stripped.startswith('#'):
                continue
            # THE COMMAND, NOT A SENTENCE ABOUT THE COMMAND. This matched any line containing the words, so
            # prism-build-mac's own annotation - ann "gh release create failed for $REL_TAG (exit $cr)" - read as a
            # site without a target, and the only ways out were to add a line to a baseline that may only shrink or
            # to stop the annotation naming what failed. A line that OPENS with ann, echo or printf is prose about
            # something; every other shape stays a site, including "if ! gh release view ...; then gh release
            # create", "GH_TOKEN=x gh release create" and "cr_out=$(gh release create" - a rule that required the
            # command to start the line lost nineteen real sites when it was tried.
            if 'gh release create' not in line:
                continue
            # THE EXEMPTION IS PER COMMAND, NOT PER LINE. "echo packaging; gh release create "$T" --draft" opens
            # with prose and creates a release, and a line-level rule read that as prose and left the create
            # unmeasured - the shape somebody writes when they add a progress line to a script that already worked.
            # So the line is split into the commands it runs, and only a segment that OPENS with ann, echo or printf
            # is prose. A create after a semicolon, after && or in a substitution is still a create.
            segments = re.split(r';|&&|\|\||\|', stripped)
            creates = [seg.strip() for seg in segments if 'gh release create' in seg]
            if not creates or all(re.match(r'^(ann|echo|printf)\s', seg) for seg in creates):
                continue
            # THE COMMAND, NOT THE NEXT FOUR LINES. The first version looked at a window of four lines, so a
            # create with no target that happened to sit above one with a target read as having one - its own
            # self-test caught it. The command is the line plus any continuation lines it opens.
            window = line
            k = i
            while window.rstrip().endswith('\\') and k + 1 < len(lines):
                k += 1
                window += '\n' + lines[k]
            if '--target' in window:
                continue
            # THE KEY IS THE COMMAND, NOT ITS LINE NUMBER. Measured 2026-12-30 on main fbb0bb3: three workflows
            # gained a line above a create and the lint called the site both STALE (its old number) and NEW (its
            # new number) - the same create, unchanged, reported twice and the gate red on a correct tree. A line
            # number is a coordinate in a file that moves; the command is the site. Whitespace is collapsed so a
            # re-indent is not a new site, and an ordinal keeps two identical creates in one file apart.
            cmd = ' '.join(window.split())[:160]
            key = '%s: %s' % (os.path.relpath(path, ROOT), cmd)
            seen[key] = seen.get(key, 0) + 1
            if seen[key] > 1:
                key += ' #%d' % seen[key]
            out.append(key)
    return out


RETIRED = os.path.join(HERE, 'retired-workflows.json')


def publishable_on_its_own(relpath):
    """True when this workflow can run without a person dispatching it.

    THE DEBT LIST WAS WRITTEN WHEN MISSING A TARGET WAS HARMLESS. Since 2027-01-01 tools/release/provenance-step.sh
    refuses an object whose target is not a commit the run publishes, so every baseline entry is a publish step
    that will refuse. That is fine for a retired one-off nobody dispatches and it is a future red run for anything
    with a push, a schedule, a pull_request or a workflow_run trigger. A record that outlives the reason it was
    made is the shape this repository keeps paying for, so the exemption is checked against the trigger.
    """
    import re
    path = os.path.join(ROOT, relpath)
    if not os.path.exists(path):
        return False
    try:
        text = open(path, encoding='utf-8').read()
    except OSError:
        return True
    m = re.search(r'^on:\n(.*?)(?=^\S)', text, re.S | re.M)
    block = m.group(1) if m else ''
    if re.search(r'^\s*(push|pull_request|pull_request_target|schedule|repository_dispatch|workflow_run|release):',
                 block, re.M):
        return True
    # An inline trigger list, "on: [push, workflow_dispatch]".
    first = text.split('\n', 1)[0] if text else ''
    if re.search(r'^on:\s*\[', text, re.M) and 'workflow_dispatch' not in first:
        return True
    return False

def workflow_files():
    return sorted(glob.glob(os.path.join(ROOT, '.github/workflows/*.yml'))
                  + glob.glob(os.path.join(ROOT, '.github/actions/*/action.yml')))


def main(argv):
    if '--self-test' in argv:
        return self_test()
    found = sites(workflow_files())
    if '--write-baseline' in argv:
        json.dump(sorted(found), open(BASELINE, 'w', encoding='utf-8'), indent=1)
        print('wrote %d site(s) to %s' % (len(found), os.path.relpath(BASELINE, ROOT)))
        return 0
    known = set(json.load(open(BASELINE, encoding='utf-8'))) if os.path.exists(BASELINE) else set()
    new = [f for f in found if f not in known]
    gone = sorted(known - set(found))
    for f in gone:
        print('STALE: %s is in the baseline and now names --target - remove the line, because that list may '
              'only shrink' % f)
    for f in new:
        print('%s: gh release create without --target, so the tag lands on the default branch HEAD rather '
              'than the commit this job built' % f)
    # A BASELINE LINE THAT CAN PUBLISH ON ITS OWN IS NOT DEBT, IT IS A RED RUN SCHEDULED FOR LATER.
    live = []
    for f in sorted(known & set(found)):
        rel = f.split(': ', 1)[0]
        if publishable_on_its_own(rel):
            live.append(f)
    for f in live:
        print('LIVE: %s is carried as recorded debt, but its workflow has a trigger that runs it without a '
              'person dispatching it - since provenance refuses an object that is not this build\'s, this site '
              'is a publish step that will refuse. Give it --target, or retire the workflow, and take the line '
              'out of the baseline' % f)
    print('%d site(s) without --target, %d known, %d new, %d stale, %d live'
          % (len(found), len(known & set(found)), len(new), len(gone), len(live)))
    if live:
        print('FAIL: %d baseline line(s) name no target and belong to a workflow that can publish on its own'
              % len(live))
        return 1
    if new or gone:
        print('FAIL: %d new site(s) name no target and %d baseline line(s) are stale' % (len(new), len(gone)))
        return 1
    print('PASS: no release is created without naming the commit its tag goes on, beyond the recorded debt')
    return 0


def self_test():
    import tempfile
    work = tempfile.mkdtemp()
    bad = os.path.join(work, 'bad.yml')
    open(bad, 'w', encoding='utf-8').write(
        'jobs:\n  a:\n    steps:\n      - run: |\n'
        '          gh release create v1 out/* --repo x/y\n'
        '          gh release create v2 out/* --repo x/y --target "$SHA"\n'
        '          gh release create v3 out/* --repo x/y \\\n            --target "$SHA"\n'
        '          # gh release create v4 out/*\n')
    got = sites([bad])
    fails = 0
    if len(got) != 1:
        print('self-test FAILED: expected exactly one finding, got %r' % got)
        fails += 1
    elif 'gh release create v1' not in got[0]:
        print('self-test FAILED: the finding does not name the command: %r' % got)
        fails += 1
    # A LINE INSERTED ABOVE A CREATE MUST NOT TURN ONE SITE INTO A STALE ONE AND A NEW ONE. That is what the
    # line-number key did on main fbb0bb3, and it made the gate red on a tree that had changed nothing.
    work2 = tempfile.mkdtemp()
    moved = os.path.join(work2, 'bad.yml')
    open(moved, 'w', encoding='utf-8').write(
        'jobs:\n  a:\n    steps:\n      # a new comment line above\n      - run: |\n'
        '          gh release create v1 out/* --repo x/y\n'
        '          gh release create v2 out/* --repo x/y --target "$SHA"\n'
        '          gh release create v3 out/* --repo x/y \\\n            --target "$SHA"\n'
        '          # gh release create v4 out/*\n')
    # The two fixtures live in different temp directories, so the file part differs by construction: the claim is
    # about the COMMAND, which is what the key carries after the path.
    if [k.split(': ', 1)[1] for k in sites([moved])] != [k.split(': ', 1)[1] for k in got]:
        print('self-test FAILED: a create that moved down a line reads as another site: %r vs %r'
              % (sites([moved]), got))
        fails += 1
    # A COMPOUND LINE: the first command is prose and a later one creates a release. A line-level prose exemption
    # read this as prose and lost the create; the exemption is per command.
    work3 = tempfile.mkdtemp()
    compound = os.path.join(work3, 'compound.yml')
    open(compound, 'w', encoding='utf-8').write(
        'jobs:\n  a:\n    steps:\n      - run: |\n'
        '          echo packaging; gh release create v9 out/* --repo x/y\n'
        '          ann "gh release create failed for v8"; gh release create v8 out/* --repo x/y\n'
        '          ann "gh release create failed for $T (exit $cr)" "$(lastline "$out")"\n'
        '          echo " gh release create v7 out/* --repo x/y"\n')
    got3 = sites([compound])
    if len(got3) != 2:
        print('self-test FAILED: a prose command followed by a create must still be found (wanted 2, got %r)' % got3)
        fails += 1
    elif not any('v9' in k for k in got3) or not any('v8' in k for k in got3):
        print('self-test FAILED: the compound findings do not name the creates: %r' % got3)
        fails += 1
    if fails:
        return 1
    print('SELF-TEST PASS: a create with no target is found, one with a target on the same line or the next '
          'is not, a commented-out create is ignored, a create that moves down a line is the same site, and a '
          'create after a prose command on the same line is still a create')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
