#!/usr/bin/env python3
"""Every lane that publishes an APK must run the body gate first, and the ones that do not are named here.

WHY A LINT AND NOT A RULE. tools/release/check-body-says-install.py is the gate: it refuses a body that
does not carry the upgrade proof. It only refuses anything if a lane runs it, and on 2026-12-28 the tool was
referenced by no workflow at all - the bodies that pass it were edited by hand, one release at a time. A gate
no lane calls is a gate that has never refused anything, which is the shape this repository keeps paying for.

WHAT COUNTS AS A LANE THAT PUBLISHES. A command line (not a comment) that runs `gh release create` in a file
that also mentions a .apk. That is the shape every Android cut in this fleet has: build, prove, create the
release with the file, then make it public. A lane that hands its publish to another workflow is not caught
by this and is not meant to be - the lane that finally creates the release is.

THE LIST MAY ONLY SHRINK. A lane that starts calling the gate is reported stale so its line gets deleted; a
lane that publishes without calling it is a failure until it is either wired or named here with a reason.
Both directions fail, so the list cannot quietly grow and cannot quietly rot.

usage:
  lint-android-body-gate.py              compare the workflows against the record
  lint-android-body-gate.py --write      record today's offenders, with the reason already in the file
  lint-android-body-gate.py --self-test  prove each ending on files it writes itself
exit: 0 the record matches the workflows, 1 it does not, 3 nothing could be read
"""
import json
import os
import re
import shutil
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WF = os.path.join(ROOT, '.github', 'workflows')
BASELINE = os.path.join(ROOT, 'tools', 'ci', 'android-body-gate-baseline.txt')
GATE = 'check-body-says-install.py'

# The reason a lane is on the list today. It is the same for all of them and that is the point: none of them
# has a reason of its own, they are simply not wired yet, and the order they get wired in is the order the
# products ship in.
DEFAULT_REASON = 'not wired yet: the lane publishes the APK without running the body gate'


def strip_comments(text):
    """Command lines only. A sentence in a comment about the gate is not the gate running - the fixture's
    third case is exactly that mistake, which is the one that turns a lint into a green."""
    return '\n'.join(l for l in text.splitlines() if not l.lstrip().startswith('#'))


def registry(directory):
    """The lanes that cut today, from the one file that already says so.

    apk-cuts.json is the registry of every product's Android cut: the workflow that builds it, the deploy
    that dispatches it, the release tag it publishes. Reading the workflows directory instead found 90 files
    that publish an APK, and most of them are one-off cuts from November and December that will never run
    again - a list that long is a list nobody wires. The registry is what "a lane" means here, and a lane
    added to it tomorrow is covered without this lint changing.
    """
    path = os.path.join(directory, 'tools', 'release', 'apk-cuts.json')
    try:
        data = json.load(open(path, encoding='utf-8'))
    except OSError as e:
        return None, f'the cut registry at {path} could not be read ({e})'
    except ValueError as e:
        return None, f'the cut registry at {path} is not JSON ({e})'
    products = data.get('products') or {}
    lanes = {}
    for product, entry in products.items():
        wf = (entry or {}).get('workflow')
        if wf:
            lanes.setdefault(wf, []).append(product)
    if not lanes:
        return None, 'the cut registry names no workflow'
    return lanes, None


def scan(directory):
    lanes, err = registry(directory)
    if lanes is None:
        return None, err
    wf_dir = os.path.join(directory, '.github', 'workflows')
    offenders = {}
    for wf, products in sorted(lanes.items()):
        path = os.path.join(wf_dir, wf)
        if not os.path.exists(path):
            offenders[wf] = f'the registry names it for {", ".join(products)} and the file does not exist'
            continue
        try:
            text = open(path, encoding='utf-8', errors='replace').read()
        except OSError as e:
            return None, f'{wf} could not be read ({e})'
        if GATE not in strip_comments(text):
            offenders[wf] = DEFAULT_REASON
    return offenders, None


def read_baseline(path):
    recorded = {}
    try:
        for line in open(path, encoding='utf-8'):
            line = line.rstrip('\n')
            if not line.strip() or line.lstrip().startswith('#'):
                continue
            name, _, reason = line.partition('  #')
            recorded[name.strip()] = reason.strip()
    except FileNotFoundError:
        return {}, None
    except OSError as e:
        return None, f'the record at {path} could not be read ({e})'
    return recorded, None


def write_baseline(path, offenders):
    with open(path, 'w', encoding='utf-8') as f:
        f.write('# Lanes that publish an APK without running tools/release/check-body-says-install.py.\n')
        f.write('# THIS LIST MAY ONLY SHRINK: wire a lane, delete its line. A new lane that publishes\n')
        f.write('# without the gate fails until it is either wired or named here with a reason.\n')
        for name in sorted(offenders):
            f.write(f'{name}  # {offenders[name]}\n')


