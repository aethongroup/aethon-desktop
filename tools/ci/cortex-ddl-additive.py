#!/usr/bin/env python3
"""Build the additive-only DDL for the CORTEX database from this tree's own schema and migrations.

Keeps CREATE TABLE / CREATE INDEX statements (they are written IF NOT EXISTS) and refuses everything
else: no DROP, no DELETE, no UPDATE, no REPLACE, no ALTER. The point is a repair that can only add
objects - a statement that could remove one, or rewrite a row, is not this tool's to run.

Usage: cortex-ddl-additive.py <out.sql> <file.sql>...
Prints one line per kept object and one per skipped statement, so the run says what it did.
"""
import re
import sys


def statements(text):
    out, buf = [], []
    for line in text.splitlines():
        if line.strip().startswith('--'):
            continue
        buf.append(line)
        if line.rstrip().endswith(';'):
            stmt = '\n'.join(buf).strip()
            if stmt:
                out.append(stmt)
            buf = []
    if ''.join(buf).strip():
        out.append(''.join(buf).strip())
    return out


def main():
    if len(sys.argv) < 3:
        print(__doc__, file=sys.stderr)
        return 2
    out_path, files = sys.argv[1], sys.argv[2:]
    kept, skipped = [], []
    for f in files:
        for stmt in statements(open(f, encoding='utf-8').read()):
            head = stmt.lstrip().upper()
            # The verb is the FIRST word, and that is what decides: a CREATE TABLE body may legitimately
            # contain ON DELETE CASCADE, and reading the whole statement for the word DELETE skipped the
            # very tables this repair exists for. Only the leading verb can add or remove an object.
            verb = (head.split() or ['?'])[0]
            if verb != 'CREATE':
                skipped.append((f, verb, stmt.split('\n')[0][:90]))
                continue
            if not re.match(r'CREATE\s+(UNIQUE\s+)?(TABLE|INDEX)', head):
                skipped.append((f, 'CREATE-not-table-or-index', stmt.split('\n')[0][:90]))
                continue
            kept.append((f, stmt))
    with open(out_path, 'w', encoding='utf-8') as fh:
        for _, stmt in kept:
            fh.write(stmt.rstrip() + '\n')
    names = []
    for f, stmt in kept:
        m = re.search(r'CREATE\s+(?:UNIQUE\s+)?(?:TABLE|INDEX)\s+(?:IF\s+NOT\s+EXISTS\s+)?([A-Za-z0-9_]+)', stmt, re.I)
        names.append(m.group(1) if m else '?')
    print('kept %d statement(s): %s' % (len(kept), ', '.join(sorted(set(names)))))
    for f, kind, line in skipped:
        print('skipped [%s] in %s: %s' % (kind, f, line))
    return 0


if __name__ == '__main__':
    sys.exit(main())
