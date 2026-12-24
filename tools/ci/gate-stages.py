#!/usr/bin/env python3
"""Named stages for the push gate, so a second call resumes instead of starting over.

Why this exists. `tools/ci/push.sh gate` runs every rule of tools/ci/pre-push-consistency.sh in one
process. Measured 2026-12-24 on a two-commit tree: the gate was still running at 112 seconds, which is
longer than the command ceiling of every caller this lane has - a sandbox shell, a CI step with a
timeout, an agent turn. Each attempt was killed mid-gate, printed no verdict, and the next attempt began
again from the first rule. A gate that cannot finish inside one call is a gate that never finishes.

So the gate runs in stages. A stage is a slice of the rule table, and the rule table is the runner's own
seam: pre-push-consistency.sh already honours RULES_FILE (its self-test uses it), so a slice is a subset
of the real table and not a second list that could drift from it.

Each stage's outcome is recorded against the TREE sha, not the commit, for the same reason the receipt
is: an amended commit with the same bytes is the same tree. A tree whose stages are all recorded passes
the gate; a tree with a red stage is refused and named. A tree with stages missing is COULD-NOT-RUN -
it has not been measured, which is not a pass and not a refusal.

Subcommands (all take --tree and --dir):
  plan    print the stages and how many are recorded, then the state word: DONE / PARTIAL / RED
  next    write the slice file for the next unrecorded stage and print its path
  record  record one stage's exit code and log (--stage N --rc C --log FILE)
  union   print the rule names measured across every recorded stage, for the receipt
"""
import argparse, glob, json, os, sys

CHUNK = 6  # rule-table lines per stage; the runner skips scoped-out rules cheaply, so stages stay small


def table(path):
    out = []
    with open(path, encoding='utf-8') as fh:
        for line in fh:
            line = line.rstrip('\n')
            if line.lstrip().startswith('#'):
                continue
            parts = line.split('|')
            if len(parts) < 3 or ': ' not in parts[0]:
                continue
            name = parts[0].split(':')[0].strip()
            if not name or ' ' in name:
                continue
            out.append(line)
    return out


def stages(lines, root='.'):
    """The partition, built once and then read back, so a stage number keeps meaning the same rules across runs.

    rule-fixtures is one rule that runs every tools/ci/*.test.sh in turn, and on 2026-12-24 it took longer than a
    caller's whole command ceiling on its own (>110s, measured: the fixtures include the gate's own race and
    receipt tests). A rule that cannot finish inside one call is the same defect as a gate that cannot, one layer
    down, so it becomes one stage per fixture file: each file is its own named stage, run by the same rule with
    RULE_FIXTURES_ONLY naming it. Everything else is chunked as before.
    """
    out = []
    plain = []
    for line in lines:
        name = line.split('|')[0].split(':')[0].strip()
        if name == 'rule-fixtures':
            if plain:
                out.extend(plain[i:i + CHUNK] for i in range(0, len(plain), CHUNK))
                plain = []
            files = sorted(os.path.basename(f) for f in glob.glob(os.path.join(root, 'tools/ci/*.test.sh')))
            if not files:
                out.append([line])
            for f in files:
                out.append([line + '@@' + f])
        else:
            plain.append(line)
    if plain:
        out.extend(plain[i:i + CHUNK] for i in range(0, len(plain), CHUNK))
    return out


def paths(d, tree):
    return os.path.join(d, tree + '.stages')


def partition(d, tree, lines, root='.'):
    """The stored partition, or the one built now and written down. Stored, because a stage number that means
    different rules on different runs is a receipt that cannot be read back."""
    p = os.path.join(paths(d, tree), 'partition.json')
    if os.path.exists(p):
        try:
            saved = json.load(open(p, encoding='utf-8'))
            if isinstance(saved, list) and saved and all(isinstance(x, list) for x in saved):
                return saved
        except Exception:
            pass
    st = stages(lines, root)
    os.makedirs(paths(d, tree), exist_ok=True)
    json.dump(st, open(p, 'w', encoding='utf-8'), indent=1)
    return st


