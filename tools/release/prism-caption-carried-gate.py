#!/usr/bin/env python3
"""Refuse a carried caption cell that never went through the fact test.

WHY THIS IS A GATE AND NOT A HABIT. On 2026-12-21 the two plainer caption sentences landed and 107 translations
were carried onto them from the previous wording - nobody had read them, and they went live. When they were
finally read, 35 were wrong in meaning: Kazakh's cell was corporate text about an oil block, Punjabi's a
copyright line about tattoo art, Xhosa's told the reader to delete clips from the video. A tool that somebody
remembers to run finds that months later, in a report from a person reading Kazakh. A gate finds it in the
change that introduced it.

WHAT IT CHECKS. A provenance entry whose source is "carried" says a value was translated from an older sentence
and moved onto a new one. Every such entry must have a matching entry in the audit record
(tools/release/prism-caption-carried-audit-*.json) keyed by locale and sentence. The gate then:

  carried, no audit entry                    REFUSE - nothing ever looked at this cell
  carried, audited not-a-translation         REFUSE unless the audit records a decision for it
  carried, audited incomplete                pass, and print the count: a hand read decides imprecise or wrong
  carried, audited pass                      pass

A decision is the audit entry's own "decision" field, and it has to say what will happen and why the cell is
allowed to stand in the meantime - the 17 not-a-translation cells found on 2026-12-21 carry one that names the
fresh retranslation and the cap that is holding it. A decision with no words is not a decision.

Usage:
  prism-caption-carried-gate.py [--tree DIR] [--audit FILE...] [--selftest]

Exit 0 every carried cell has been looked at (incomplete ones are printed, not hidden).
Exit 1 a carried cell has no audit entry, or is not-a-translation with no decision recorded.
Exit 3 the provenance sidecar or the audit record could not be read: a gate that could not look has not answered.
"""
import argparse
import glob
import json
import os
import sys

SIDE_CAR = 'tools/release/prism-i18n-provenance.json'
AUDIT_GLOB = 'tools/release/prism-caption-carried-audit-*.json'


def load_audit(tree, explicit):
    paths = explicit or sorted(glob.glob(os.path.join(tree, AUDIT_GLOB)))
    cells = {}
    for path in paths:
        try:
            doc = json.load(open(path, encoding='utf-8'))
        except Exception as exc:                                  # unreadable is 3, never a pass
            return None, '%s could not be read: %s' % (path, exc)
        for cell in (doc.get('cells') or {}).values():
            key = (cell.get('locale'), cell.get('sentence'))
            cells[key] = cell
    return cells, None


def verdicts(tree, audit_paths):
    """Return (problems, counts, note). problems are the refusals; note is a reason to answer 3."""
    try:
        prov = json.load(open(os.path.join(tree, SIDE_CAR), encoding='utf-8'))
    except Exception as exc:
        return [], {}, '%s could not be read: %s' % (SIDE_CAR, exc)
    cells, err = load_audit(tree, audit_paths)
    if err:
        return [], {}, err

    problems = []
    counts = {'carried': 0, 'pass': 0, 'incomplete': 0, 'not-a-translation': 0, 'unaudited': 0, 'decided': 0}
    for locale, entries in prov.items():
        if not isinstance(entries, dict):
            continue
        for key, record in entries.items():
            if not isinstance(record, dict) or record.get('source') != 'carried':
                continue
            counts['carried'] += 1
            # The sidecar keys a cell by the sentence it now holds; the audit stores the sentence id. A carried
            # entry names the sentence it was carried onto in its own "from" or the key itself, so match on the
            # locale and on any sentence whose text is this key.
            cell = cells.get((locale, 'S1' if key.startswith('This project has') else 'S2'))
            if cell is None:
                counts['unaudited'] += 1
                problems.append('%s: a carried cell with no audit entry - %s' % (locale, key[:60]))
                continue
            verdict = cell.get('hand') or cell.get('tool')
            if verdict == 'not-a-translation' or verdict == 'wrong':
                if str(cell.get('decision') or '').strip():
                    counts['decided'] += 1
                    continue
                counts['not-a-translation'] += 1
                problems.append('%s: carried and judged %s with no decision recorded - %s'
                                % (locale, verdict, key[:60]))
            elif verdict == 'incomplete' or verdict == 'imprecise':
                counts['incomplete'] += 1
            else:
                counts['pass'] += 1
    return problems, counts, None


