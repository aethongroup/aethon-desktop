"""A step that checks the feed or the route may not un-publish the release it is checking.

Why: ORION's release-gate reverted a published release to a draft when the download route had not caught
up - so a build whose bytes were correct and downloadable was made undownloadable to satisfy a document
downstream of it. v0.5.3, v0.5.4 and v0.5.7 are all drafts with assets and no way for anyone to install
them. The feed and the route read the release; their staleness is a fact about them, not about the artifact.

The rule this enforces: a red that names the downstream thing is actionable, a draft is a silent loss.

Usage:
  lint-no-feed-revert.py [FILE...]     # default: every *.yml under .github/workflows
  lint-no-feed-revert.py --self-test
"""
import os
import re
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WORKFLOWS = os.path.join(ROOT, '.github', 'workflows')

# ANY revert is a finding unless it is named here. The first version of this lint only looked at steps whose
# NAME mentioned the feed or the route - and the step that actually caused the loss was called "What a
# person's app reads names this build, or the release goes back to draft", which says neither word. A rule
# keyed on the name would have missed the very case it was written for, so the rule is inverted: a revert is
# a finding, and the few that are allowed say here why.
ALLOWED = {
    # The updater-proof revert was here until 2026-12-19 and is deliberately not any more: the bytes are
    # fine and the build is usable, so a broken update path is a red of its own, not a reason to take the
    # download away. An un-publish is allowed only when the bytes themselves are in doubt.
    ('lucid-build-android.yml', 'not this run\'s build'):
        'the release carries bytes that are not the build this run made, which is a fact about the artifact',
    ('cortex-desk-583-linux.yml', 'bytes that were gated'):
        'the published bytes do not match the bytes the gate measured, which is a fact about the artifact',
}
REVERT = re.compile(r'gh\s+release\s+edit\b[^\n]*--draft[= ]true')


def steps(text):
    """(name, body) per workflow step, from the '- name:' line to the next one at the same indent."""
    lines = text.split('\n')
    out = []
    i = 0
    while i < len(lines):
        m = re.match(r'^(\s*)- name:\s*(.+)$', lines[i])
        if m:
            indent, name = m.group(1), m.group(2).strip()
            body = []
            j = i + 1
            while j < len(lines) and not re.match(r'^' + re.escape(indent) + r'- name:', lines[j]):
                body.append(lines[j])
                j += 1
            out.append((name, '\n'.join(body)))
            i = j
        else:
            i += 1
    return out


def scan(text, label):
    findings = []
    for name, body in steps(text):
        allowed = any(f == label and a.lower() in name.lower() for (f, a) in ALLOWED)
        if allowed:
            continue
        for line in body.split('\n'):
            if REVERT.search(line):
                findings.append('%s: step "%s" reverts a release to a draft, and is not on the allowed list - '
                                'a release whose bytes are correct stays public and the red names what has not '
                                'caught up: %s' % (label, name, line.strip()[:120]))
    return findings


def self_test():
    bad = '''jobs:
  g:
    steps:
      - name: What a person's app reads names this build, or the release goes back to draft
        run: |
          gh release edit "$TAG" --repo x --draft=true
'''
    good = '''jobs:
  g:
    steps:
      - name: The route the app reads names this build
        run: |
          echo "::error::published and stays published; the route has not caught up"
          exit 1
'''
    with tempfile.TemporaryDirectory() as d:
        badf = os.path.join(d, 'bad.yml')
        goodf = os.path.join(d, 'good.yml')
        open(badf, 'w', encoding='utf-8').write(bad)
        open(goodf, 'w', encoding='utf-8').write(good)
        caught = scan(bad, 'bad.yml')
        missed = scan(good, 'good.yml')
    ok = True
    if not caught:
        print('SELF-TEST FAIL: a step that reverts a release to a draft was not caught, so this lint '
              'cannot fail and proves nothing')
        ok = False
    else:
        print('PASS self-test: a step that reverts a release to a draft is caught - the plant is the '
              'ORION step that actually lost v0.5.3, .4 and .7, and it is caught by its line, not its name')
    if missed:
        print('SELF-TEST FAIL: a feed step that only fails and names the document was reported as a revert: %s'
              % missed)
        ok = False
    else:
        print('PASS self-test: a feed step that fails and names the document is left alone')
    return 0 if ok else 1


def main(argv):
    if '--self-test' in argv:
        return self_test()
    files = [a for a in argv if not a.startswith('-')]
    if not files:
        files = sorted(os.path.join(WORKFLOWS, f) for f in os.listdir(WORKFLOWS)
                       if f.endswith(('.yml', '.yaml')))
    findings = []
    for f in files:
        try:
            text = open(f, encoding='utf-8', errors='replace').read()
        except OSError as e:
            print('COULD-NOT-RUN: %s could not be read (%s), so whether it reverts a release from a feed '
                  'check is unknown' % (f, e))
            return 3
        findings.extend(scan(text, os.path.basename(f)))
    if findings:
        for x in findings:
            print('FAIL %s' % x)
        print('FAIL: %d step(s) un-publish a release from a check of the feed or the route' % len(findings))
        return 1
    print('PASS: no step reverts a release to a draft from a check of the feed or the route (%d file(s) read)'
          % len(files))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
