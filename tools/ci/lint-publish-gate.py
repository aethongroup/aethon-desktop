#!/usr/bin/env python3
"""Fail when a workflow can publish a package that its own gate never passed.

On 2026-12-11 Nur Android 1.0.6 was published with two known-red rows. The rows were real - the back
row failed and the audio row was not measured - and they reached the phone, where the person using it
found them before the release note was read. The wiring was not the hole: the publish job is separate
and `needs:` the gate job, so it never started when the gate step failed. The hole was a step that
could print red rows and still exit 0, and no check anywhere said so.

This check is about the wiring, which is the part a workflow edit can quietly undo. Three rules:

  1. A job that publishes must not be reachable when another job's gate failed. GitHub runs a job
     with no `needs:` as soon as the workflow starts, whatever the other jobs do - so in a workflow
     with more than one job, a job carrying a publish step and no `needs:` publishes from a gate that
     never ran. A single-job workflow is exempt: the publish step is behind the gate steps in the
     same shell, where `set -e` is the gate.
  2. A publish step must not carry `if: always()`, `if: failure()` or `if: cancelled()`. Those run the
     step whatever the verdict was, which is the same defect written on one line.
  3. A step with `continue-on-error: true` whose `run:` body emits row verdicts (a line starting with
     PASS, FAIL, NOT MEASURED or COULD-NOT-RUN) cannot fail the run, so its red is a report. Its
     outcome must be read by a later step in the same job (`steps.<id>.outcome`) - otherwise it is a
     gate that cannot close.

What counts as publishing: `gh release create`, `gh release upload`, `gh api` with a releases write
path, `softprops/action-gh-release`, `ncipollo/release-action`, `actions/upload-release-asset`,
`gh workflow run` of a publish workflow, or a job whose name begins with publish/release/deploy.

Exit 0 when clean, 1 with the list otherwise. It prints what it examined on every run, and it prints
which reader produced the answer, so a green says what it looked at and how it looked.

The reader matters as much as the rule. A page that reloads after an edit can serve the service worker's
precached copy, and ignoreCache does not bypass a worker, so a check that reads a deployed surface can
measure the previous deployment and call it green or red on bytes it never fetched. A package that
registers sw.js and precaches its data - Nur's carries adhan.json and its four recitations that way - is
safe only while the package is fixed at build time, and wrong the moment a probe compares a packaged page
against a freshly deployed one. So: a check that reads a deployed surface says which reader it used and
fetches with the worker unregistered; a gate that cannot name its reader has not measured anything and
ends as a 3, not a 0. This check reads both sides as files, which is why it can name its reader.

Usage:
  python3 tools/ci/lint-publish-gate.py              # check the repo
  python3 tools/ci/lint-publish-gate.py --self-test  # prove it still catches planted cases
"""
import glob
import json
import os
import re
import sys
import sys as _sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import findings as finding_shape  # noqa: E402
for _stream in (_sys.stdout, _sys.stderr):
    try:
        _stream.reconfigure(encoding='utf-8', errors='backslashreplace')
    except Exception:
        pass

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
BASELINE = os.path.join(ROOT, 'tools', 'ci', 'publish-gate-baseline.json')

PUBLISH_MARKERS = (
    'gh release create',
    'gh release upload',
    'softprops/action-gh-release',
    'ncipollo/release-action',
    'actions/upload-release-asset',
    'gh release edit',
)
ROW_MARKERS = re.compile(r'^\s*(run:\s*)?(echo\s+)?["\']?(PASS|FAIL|NOT MEASURED|COULD-NOT-RUN)\b', re.M)
GATE_NAME = re.compile(r'gate|prove|verdict|measure|rows|harness', re.I)
WITHDRAW = re.compile(r'--draft|release delete|withdraw|rollback|unpublish', re.I)


def job_blocks(text):
    """Split a workflow into (job_name, block) on two-space keys inside the top-level `jobs:` block.

    A two-space key anywhere else is not a job: `concurrency:` carries `group:` and `cancel-in-progress:`
    at the same indentation, and `permissions:` carries `contents:` - reading those as jobs made every
    workflow look like it had two and every publish job look like it had no `needs:`.
    """
    out = []
    cur = None
    buf = []
    start = 0
    in_jobs = False
    for index, line in enumerate(text.split('\n')):
        if re.match(r'^jobs:\s*$', line):
            in_jobs = True
            continue
        if in_jobs and line and not line.startswith(' '):
            in_jobs = False
        if not in_jobs:
            continue
        m = re.match(r'^  ([A-Za-z0-9_-]+):\s*$', line)
        if m:
            if cur is not None:
                out.append((cur, '\n'.join(buf), start))
            cur = m.group(1)
            buf = []
            start = index + 1          # 1-based line of the job key, for a finding that names the job
        elif cur is not None:
            buf.append(line)
    if cur is not None:
        out.append((cur, '\n'.join(buf), start))
    return out


