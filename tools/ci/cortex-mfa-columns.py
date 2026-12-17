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
    """Run one statement and return (combined output, exit code).

    No JSON parsing: wrangler prints banners and warnings around its output, and a parser that needs the
    output to be exactly JSON fails on a call that worked. The caller decides from the text.
    """
    p = subprocess.run(['npx', '--yes', 'wrangler@3', 'd1', 'execute', 'cortex-cloud-db', '--remote',
                        '--command', sql], capture_output=True, text=True)
    return (p.stdout or '') + (p.stderr or ''), p.returncode


def columns(table):
    out, rc = run("SELECT name FROM pragma_table_info('%s')" % table)
    if rc != 0:
        print('  pragma failed for %s: %s' % (table, out.strip().splitlines()[-1] if out.strip() else 'no output'))
        return None
    return set(re.findall(r'\b([a-z_][a-z0-9_]*)\b', out))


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
        out, rc = run('ALTER TABLE %s ADD COLUMN %s %s' % (table, col, rest))
        ok = rc == 0 and 'error' not in out.lower()
        print(('added    ' if ok else 'FAILED   ') + '%s.%s  (%s)' % (table, col, f))
        if not ok:
            # Say why. A column that failed and a column that was skipped look identical in a summary,
            # and the reason is the only thing that makes the next run different from this one.
            err = [l for l in out.splitlines() if l.strip() and 'error' in l.lower()] or out.strip().splitlines()[-3:]
            for l in err[:3]:
                print('           ' + l.strip()[:300])
        if ok:
            added += 1; seen[table].add(col)
        else:
            failed += 1
    print('added %d, already present %d, failed %d' % (added, skipped, failed))
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main())
