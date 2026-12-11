
# A cp1252 stdout raises UnicodeEncodeError on the Arabic paths and names these tools print, after the
# work is done and before the record is written. Importing the shared guard keeps the run alive and the
# log readable; tools/ci/lint-utf8-stdout.py fails a new tool that prints non-ASCII text without it.
import sys as _sys
for _stream in (_sys.stdout, _sys.stderr):
    try:
        _stream.reconfigure(encoding='utf-8', errors='backslashreplace')
    except Exception:
        pass
import sys
import json
d = json.load(open('public/i18n/de.json'))
NEEDLES = ['Geben Sie mindestens', 'Wählen Sie eine Vorlage', 'Diese Datei wurde von CORTEX', 'In diesem Build']
for k, v in d.items():
    if isinstance(v, str) and any(n in v for n in NEEDLES):
        print('KEY:', k)
        print('VAL:', v)
        print('---')
