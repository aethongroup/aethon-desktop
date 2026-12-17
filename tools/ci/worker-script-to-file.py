#!/usr/bin/env python3
"""Write a Workers script read from the API as a source file, whatever shape the API returned.

GET /accounts/<acct>/workers/scripts/<name> answers the module source directly for a module-format
script, and a JSON envelope with the source in `result` for some responses. Guessing wrong writes a
JSON blob into a .js file that still looks like a source file, so this decides by parsing and says which
shape it found.

Usage: worker-script-to-file.py <raw-input> <out.js> [<out-shape.txt>]
"""
import json
import sys


def main():
    if len(sys.argv) < 3:
        print('usage: worker-script-to-file.py <raw-input> <out.js> [<out-shape.txt>]', file=sys.stderr)
        return 2
    raw = open(sys.argv[1], 'rb').read()
    try:
        d = json.loads(raw.decode('utf-8'))
        src = d.get('result', raw.decode('utf-8')) if isinstance(d, dict) else raw.decode('utf-8')
        if not isinstance(src, str):
            src = json.dumps(src, indent=1, ensure_ascii=False)
        shape = 'module-source-in-json'
    except Exception:
        src = raw.decode('utf-8', 'replace')
        shape = 'raw-source'
    open(sys.argv[2], 'w', encoding='utf-8').write(src)
    if len(sys.argv) > 3:
        open(sys.argv[3], 'w', encoding='utf-8').write(shape + '\n')
    print('  shape: %s  source bytes: %d' % (shape, len(src.encode('utf-8'))))
    return 0


if __name__ == '__main__':
    sys.exit(main())