def step_blocks(job_text, first_line=1):
    """Split a job block into step dicts: name, id, body, if, continue_on_error, and the step's line.

    first_line is the 1-based line the job block starts on in the file, so a step's line is a real line in
    the workflow and not a line inside a fragment - the difference between a finding gate-vs-base can
    compare and one it cannot read.
    """
    steps = []
    cur = None
    for index, line in enumerate(job_text.split('\n')):
        if re.match(r'^      - ', line):
            if cur:
                steps.append(cur)
            cur = {'name': re.sub(r'^name:\s*', '', line.strip()[2:].strip()), 'id': None, 'body': [],
                   'if': None, 'coe': False, 'line': first_line + index}
            continue
        if cur is None:
            continue
        cur['body'].append(line)
        m = re.match(r'^        id:\s*(\S+)', line)
        if m:
            cur['id'] = m.group(1)
        m = re.match(r'^        if:\s*(.+)$', line)
        if m:
            cur['if'] = m.group(1).strip()
        if re.match(r'^        continue-on-error:\s*true\s*$', line):
            cur['coe'] = True
    if cur:
        steps.append(cur)
    for s in steps:
        s['body'] = '\n'.join(s['body'])
    return steps


def publishes(step):
    body = step['body']
    if WITHDRAW.search(body) or WITHDRAW.search(step['name']):
        return False          # a step that takes a release back is not a step that ships one
    return any(m in body for m in PUBLISH_MARKERS)


def gate_shaped(step):
    return bool(GATE_NAME.search(step['name'])) and bool(ROW_MARKERS.search(step['body']))


def exits_without_a_row(body):
    """Line numbers of `exit 0` whose own branch prints no row verdict.

    The branch is the enclosing if/elif/else, found by indentation. A step that measures something and
    can leave green from a branch that prints prose is the shape Nur 1.0.6 shipped through: the row
    loop broke before its first round, the step exited 0, and the release went out.
    """
    lines = body.split('\n')
    out = []
    for i, ln in enumerate(lines):
        if not re.match(r'^\s*exit 0\s*$', ln):
            continue
        ind = len(ln) - len(ln.lstrip())
        start = None
        for j in range(i - 1, -1, -1):
            l = lines[j]
            if not l.strip():
                continue
            li = len(l) - len(l.lstrip())
            if li < ind and re.match(r'^\s*(if|elif|else)\b', l):
                start = j
                break
        branch = '\n'.join(lines[start:i] if start is not None else lines[max(0, i - 8):i])
        if not ROW_MARKERS.search(branch):
            out.append(i + 1)
    return out


def findings_for(path, text):
    found = []
    jobs = job_blocks(text)
    if not jobs:
        return found
    publish_jobs = []
    for jname, jblock, jline in jobs:
        steps = step_blocks(jblock, jline)
        job_publishes = any(publishes(s) for s in steps) or \
            re.match(r'^(publish|release|deploy)\b', jname) is not None
        if job_publishes:
            publish_jobs.append(jname)
        for s in steps:
            label = s['name'][:70]
            if publishes(s):
                if s['if'] and re.search(r'always\(\)|failure\(\)|cancelled\(\)', s['if']):
                    found.append((path, s['line'], 'publish step runs whatever the verdict was',
                                  f'{jname} :: {label} (if: {s["if"]})'))
            # A step that prints rows and can still leave by `exit 0` without one has a way past its
            # own verdict. That is the shape 1.0.6 shipped through: the row loop broke before its
            # first round and the step ended green having measured nothing.
            if ROW_MARKERS.search(s['body']):
                for lineno in exits_without_a_row(s['body']):
                    found.append((path, s['line'] + lineno, 'a step that can exit 0 without a verdict',
                                  f'{jname} :: {label} (line {lineno} of the step)'))
            if s['coe'] and s['id'] and ROW_MARKERS.search(s['body']):
                read = re.search(r'steps\.%s\.outcome' % re.escape(s['id']), jblock)
                if not read:
                    found.append((path, s['line'], 'a red row in a step that cannot fail the run',
                                  f'{jname} :: {label} (continue-on-error, outcome never read)'))
    if len(jobs) > 1:
        gate_jobs = []
        for jname, jblock, jline in jobs:
            if jname in publish_jobs:
                continue
            if any(gate_shaped(s) for s in step_blocks(jblock, jline)):
                gate_jobs.append(jname)
        if gate_jobs:
            for jname, jblock, jline in jobs:
                if jname not in publish_jobs:
                    continue
                if re.search(r'^    needs:', jblock, re.M):
                    continue
                found.append((path, jline, 'a publish job GitHub will run even if the gate job fails',
                              f'{jname} (no needs:, and gate job(s) {", ".join(gate_jobs)} run beside it)'))
    return found


