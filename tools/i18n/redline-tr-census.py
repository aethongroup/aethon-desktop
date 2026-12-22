#!/usr/bin/env python3
"""Measure REDLINE's own translation surface: the Kotlin dictionaries in the Android app.

    python3 tools/i18n/redline-tr-census.py --file ../overdrive/android/app/src/main/java/group/aethon/overdrive/Tr.kt
    python3 tools/i18n/redline-tr-census.py --fixtures

WHY. REDLINE's 95 languages are not in a web dictionary. They are an object Tr in the Android app whose
MAPS are keyed by language tag, with the English text as the key and Tr.t(s) as the lookup. A census that
counts pack directories therefore reads REDLINE as zero languages - a number somebody acts on, and the
kind that gets a working system ordered for a rewrite. This measures the surface in the shape it is in
rather than rewriting it into a pack format: it works, it has RTL and a picker, and the shape is the app's.

WHAT IT COUNTS. One row per language map: the tag, how many English keys it carries, and how many cells in
it fall back to English (a key English has that this map does not). Hand-written maps are named rather
than guessed - the flag defaults to ar, and every map it does not name is reported as machine, because
that is what the fleet's own record says the rest are.

It reads both shapes the maps are written in: `private val DE = mapOf(` and `private val DE by lazy { mapOf(`,
the second being the one the real file uses for every map but the first.

WHAT IT CANNOT DO. It reads the source, not the app: a map that is present but wrong reads as present.
It cannot tell a hand-written value from a machine one inside a map - that is a per-cell question the
Kotlin file does not answer. And it only understands the two shapes the object can take (a mapOf inline
after a tag, or a named val referenced from MAPS); a third shape exits 3 rather than reporting a number
it did not measure.

EXIT. 0 measured; 3 nothing was read (no file, or no maps found in it).
"""
import argparse, json, os, re, sys

TAG_MAP = re.compile(r'"([A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*)"\s+to\s+mapOf\s*\(')
NAMED_MAP = re.compile(r'(?:val|var)\s+([A-Za-z_][A-Za-z0-9_]*)\s*(?::[^=]+)?=\s*mapOf\s*\(')
# `private val ES by lazy { mapOf(` - the delegation the real file uses for every map but the first, so a
# reader that only knows `val X = mapOf(` finds one map in a file of ninety-five and reports it as the surface.
NAMED_LAZY = re.compile(r'(?:val|var)\s+([A-Za-z_][A-Za-z0-9_]*)\s+by\s+lazy\s*\{\s*mapOf\s*\(')
TAG_REF = re.compile(r'"([A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*)"\s+to\s+([A-Za-z_][A-Za-z0-9_]*)')
PAIR = re.compile(r'"((?:[^"\\]|\\.)*)"\s+to\s+"((?:[^"\\]|\\.)*)"')


def block(text, start):
    """The text inside the paren that opens at or after `start`, to its matching close."""
    i = text.index('(', start)
    depth, j = 0, i
    while j < len(text):
        c = text[j]
        if c == '"':
            j += 1
            while j < len(text):
                if text[j] == '\\':
                    j += 2
                    continue
                if text[j] == '"':
                    break
                j += 1
        elif c == '(':
            depth += 1
        elif c == ')':
            depth -= 1
            if depth == 0:
                return text[i + 1:j]
        j += 1
    return text[i + 1:]


def maps_in(text):
    """{tag: {english: value}} from the two shapes the object can take."""
    named = {}
    for m in NAMED_MAP.finditer(text):
        named[m.group(1)] = block(text, m.end() - 1)
    for m in NAMED_LAZY.finditer(text):
        named.setdefault(m.group(1), block(text, m.end() - 1))
    out = {}
    for m in TAG_MAP.finditer(text):
        body = block(text, m.end() - 1)
        out[m.group(1)] = dict(PAIR.findall(body))
    for m in TAG_REF.finditer(text):
        tag, ident = m.group(1), m.group(2)
        if tag in out or ident not in named:
            continue
        out[tag] = dict(PAIR.findall(named[ident]))
    return out


