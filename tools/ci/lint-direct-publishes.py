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
        lanes = {name: {'lines': lines, 'why': (recorded.get(name) or {}).get('why') or 'RECORD WHY THIS LANE MAY PUBLISH ALONE'} for name, lines in found.items()}
        json.dump({'note': 'Lanes that run gh release edit --draft=false themselves. Every one of these is a lane '
                           'tools/release/publish-platforms.sh cannot protect; the reason is why it still does, and it is '
                           'deleted when the lane is converted.', 'lanes': lanes}, open(RECORD, 'w', encoding='utf-8'), indent=1, sort_keys=True)
        open(RECORD, 'a').write('\n')
        print('recorded %d lane(s) in %s' % (len(lanes), RECORD))
        return 0

    problems = compare(found, recorded)
    if problems:
        for line in problems:
            print(line)
        print('DIRECT PUBLISHES: %d lane(s) publish a release themselves and the record and the tree disagree' % len(found))
        return 1
    print('direct publishes: %d lane(s) publish a release themselves, all recorded, and none appeared or vanished since the record was written' % len(found))
    for name in sorted(found):
        why = (recorded.get(name) or {}).get('why') or ''
        print('  %-38s line %-8s %s' % (name, ','.join(str(n) for n in found[name]), why[:90]))
    return 0


if __name__ == '__main__':
    sys.exit(main())