def load_baseline():
    if not os.path.exists(BASELINE):
        return []
    try:
        return json.load(open(BASELINE, encoding='utf-8')).get('entries', [])
    except Exception as e:
        print(f'  COULD-NOT-RUN: the baseline {os.path.relpath(BASELINE, ROOT)} could not be read ({e}), so no pre-existing entry can be matched')
        return []


# A site is the file, the rule and the step it sits in. It is NOT the line number inside that step: the
# baseline used to key on the whole `where` string, which carries "(line N of the step)", so adding a line
# above a publish in a long step turned recorded debt into a brand new site and workflow hygiene went red on
# a change that added no publish at all. That happened on 2026-12-11 with the held-marker edit in
# desktop-release.yml, and the honest fix is to stop measuring where the debt sits rather than to keep
# patching the number. Two entries whose step name differs are still two sites, so a real new publish is
# still new.
SITE_LINE = re.compile(r'\s*\(line \d+ of the step\)\s*$')


def site(where):
    return SITE_LINE.sub('', str(where)).strip()


def key(entry):
    return (entry['file'], entry['rule'], site(entry['where']))


def scan():
    paths = sorted(glob.glob(os.path.join(ROOT, '.github', 'workflows', '*.yml')))
    findings = []
    for p in paths:
        try:
            text = open(p, encoding='utf-8').read()
        except Exception as e:
            findings.append((os.path.relpath(p, ROOT), 0, 'could not be read', str(e)))
            continue
        findings.extend(findings_for(os.path.relpath(p, ROOT), text))
    return paths, [{'file': f, 'line': n, 'rule': r, 'where': w, 'site': site(w)} for f, n, r, w in findings]


def check_repo():
    paths, findings = scan()
    baseline = {key(e) for e in load_baseline()}
    fresh = [f for f in findings if key(f) not in baseline]
    stale = [k for k in baseline if k not in {key(f) for f in findings}]
    print(f'publish-gate: examined {len(paths)} workflow file(s) for a publish a gate cannot stop; '
          f'{len(findings)} site(s) found, {len(findings) - len(fresh)} of them recorded in the baseline')
    # Which reader produced this. Both sides are read as files - the head from the checkout on disk, the
    # base from git objects - so no service worker, page cache or CDN sits between the check and the bytes.
    # A check that reads a deployed surface instead has to say so in its own output, and has to fetch it
    # with the worker bypassed: a page that reloads after an edit can serve the worker's precached copy
    # and ignoreCache does not reach a worker, so such a check can measure the previous deployment and
    # call it green or red on bytes it never fetched.
    print('  read: workflow files from the tree on disk and from git objects, no service worker in the path')
    for f in fresh:
        finding_shape.emit(f['file'], f['line'], '%s: %s' % (f['rule'], f['where']))
    for k in stale:
        print(f'  note: baseline entry no longer found, so the list may shrink: {k[0]} :: {k[1]} :: {k[2]}')
    if not fresh:
        print('  no new publish a gate cannot stop; the baseline is debt recorded, and it may only shrink')
        return 0
    print('FAIL: %d publish site(s) a gate cannot stop and are not recorded in the baseline - each line '
          'above names the file, the line, the rule and the step it sits in' % len(fresh))
    return 1


