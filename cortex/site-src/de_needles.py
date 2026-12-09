import json
d = json.load(open('public/i18n/de.json'))
NEEDLES = ['Geben Sie mindestens', 'Wählen Sie eine Vorlage', 'Diese Datei wurde von CORTEX', 'In diesem Build']
for k, v in d.items():
    if isinstance(v, str) and any(n in v for n in NEEDLES):
        print('KEY:', k)
        print('VAL:', v)
        print('---')
