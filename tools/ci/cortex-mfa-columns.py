#!/usr/bin/env python3
"""Add the MFA columns this tree's SQL expects, one column at a time, skipping the ones already there.

The earlier additive apply kept only CREATE statements, so no ALTER ever ran and cortex_users has none of
its three MFA columns while cortex_auditor_users has none of its four. Sign-in does not need them; MFA
enrolment does. Replaying the ALTERs blind fails on the first column that already exists and stops the
batch, so each one is guarded by PRAGMA table_info: present -> skipped, absent -> added.

Prints one line per column. Additive only: ADD COLUMN, nothing else.
"""
import json
import re
import subprocess
import sys

FILES = ['cortex-schema.sql'] + ['migrations/' + f for f in sorted(
    __import__('os').listdir('migrations')) if f.endswith('.sql')]


def alters():
    out = []
    for f in FILES:
        text = open(f, encoding='utf-8').read()
        for m in re.finditer(r'ALTER\s+TABLE\s+([A-Za-z0-9_]+)\s+ADD\s+COLUMN\s+([A-Za-z0-9_]+)\s+([^;]+);', text, re.I):
            out.append((f, m.group(1), m.group(2), m.group(3).strip()))
    return out


def run(sql):
    p = subprocess.run(['npx', '--yes', 'wrangler@3', 'd1', 'execute', 'cortex-cloud-db', '--remote',
                        '--command', sql, '--json'], capture_output=True, text=True)
    raw = p.stdout[p.stdout.find('{'):] if '{' in p.stdout else ''
    try:
        return json.loads(raw), p.returncode
    except Exception:
        return None, p.returncode or 1


def columns(table):
    data, rc = run('PRAGMA table_info(%s)' % table)
    if not data or rc != 0:
        return None
    res = data[0].get('results', []) if isinstance(data, list) else data.get('results', [])
    return {str(r.get('name')) for r in res}


def main():
    rows = alters()
    print('ALTER statements in this tree: %d' % len(rows))
    seen = {}
    added = skipped = failed = 0
    for f, table, col, rest in rows:
        if table not in seen:
            seen[table] = columns(table)
            if seen[table] is None:
                print('FAIL: could not read the columns of %s' % table)
                return 1
        if col in seen[table]:
            print('present  %s.%s' % (table, col)); skipped += 1; continue
        data, rc = run('ALTER TABLE %s ADD COLUMN %s %s' % (table, col, rest))
        ok = rc == 0 and (not data or data[0].get('success', True) if isinstance(data, list) else True)
        print(('added    ' if ok else 'FAILED   ') + '%s.%s  (%s)' % (table, col, f))
        if ok:
            added += 1; seen[table].add(col)
        else:
            failed += 1
    print('added %d, already present %d, failed %d' % (added, skipped, failed))
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main())
