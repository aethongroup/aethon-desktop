#!/usr/bin/env python3
"""Register per locale: the decision, and what breaks it.

The register of a pack is the register of its most-visible short string (retry, delete, cancel), because
that is the string a user touches most and the voice they read the rest of the pack in. This file records
the choice per locale so the next pass inherits it instead of re-deriving it, and scans packs for strings
that contradict it.

  --write     refresh tools/release/i18n-register.json from the button evidence in the packs
  --scan XX   list strings in locale XX that use the other register

A locale with no entry here is informal by default; the entry appears when its pack is first filled.
"""
# A cp1252 stdout raises UnicodeEncodeError on the Arabic paths and names these tools print, after the
# work is done and before the record is written. Importing the shared guard keeps the run alive and the
# log readable; tools/ci/lint-utf8-stdout.py fails a new tool that prints non-ASCII text without it.
import sys as _sys
for _stream in (_sys.stdout, _sys.stderr):
    try:
        _stream.reconfigure(encoding='utf-8', errors='backslashreplace')
    except Exception:
        pass
import json, os, re, sys

APP = 'prism/desk-src/app'
GLOSSARY = 'tools/release/i18n-register.json'

# Locales whose software norm is the formal register. Japanese and Korean politeness is the norm for
# consumer software in those markets, not stiffness; German, Russian, Turkish, Persian and Hindi are
# recorded as formal because the pack's own buttons already are.
# 'ur' and 'bn' are here because their packs' own buttons are formal ("حذف کریں", "বাতিল করুন").
FORMAL = {'de', 'ru', 'tr', 'fa', 'hi', 'ur', 'bn', 'ja', 'ko'}

# Markers that contradict the chosen register. Only the languages with a live T-V distinction in the
# packs are listed; the rest are neutral and cannot mismatch. Hungarian is the hard one: its formal
# imperative is the bare third person ("törölje"), which is also how a plain statement about someone
# else reads ("egy másik alkalmazás használja" - another app is using it). Those ambiguous forms are
# out of the list, so the scanner under-reports Hungarian rather than flagging correct text.
FORMAL_MARKERS = {
    'hu': r'\b(Ön|önnek|kattintson|válassza|nyomja|törölje|nyissa|zárja|próbálja|engedélyezze|kapcsolja|állítsa|húzza|mozgassa|mentse|ellenőrizze|töltse|küldje|másolja|illessze|kérjük)\b',
    'ro': r'\b(dumneavoastră|sunteți|puteți|apăsați|selectați|alegeți|permiteți|atingeți|încercați|deschideți|închideți|ștergeți|salvați|adăugați|trageți|mutați|folosiți|verificați|trimiteți|copiați|lipiți|introduceți)\b',
    'bg': r'\b(Изберете|Натиснете|Докоснете|Отворете|Затворете|Изтрийте|Запазете|Добавете|Плъзнете|Преместете|Използвайте|Проверете|Изпратете|Копирайте|Поставете|Въведете|можете|Вашия|вашия|Вие|вие)\b',
    'el': r'\b(Επιλέξτε|Πατήστε|Ανοίξτε|Κλείστε|Διαγράψτε|Αποθηκεύστε|Προσθέστε|Σύρετε|Μετακινήστε|Χρησιμοποιήστε|Ελέγξτε|Στείλτε|Αντιγράψτε|Επικολλήστε|Εισαγάγετε|μπορείτε|σας|Σας)\b',
}
INFORMAL_MARKERS = {
    'de': r'\b(du|dich|dir|dein|deine|deinen|deinem|deiner)\b',
    'ru': r'\b(ты|тебя|тебе|твой|твоя|твоё|твои)\b',
    'hu': r'\b(kattints|válaszd|nyomd|töröld|add|írd|nyisd|zárd|próbáld|engedélyezd|kapcsold|állítsd|húzd|mozgasd|használd|mentsd|ellenőrizd|töltsd|küldd|másold|illeszd|te|neked)\b',
    'ro': r'\b(încearcă|apasă|alege|permite|atinge|deschide|închide|șterge|salvează|adaugă|trage|mută|folosește|verifică|trimite|copiază|lipește|introdu|tu|tău|ta|tăi)\b',
    'bg': r'\b(Избери|Натисни|Докосни|Отвори|Затвори|Изтрий|Запази|Добави|Плъзни|Премести|Използвай|Провери|Изпрати|Копирай|Постави|Въведи|можеш|твоя|ти)\b',
    'el': r'\b(Επίλεξε|Πάτησε|Άνοιξε|Κλείσε|Διάγραψε|Αποθήκευσε|Πρόσθεσε|Σύρε|Μετέφερε|Χρησιμοποίησε|Έλεγξε|Στείλε|Αντίγραψε|Επικόλλησε|Εισήγαγε|μπορείς|σου)\b',
}

BUTTONS = ['Try again', 'Delete', 'Cancel', 'Undo', 'Close']

def pack(code):
    with open(f'{APP}/i18n/{code}.json', encoding='utf-8') as f:
        return json.load(f)

def codes():
    return sorted(f[:-5] for f in os.listdir(f'{APP}/i18n') if f.endswith('.json'))

def evidence(d):
    for k in BUTTONS:
        if k in d:
            return k, d[k]
    return None, None

def main():
    if '--write' in sys.argv:
        g = json.load(open(GLOSSARY, encoding='utf-8')) if os.path.exists(GLOSSARY) else {}
        for c in codes():
            key, val = evidence(pack(c))
            if not key:
                continue
            g[c] = {
                'register': 'formal' if c in FORMAL else 'informal',
                'decided_by': f'{key} = {val}',
                'rule': 'the register of the most-visible short string wins, applied to all keys',
            }
        g['ja']['note'] = 'politeness level is the market norm for consumer software, not formality'
        g['ko']['note'] = 'politeness level is the market norm for consumer software, not formality'
        json.dump(dict(sorted(g.items())), open(GLOSSARY, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print(f'glossary: {len(g)} locales -> {GLOSSARY}')
        return

    if '--scan' in sys.argv:
        c = sys.argv[sys.argv.index('--scan') + 1]
        d = pack(c)
        g = json.load(open(GLOSSARY, encoding='utf-8')) if os.path.exists(GLOSSARY) else {}
        reg = g.get(c, {}).get('register', 'informal')
        # an informal pack is scanned for formal strings, and the other way round
        want = FORMAL_MARKERS if reg == 'informal' else INFORMAL_MARKERS
        rx = want.get(c)
        if not rx:
            print(f'{c}: {reg}, no markers - nothing to scan'); return
        rx = re.compile(rx)
        hits = [(k, v) for k, v in d.items() if rx.search(v)]
        print(f'{c}: {reg}, {len(hits)} string(s) in the other register')
        for k, v in hits:
            print(f'  [{k}] -> {v}')
        return

    print(__doc__)

main()
