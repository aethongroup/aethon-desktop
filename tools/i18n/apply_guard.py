#!/usr/bin/env python3
"""Write filled values into a pack, and refuse any key the source table does not ask for.

The lane writes values, never keys. This makes that a checked property instead of a reading of the
code: a key that is not in the source table is refused and counted, because a key the source does not
ask for can never resolve - it is a string nobody will ever see, or a truncation of one that should
have resolved.

Prints keys looked for beside keys found, because a guard that only refuses is silent about how much
it looked at. Exits 3 when it read nothing.

  python3 apply_guard.py --source en.json --answers answers.json --pack az.json --out az.json
"""
import argparse, json, os, sys


def load(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--source', required=True, help='the English source pack: the key space')
    ap.add_argument('--answers', required=True, help='{key: translated value}')
    ap.add_argument('--pack', required=True, help='the pack the values are written into')
    ap.add_argument('--out', required=True)
    a = ap.parse_args()

    source = load(a.source)
    answers = load(a.answers)
    pack = load(a.pack)
    source_keys = set(source)
    pack_keys = set(k for k in pack if k != '_meta')

    looked = len(answers)
    in_source = [k for k in answers if k in source_keys]
    in_pack = [k for k in in_source if k in pack_keys]
    refused_unknown = [k for k in answers if k not in source_keys]
    refused_absent = [k for k in in_source if k not in pack_keys]

    print('keys looked for: %d | keys found in the source table: %d | keys found in the pack: %d'
          % (looked, len(in_source), len(in_pack)))
    print('refused: %d not in the source table, %d asked for but absent from the pack'
          % (len(refused_unknown), len(refused_absent)))
    for k in refused_unknown[:10]:
        print('   NOT IN SOURCE: ' + k[:90])
    for k in refused_absent[:10]:
        print('   ABSENT FROM PACK: ' + k[:90])

    if looked == 0:
        print('COULD-NOT-RUN: read %s and %s and found 0 answers to apply' % (a.answers, a.pack))
        return 3

    for k in in_pack:
        pack[k] = answers[k]
    with open(a.out, 'w', encoding='utf-8') as f:
        json.dump(pack, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print('wrote %d value(s) into %s; %d refused and left as they were' % (len(in_pack), a.out, looked - len(in_pack)))
    return 1 if (refused_unknown or refused_absent) else 0


if __name__ == '__main__':
    sys.exit(main())