def state(d, tree, n):
    """[(stage index, record or None)] for every stage."""
    sd = paths(d, tree)
    recs = []
    for i in range(1, n + 1):
        p = os.path.join(sd, 'stage-%02d.json' % i)
        recs.append((i, json.load(open(p, encoding='utf-8')) if os.path.exists(p) else None))
    return recs


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('cmd', choices=['plan', 'next', 'record', 'union'])
    ap.add_argument('--tree', required=True)
    ap.add_argument('--dir', required=True)
    ap.add_argument('--rules', default='tools/ci/pre-push-consistency.sh')
    ap.add_argument('--stage', type=int)
    ap.add_argument('--rc', type=int)
    ap.add_argument('--log')
    a = ap.parse_args()

    lines = table(a.rules)
    if not lines:
        print('COULD-NOT-RUN: no rule table could be read from %s, so no stage has a meaning' % a.rules)
        return 3
    st = partition(a.dir, a.tree, lines)
    recs = state(a.dir, a.tree, len(st))

    if a.cmd == 'plan':
        done = [i for i, r in recs if r]
        red = [i for i, r in recs if r and r.get('rc')]
        print('stages: %d, recorded: %d, red: %d' % (len(st), len(done), len(red)))
        for i, r in recs:
            print('  stage %02d %-9s %s' % (i, 'RED' if (r and r.get('rc')) else ('DONE' if r else 'pending'),
                                            ', '.join(x.split(':')[0] + ('@' + x.split('@@')[1] if '@@' in x else '') for x in st[i - 1])))
        print('STATE=' + ('RED' if red else ('DONE' if len(done) == len(st) else 'PARTIAL')))
        return 0

    if a.cmd == 'next':
        for i, r in recs:
            if r is None:
                os.makedirs(paths(a.dir, a.tree), exist_ok=True)
                p = os.path.join(paths(a.dir, a.tree), 'slice-%02d.rules' % i)
                with open(p, 'w', encoding='utf-8') as fh:
                    fh.write('\n'.join(st[i - 1]) + '\n')
                print(p)
                return 0
        print('')  # every stage recorded
        return 0

    if a.cmd == 'record':
        if a.stage is None or a.rc is None:
            print('COULD-NOT-RUN: record needs --stage and --rc')
            return 3
        os.makedirs(paths(a.dir, a.tree), exist_ok=True)
        p = os.path.join(paths(a.dir, a.tree), 'stage-%02d.json' % a.stage)
        json.dump({'stage': a.stage, 'rc': a.rc, 'rules': [x.split(':')[0] for x in st[a.stage - 1]],
                   'log': a.log or ''}, open(p, 'w', encoding='utf-8'), indent=1)
        print('recorded stage %02d rc=%d' % (a.stage, a.rc))
        return 0

    if a.cmd == 'union':
        # THE FORM MATTERS. gate-receipt-reuse.py keys each rule by the table's own "name: description" (its
        # comment: a whitespace split turns "alpha: measures the lucid-web tree" into ten names), so a receipt
        # that records bare names comes back as 31 rules the table does not name and reuse refuses - which is
        # what happened on 2026-12-24, and it cost the fast path for a whole night. The slice file each stage
        # ran is the table's own line, so the full form is read from there rather than reconstructed.
        names = []
        for i, r in recs:
            if not r:
                continue
            sl = os.path.join(paths(a.dir, a.tree), 'slice-%02d.rules' % i)
            if os.path.exists(sl):
                with open(sl, encoding='utf-8') as fh:
                    names.extend(l.split('|')[0].strip() for l in fh if l.strip())
            else:
                names.extend(r.get('rules') or [])
        seen, out = set(), []
        for n in names:
            if n not in seen:
                seen.add(n)
                out.append(n)
        print('\n'.join(out))
        return 0

    return 2


if __name__ == '__main__':
    sys.exit(main())