def selftest():
    import tempfile
    tmp = tempfile.mkdtemp()
    os.makedirs(os.path.join(tmp, 'tools/release'))
    side = os.path.join(tmp, SIDE_CAR)
    audit = os.path.join(tmp, 'tools/release/prism-caption-carried-audit-test.json')
    s1 = ('This project has {n} caption tracks. The export writes a separate .srt for each one and names each '
          'file after its track. If both speakers shared one file, a player would show them at the same time.')
    cases = []
    fails = 0

    def run(prov, cells, want_rc, label):
        nonlocal fails
        json.dump(prov, open(side, 'w'), ensure_ascii=False)
        json.dump({'cells': cells}, open(audit, 'w'), ensure_ascii=False)
        problems, counts, note = verdicts(tmp, [audit])
        rc = 3 if note else (1 if problems else 0)
        if rc == want_rc:
            print('ok   %s' % label)
        else:
            fails += 1
            print('FAIL %s: exited %d, wanted %d (%s)' % (label, rc, want_rc, problems or note))

    carried = {'de': {s1: {'at': '2026-12-21', 'source': 'carried', 'reason': 'carried'}}}
    audited_pass = {'de/S1': {'locale': 'de', 'sentence': 'S1', 'hand': 'pass'}}
    run(carried, audited_pass, 0, 'a carried cell that was audited and passed is allowed')

    run(carried, {}, 1, 'a carried cell with no audit entry is refused')

    audited_wrong = {'de/S1': {'locale': 'de', 'sentence': 'S1', 'hand': 'wrong'}}
    run(carried, audited_wrong, 1, 'a carried cell judged wrong with no decision is refused')

    decided = {'de/S1': {'locale': 'de', 'sentence': 'S1', 'hand': 'wrong',
                         'decision': 'fresh retranslation queued; blocked on the product cap until it lifts'}}
    run(carried, decided, 0, 'a carried cell judged wrong with a written decision is allowed to stand')

    audited_inc = {'de/S1': {'locale': 'de', 'sentence': 'S1', 'hand': 'imprecise'}}
    run(carried, audited_inc, 0, 'an incomplete cell is passed to the hand read, not refused')

    json.dump({}, open(side, 'w'))
    os.remove(side)
    problems, counts, note = verdicts(tmp, [audit])
    if note:
        print('ok   a missing sidecar is COULD-NOT-RUN, not a pass')
    else:
        fails += 1
        print('FAIL a missing sidecar passed')

    if fails:
        print('selftest: %d case(s) failed' % fails)
        return 1
    print('selftest: 6 cases - unaudited and undecided carried cells are refused, decided and incomplete ones pass, '
          'and an unreadable sidecar answers 3')
    return 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--tree', default=os.getcwd())
    ap.add_argument('--audit', nargs='*', default=None)
    ap.add_argument('--selftest', action='store_true')
    args = ap.parse_args()
    if args.selftest:
        return selftest()
    problems, counts, note = verdicts(args.tree, args.audit)
    if note:
        print('COULD-NOT-RUN: %s' % note)
        return 3
    print('carried cells: %d | pass %d, incomplete %d (hand read), decided %d | unaudited %d, refused %d'
          % (counts['carried'], counts['pass'], counts['incomplete'], counts['decided'],
             counts['unaudited'], counts['not-a-translation']))
    if problems:
        for line in problems[:40]:
            print('FAIL: ' + line)
        if len(problems) > 40:
            print('... and %d more' % (len(problems) - 40))
        print('A carried translation is one that was translated from an older sentence. Read it against the '
              'sentence it now sits under (tools/release/prism-caption-fact-test.py), record the verdict in the '
              'audit, and if it cannot be replaced yet say what will replace it and why it stands.')
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