def measure(path, hand):
    text = open(path, encoding='utf-8', errors='replace').read()
    maps = maps_in(text)
    if not maps:
        return None
    keys = set()
    for d in maps.values():
        keys |= set(d)
    rows = []
    for tag in sorted(maps):
        have = maps[tag]
        missing = [k for k in keys if k not in have]
        rows.append({'tag': tag, 'keys': len(have), 'fallback': len(missing),
                     'origin': 'hand-written' if tag in hand else 'machine',
                     'sample_fallback': missing[:3]})
    return {'file': path, 'maps': len(rows), 'english_keys': len(keys),
            'cells': len(rows) * len(keys),
            'fallback_cells': sum(r['fallback'] for r in rows),
            'hand_written': [r['tag'] for r in rows if r['origin'] == 'hand-written'],
            'rows': rows}


FIXTURE = '''object Tr {
    private val arMap = mapOf(
        "Open" to "\u0641\u062a\u062d",
        "Save" to "\u062d\u0641\u0638",
        "Close" to "\u0625\u063a\u0644\u0627\u0642",
    )
    private val deMap by lazy { mapOf(
        "Open" to "\u00d6ffnen",
        "Save" to "Speichern",
    ) }
    val MAPS: Map<String, Map<String, String>> = mapOf(
        "ar" to arMap,
        "de" to deMap,
        "fr" to mapOf(
            "Open" to "Ouvrir",
            "Save" to "Enregistrer",
            "Close" to "Fermer",
        ),
    )
}
'''


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--file', default='../overdrive/android/app/src/main/java/group/aethon/overdrive/Tr.kt')
    ap.add_argument('--hand-written', default='ar')
    ap.add_argument('--fixtures', action='store_true')
    ap.add_argument('--json', action='store_true')
    a = ap.parse_args()
    hand = {x.strip() for x in a.hand_written.split(',') if x.strip()}

    if a.fixtures:
        import tempfile
        d = tempfile.mkdtemp()
        p = os.path.join(d, 'Tr.kt')
        open(p, 'w', encoding='utf-8').write(FIXTURE)
        got = measure(p, hand)
        want = {'maps': 3, 'english_keys': 3, 'cells': 9, 'fallback_cells': 1}
        ok = got and all(got[k] == v for k, v in want.items())
        # a planted key missing from one map must be counted, not smoothed away
        planted = got and [r['tag'] for r in got['rows'] if r['fallback']] == ['de']
        print('fixture: %s (maps %s, keys %s, cells %s, fallback %s, fallback tag %s)' % (
            'ok' if ok and planted else 'FAILED',
            got and got['maps'], got and got['english_keys'], got and got['cells'],
            got and got['fallback_cells'], got and [r['tag'] for r in got['rows'] if r['fallback']]))
        return 0 if ok and planted else 1

    if not os.path.exists(a.file):
        print('read 0 files: %s does not exist from this lane, so nothing about REDLINE is measured' % a.file)
        return 3
    got = measure(a.file, hand)
    if not got:
        print('read 1 file, found 0 language maps in %s - the shape is not one this tool understands, so it reports no number' % a.file)
        return 3
    if a.json:
        print(json.dumps(got, ensure_ascii=False, indent=1))
        return 0
    print('REDLINE Tr.kt: read 1 file, found %d maps over %d English keys (%d cells)'
          % (got['maps'], got['english_keys'], got['cells']))
    print('  hand-written: %s' % (', '.join(got['hand_written']) or 'none named'))
    print('  cells that fall back to English: %d of %d' % (got['fallback_cells'], got['cells']))
    worst = sorted(got['rows'], key=lambda r: -r['fallback'])[:5]
    print('  most fallback: ' + ', '.join('%s %d' % (r['tag'], r['fallback']) for r in worst))
    for r in got['rows']:
        print('   %-6s %4d keys  %3d fall back  %s' % (r['tag'], r['keys'], r['fallback'], r['origin']))
    return 0


if __name__ == '__main__':
    sys.exit(main())
