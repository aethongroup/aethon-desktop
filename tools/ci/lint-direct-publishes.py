#!/usr/bin/env python3
"""The lanes that make a release public themselves, recorded, and a check that the list has not moved.

Why this exists. tools/release/publish-platforms.sh is the one place that decides whether a release may
become public: it reads the platforms a tag family builds for, reads what the release actually carries, and
publishes only when every one is there or when the release's own platform set names exactly what is missing.
A lane that runs `gh release edit --draft=false` itself is a lane that gate cannot protect - it publishes
whatever its own leg happened to attach, which is how lucid-desktop-v1.10.66 was public with mac and windows
and no linux for 29 minutes.

The list is the point. Converting every lane is a sweep; keeping the list from rotting is a check. A lane
added tomorrow that publishes directly shows up here as an unrecorded line, and a lane converted tomorrow
shows up as a stale record - both fail, so neither can happen quietly.

What counts as publishing directly: a COMMAND line in a workflow that runs `gh release edit` with
`--draft=false`. A mention in a comment is a sentence about publishing, not a publish, and this reads the
command rather than the text - the mistake the fixture's fourth case exists for.

usage:
  lint-direct-publishes.py              compare the workflows against the record
  lint-direct-publishes.py --write      record today's list (with the reason already in the file)
  lint-direct-publishes.py --self-test  prove each ending on files it writes itself
exit: 0 the list matches the record, 1 it does not, 3 nothing could be read
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WORKFLOWS = os.path.join(ROOT, '.github', 'workflows')
RECORD = os.path.join(ROOT, 'tools', 'ci', 'direct-publishes.json')

# A command, not a comment: the line may be indented, and a `#` as the first character after the indent
# makes the rest of it prose. The comment test is its own function because a lookahead in this pattern
# backtracks into the comment: `\s*` gives back one space, the lookahead then sees a space, and the
# sentence after the `#` matches. Measured on this file's own fourth case before the function existed.
CMD = re.compile(r'\bgh\s+release\s+edit\b.*--draft=false')


# A workflow can also publish through a script, and then there is no command line here to read. The gate this
# repo is converging on is publish-platforms.sh; any other script that flips a draft is a publisher too, whether
# or not the workflow names the command. cortex proved the gap: cortex-desk-publish.yml and cortex-desk-mac.yml
# both publish through publish-gate.sh, neither runs the command, and neither was on the record.
FAMILY_GATE = 'publish-platforms.sh'


def script_publishers():
    """{script name: relative path} for every tools script that runs the flip itself, selftests excluded."""
    found = {}
    for sub in ('release', 'ci'):
        d = os.path.join(ROOT, 'tools', sub)
        if not os.path.isdir(d):
            continue
        for name in sorted(os.listdir(d)):
            if not name.endswith('.sh') or 'selftest' in name or 'self-test' in name:
                continue
            try:
                text = open(os.path.join(d, name), encoding='utf-8', errors='replace').read()
            except OSError:
                continue
            if any(not is_comment(l) and CMD.search(l) for l in text.splitlines()):
                found[name] = os.path.join('tools', sub, name)
    return found


def gated(directory, scripts):
    """{workflow: sorted script names it calls that publish} - how a lane publishes without a command line."""
    out = {}
    if not os.path.isdir(directory):
        return out
    for name in sorted(os.listdir(directory)):
        if not (name.endswith('.yml') or name.endswith('.yaml')):
            continue
        try:
            text = open(os.path.join(directory, name), encoding='utf-8', errors='replace').read()
        except OSError:
            continue
        called = sorted(s for s in scripts if s in text)
        if called:
            out[name] = called
    return out


def is_comment(line):
    return line.lstrip().startswith('#')


def scan(directory):
    """{'workflow.yml': [line numbers]} for every workflow with a direct publish."""
    found = {}
    if not os.path.isdir(directory):
        return None
    for name in sorted(os.listdir(directory)):
        if not (name.endswith('.yml') or name.endswith('.yaml')):
            continue
        path = os.path.join(directory, name)
        try:
            text = open(path, encoding='utf-8', errors='replace').read()
        except OSError:
            continue
        lines = [i + 1 for i, line in enumerate(text.splitlines()) if not is_comment(line) and CMD.search(line)]
        if lines:
            found[name] = lines
    return found


PLACEHOLDER = 'RECORD WHY THIS LANE MAY PUBLISH ALONE'


def placeholders(recorded):
    """The recorded lanes whose reason is still the placeholder, in name order.

    A lane on this list is a lane the publish gate cannot protect, so the reason is the whole argument for
    leaving it there. Eighteen of those reasons were placeholders when the record was written, and a
    placeholder that is merely noisy stays forever. So the count is a ratchet: it starts where it started and
    may only come down, and a lane added with no reason pushes it up and fails.
    """
    return sorted(n for n, entry in recorded.items()
                  if not (entry or {}).get('why') or (entry or {}).get('why') == PLACEHOLDER)


def check_ratchet(recorded, previous):
    """(problems, notes) - a rise fails, a fall is reported so the record can follow it down.

    The record carries the lane names as well as the count, because a count alone cannot say WHICH lane is
    new: with eighteen placeholders and nineteen, the newcomer is only identifiable against the list that was
    there before. Measured on this file's own plant, where a count-only version named the alphabetically last
    lane and blamed a lane that had been there all along.
    """
    names = placeholders(recorded)
    if previous is None:
        return ['COULD-NOT-RUN: the record carries no placeholder_lanes list, so which reasons are still '
                'unwritten is unknown and the ratchet cannot be read'], []
    new = sorted(set(names) - set(previous))
    gone = sorted(set(previous) - set(names))
    if new:
        return ['PLACEHOLDER REASONS WENT UP: %d recorded lane(s) have no reason and the record allows %d. '
                'A lane that publishes a release itself needs its own reason in tools/ci/direct-publishes.json - '
                'adding one with the placeholder is what this ratchet exists to stop. Without a reason now: %s'
                % (len(names), len(previous), ', '.join(new))], []
    if gone:
        return [], ['%d lane(s) gained a reason (%s) - delete them from placeholder_lanes in the record, so the '
                    'room this bought cannot be spent again' % (len(gone), ', '.join(gone))]
    return [], []


def load_doc(path):
    try:
        return json.load(open(path, encoding='utf-8'))
    except (OSError, ValueError):
        return None


def load_record(path):
    try:
        doc = json.load(open(path, encoding='utf-8'))
    except (OSError, ValueError):
        return None
    return doc.get('lanes') or {}


def compare(found, recorded):
    """[problem lines] - empty when the two agree."""
    problems = []
    for name in sorted(set(found) - set(recorded)):
        problems.append('UNRECORDED: .github/workflows/%s publishes a release itself (line %s), and the record does not name it. '
                        'Either convert it to tools/release/publish-platforms.sh, or add it here with the reason it may publish alone.'
                        % (name, ', '.join(str(n) for n in found[name])))
    for name in sorted(set(recorded) - set(found)):
        problems.append('STALE RECORD: %s is recorded as publishing a release itself and no longer does - converted, so delete its entry rather than leaving the record claiming a bypass that is gone.' % name)
    return problems


def self_test():
    import tempfile
    ok = 0
    bad = 0

    def case(cond, name, detail=''):
        nonlocal ok, bad
        if cond:
            ok += 1
            print('ok   ' + name)
        else:
            bad += 1
            print('FAIL ' + name + (' :: ' + detail if detail else ''))

    with tempfile.TemporaryDirectory() as d:
        open(os.path.join(d, 'a.yml'), 'w').write('      - run: |\n          gh release edit "$TAG" --draft=false\n')
        open(os.path.join(d, 'b.yml'), 'w').write('      # This used to be `gh release edit --draft=false` and is not any more\n      - run: echo ok\n')
        open(os.path.join(d, 'c.yml'), 'w').write('      - run: gh release view "$TAG" --json isDraft\n')
        found = scan(d)
        case(list(found) == ['a.yml'], 'a command line that publishes is found', str(found))
        case('b.yml' not in found, 'a comment mentioning the same command is not a publish', str(found))
        case(found.get('a.yml') == [2], 'the line number is the command, not the file', str(found))

        case(compare(found, {'a.yml': {}}) == [], 'a recorded lane is not a problem', str(compare(found, {'a.yml': {}})))
        unrec = compare(found, {})
        case(len(unrec) == 1 and unrec[0].startswith('UNRECORDED'), 'an unrecorded publisher is refused', str(unrec))
        stale = compare(found, {'a.yml': {}, 'gone.yml': {}})
        case(len(stale) == 1 and stale[0].startswith('STALE RECORD'), 'a recorded lane that stopped publishing is refused', str(stale))

    rec3 = {'a.yml': {'why': PLACEHOLDER}, 'b.yml': {'why': PLACEHOLDER}, 'c.yml': {'why': 'it builds the only asset'}}
    p, _ = check_ratchet(rec3, ['a.yml', 'b.yml'])
    case(p == [], 'the same placeholders as the record is not a problem', str(p))
    p, _ = check_ratchet(rec3, ['a.yml'])
    case(len(p) == 1 and p[0].startswith('PLACEHOLDER REASONS WENT UP'), 'one more placeholder than the record allows fails', str(p))
    case('b.yml' in p[0] and 'a.yml' not in p[0], 'the failure names the lane that is new, not the alphabetically last one', str(p))
    p, notes = check_ratchet(rec3, ['a.yml', 'b.yml', 'd.yml'])
    case(p == [] and len(notes) == 1, 'a lane that gained a reason is reported, not failed', str((p, notes)))
    case('d.yml' in notes[0], 'the report names the lane that gained a reason', str(notes))
    p, _ = check_ratchet(rec3, None)
    case(len(p) == 1 and p[0].startswith('COULD-NOT-RUN'), 'no recorded list is not a pass', str(p))

    with tempfile.TemporaryDirectory() as d:
        open(os.path.join(d, 'via-gate.yml'), 'w').write('      - run: bash tools/release/publish-platforms.sh "$TAG"\n')
        open(os.path.join(d, 'via-other.yml'), 'w').write('      - run: bash tools/release/publish-gate.sh "$TAG" "$V"\n')
        open(os.path.join(d, 'leg.yml'), 'w').write('      - run: gh release upload "$TAG" a.apk\n')
        g = gated(d, {FAMILY_GATE: 'x', 'publish-gate.sh': 'y'})
        case(g.get('via-gate.yml') == [FAMILY_GATE], 'a workflow calling the family gate is seen as gated', str(g))
        case(g.get('via-other.yml') == ['publish-gate.sh'], 'a workflow calling another publishing script is seen and named', str(g))
        case('leg.yml' not in g, 'a workflow that only uploads is not a publisher', str(g))

    case(scan(os.path.join(ROOT, 'does-not-exist')) is None, 'an unreadable directory is not a pass', 'returned something')
    print('\nself-test: %d checks passed' % ok if not bad else '\nself-test: %d of %d failed' % (bad, ok + bad))
    return 0 if not bad else 1


def main():
    if '--self-test' in sys.argv:
        return self_test()

    found = scan(WORKFLOWS)
    if found is None:
        print('COULD-NOT-RUN: %s is not a directory, so no workflow was read and nothing is claimed' % WORKFLOWS)
        return 3
    recorded = load_record(RECORD)
    if recorded is None and '--write' in sys.argv:
        recorded = {}
    if recorded is None:
        print('COULD-NOT-RUN: %s is missing or not JSON, so what the lanes are allowed to do is unknown' % RECORD)
        return 3

    if '--write' in sys.argv:
        existing = (load_doc(RECORD) or {}).get('placeholder_lanes')
        lanes = {name: {'lines': lines, 'why': (recorded.get(name) or {}).get('why') or 'RECORD WHY THIS LANE MAY PUBLISH ALONE'} for name, lines in found.items()}
        current = placeholders(lanes)
        # The ratchet only tightens: a rewrite keeps the lanes that were already placeholders and adds the
        # ones that are, so regenerating the record cannot hand back room that was already spent.
        kept = sorted(set(current) & set(existing)) if existing else []
        baseline = sorted(set(kept) | (set(current) - set(existing or [])))
        json.dump({'note': 'Lanes that run gh release edit --draft=false themselves. Every one of these is a lane '
                           'tools/release/publish-platforms.sh cannot protect; the reason is why it still does, and it is '
                           'deleted when the lane is converted.',
                   'converted_is_two_promises': 'Converted means the PUBLISH is safe, not that the RUN is safe. A lane '
                           'that is absent from this list can still fail after a successful build - ferry-android-release.yml '
                           'refuses an upload that would replace a published asset and exits 1 from its own upload step - so '
                           'absence here is never evidence that a lane cannot go red.',
                   'placeholder_lanes': baseline,
                   'lanes': lanes}, open(RECORD, 'w', encoding='utf-8'), indent=1, sort_keys=True)
        open(RECORD, 'a').write('\n')
        print('recorded %d lane(s) in %s, %d of them with no reason yet (the ratchet may only come down from there)'
              % (len(lanes), RECORD, len(baseline)))
        return 0

    scripts = script_publishers()
    gated_by = gated(WORKFLOWS, scripts)
    ratchet_problems, ratchet_notes = check_ratchet(recorded, (load_doc(RECORD) or {}).get('placeholder_lanes'))
    problems = compare(found, recorded) + ratchet_problems
    if problems:
        for line in problems:
            print(line)
        print('DIRECT PUBLISHES: %d lane(s) publish a release themselves and the record and the tree disagree' % len(found))
        return 1
    for note in ratchet_notes:
        print(note)
    family = sorted(w for w, ss in gated_by.items() if FAMILY_GATE in ss)
    other = sorted(w for w, ss in gated_by.items() if FAMILY_GATE not in ss)
    print('through the family gate (%s): %d workflow(s)%s'
          % (FAMILY_GATE, len(family), (' - ' + ', '.join(family)) if family else ''))
    if other:
        print('through another script that publishes: %d workflow(s) - a second implementation of the same '
              'decision, which this list does not judge and does not count as a bypass' % len(other))
        for w in other:
            print('  %-38s %s' % (w, ', '.join(gated_by[w])))
    print('direct publishes: %d lane(s) publish a release themselves, all recorded, and none appeared or vanished since the record was written' % len(found))
    for name in sorted(found):
        why = (recorded.get(name) or {}).get('why') or ''
        print('  %-38s line %-8s %s' % (name, ','.join(str(n) for n in found[name]), why[:90]))
    return 0


if __name__ == '__main__':
    sys.exit(main())