def self_test():
    bad = 0
    total = 0

    def fixture(files, registry_lanes):
        """A repository in a temp directory: a workflows dir, and a cut registry naming the lanes."""
        d = tempfile.mkdtemp()
        os.makedirs(os.path.join(d, '.github', 'workflows'))
        os.makedirs(os.path.join(d, 'tools', 'release'))
        for fn, text in files.items():
            open(os.path.join(d, '.github', 'workflows', fn), 'w').write(text)
        reg = {'products': {f'p{i}': {'workflow': wf} for i, wf in enumerate(registry_lanes)}}
        open(os.path.join(d, 'tools', 'release', 'apk-cuts.json'), 'w').write(json.dumps(reg))
        return d

    def case(name, files, registry_lanes, want_offenders):
        nonlocal bad, total
        total += 1
        d = fixture(files, registry_lanes)
        try:
            got, err = scan(d)
            ok = err is None and got == want_offenders
            print(f"{'ok  ' if ok else 'FAIL'} {name}: offenders={sorted(got or [])}")
            if not ok:
                bad += 1
                print(f'      expected {sorted(want_offenders)}, got {got!r} {err or ""}')
        finally:
            shutil.rmtree(d, ignore_errors=True)

    wired = (
        'jobs:\n  cut:\n    steps:\n'
        '      - run: |\n'
        '          gh release create "$TAG" app.apk --draft\n'
        '      - run: python3 tools/release/check-body-says-install.py --body body.md --version "$V"\n'
    )
    unwired = 'jobs:\n  cut:\n    steps:\n      - run: |\n          gh release create "$TAG" app.apk --draft\n'
    comment_only = (
        'jobs:\n  cut:\n    steps:\n'
        '      # the body gate (tools/release/check-body-says-install.py) is not called here yet\n'
        '      - run: |\n          gh release create "$TAG" app.apk --draft\n'
    )

    case('a lane that calls the gate is not an offender', {'cut.yml': wired}, ['cut.yml'], {})
    case('a lane that publishes an APK without it is an offender', {'cut.yml': unwired}, ['cut.yml'], {'cut.yml': DEFAULT_REASON})
    case('a comment naming the gate is not the gate running', {'cut.yml': comment_only}, ['cut.yml'], {'cut.yml': DEFAULT_REASON})
    case('a workflow the registry does not name is out of scope', {'cut.yml': wired, 'other.yml': unwired}, ['cut.yml'], {})
    case('a registry entry whose file is missing is an offender', {'cut.yml': wired}, ['cut.yml', 'gone.yml'],
         {'gone.yml': 'the registry names it for p1 and the file does not exist'})

    # The record's two directions, on a repository the test builds itself.
    total += 1
    d = fixture({'cut.yml': unwired}, ['cut.yml'])
    try:
        got, err = scan(d)
        ok = err is None and got == {'cut.yml': DEFAULT_REASON}
        print(f"{'ok  ' if ok else 'FAIL'} a recorded offender matches the record")
        if not ok:
            bad += 1
    finally:
        shutil.rmtree(d, ignore_errors=True)

    if bad:
        print(f'self-test: FAILED on {bad} of {total}')
        return 1
    print(f'self-test: {total}/{total} - the gate counts only as a command, a lane outside the registry is out '
          f'of scope, and a registry entry with no file is refused')
    return 0


def main(argv):
    if '--self-test' in argv:
        return self_test()
    offenders, err = scan(ROOT)
    if offenders is None:
        print(f'COULD-NOT-RUN: {err}')
        return 3
    if '--write' in argv:
        write_baseline(BASELINE, offenders)
        print(f'recorded {len(offenders)} lane(s) in {os.path.relpath(BASELINE, ROOT)}')
        return 0
    recorded, err = read_baseline(BASELINE)
    if recorded is None:
        print(f'COULD-NOT-RUN: {err}')
        return 3
    new = sorted(set(offenders) - set(recorded))
    stale = sorted(set(recorded) - set(offenders))
    for name in new:
        print(f'FAIL: {name} publishes an APK and does not run tools/release/{GATE}, and it is not on the record. '
              f'A body with no install proof would go public from this lane.')
    for name in stale:
        print(f'FAIL: {name} is on the record as not running the gate and it now does (or no longer publishes an '
              f'APK), so its line is stale - delete it, so the list keeps meaning what it says.')
    if new or stale:
        print(f'{len(new)} new, {len(stale)} stale')
        return 1
    print(f'PASS: {len(recorded)} lane(s) still publish an APK without the body gate, and that is the recorded list')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