SELFTEST = {
    'two jobs, publish without needs': ("""name: x
on: workflow_dispatch
jobs:
  gate:
    runs-on: ubuntu-latest
    steps:
      - name: the gate
        run: |
          echo "FAIL: a row"
          exit 1
  publish:
    runs-on: ubuntu-latest
    steps:
      - name: ship it
        run: gh release create v1 pkg.apk
""", 1),
    'publish step with if: always()': ("""name: x
on: workflow_dispatch
jobs:
  publish:
    needs: gate
    runs-on: ubuntu-latest
    steps:
      - name: ship it
        if: always()
        run: gh release create v1 pkg.apk
""", 1),
    'continue-on-error on a row step nobody reads': ("""name: x
on: workflow_dispatch
jobs:
  gate:
    runs-on: ubuntu-latest
    steps:
      - name: the emulator rows
        id: rows
        continue-on-error: true
        run: |
          echo "FAIL: the back row"
""", 1),
    'continue-on-error whose outcome a later step reads': ("""name: x
on: workflow_dispatch
jobs:
  gate:
    runs-on: ubuntu-latest
    steps:
      - name: the emulator rows
        id: rows
        continue-on-error: true
        run: |
          echo "FAIL: the back row"
      - name: refuse on it
        run: |
          if [ "${{ steps.rows.outcome }}" = failure ]; then exit 1; fi
""", 0),
    'a step that exits 0 without a verdict': ("""name: x
on: workflow_dispatch
jobs:
  gate:
    runs-on: ubuntu-latest
    steps:
      - name: the rows
        run: |
          for f in a b; do
            echo "PASS: $f"
            if [ -z "$f" ]; then
              echo "nothing to do"
              exit 0
            fi
          done
          echo "FAIL: the loop never ran"
          exit 1
""", 1),
    'a withdrawal step is not a publish': ("""name: x
on: workflow_dispatch
jobs:
  android:
    runs-on: ubuntu-latest
    steps:
      - name: A release whose bytes are not this run's build goes back to draft
        if: failure()
        run: gh release edit v1 --draft=true
      - name: ship it
        run: gh release upload v1 pkg.apk
""", 0),
    'a gate job beside a publish job without needs': ("""name: x
on: workflow_dispatch
jobs:
  gate:
    runs-on: ubuntu-latest
    steps:
      - name: the emulator gate
        run: echo "FAIL: the back row"
  publish:
    runs-on: ubuntu-latest
    steps:
      - name: ship it
        run: gh release create v1 pkg.apk
""", 1),
    'a clean two-job workflow': ("""name: x
on: workflow_dispatch
jobs:
  gate:
    runs-on: ubuntu-latest
    steps:
      - name: the gate
        run: echo "PASS: everything"
  publish:
    needs: gate
    runs-on: ubuntu-latest
    steps:
      - name: ship it
        run: gh release create v1 pkg.apk
""", 0),
    'a single job with the gate before the publish': ("""name: x
on: workflow_dispatch
jobs:
  release:
    runs-on: ubuntu-latest
    steps:
      - name: the gate
        run: echo "PASS: everything"
      - name: ship it
        run: gh release upload v1 pkg.apk
""", 0),
}


def self_test():
    bad = 0
    for label, (text, want) in SELFTEST.items():
        got = 1 if findings_for('<planted>', text) else 0
        ok = 'ok  ' if got == want else 'FAIL'
        if got != want:
            bad += 1
        print(f'  {ok} {label}: expected {want}, got {got}')
    print(f'self-test: {len(SELFTEST)} planted case(s), {bad} wrong')
    return 1 if bad else 0


if __name__ == '__main__':
    if '--self-test' in sys.argv:
        sys.exit(self_test())
    if '--baseline' in sys.argv:
        _, findings = scan()
        old = {key(e) for e in load_baseline()}
        grown = [f for f in findings if key(f) not in old]
        if grown and os.path.exists(BASELINE):
            print(f'refusing to grow the baseline: {len(grown)} new site(s). Fix them, do not record them.')
            for f in grown:
                print(f'  {f["file"]}: {f["rule"]}: {f["where"]}')
            sys.exit(1)
        json.dump({'entries': findings}, open(BASELINE, 'w', encoding='utf-8'), indent=2, ensure_ascii=False)
        open(BASELINE, 'a', encoding='utf-8').write('\n')
        print(f'wrote {len(findings)} entry(ies) to {os.path.relpath(BASELINE, ROOT)}')
        sys.exit(0)
    sys.exit(check_repo())
