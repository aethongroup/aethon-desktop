#!/usr/bin/env python3
"""Flag values that are byte-identical to their English key in languages that do not
write in Latin script.

Latin is always allowed inside a value, so an English word left sitting in, say,
Amharic passes the wrong-script check silently. This is the mirror of that rule: for a
non-Latin-script language, a value identical to its key is almost certainly untranslated.

Exempt: single tokens (brands, protocol names, single proper nouns), values with no
letters at all, and a brand allowlist. Counts are kept in a baseline that can only
shrink; the gate fails when a language goes above its baseline.

Usage: i18n_untranslated.py <i18n dir> [--baseline FILE] [--write-baseline] [--export DIR]
"""
import glob, json, os, re, sys, collections

NONLATIN = set("""ar fa ur ps sd ckb ku he yi ru uk bg sr mk be kk ky tg mn
hi mr ne bn as pa gu ta te kn ml si th km lo my ka hy am zh ja ko el""".split())
BRAND = re.compile(r'^(prism|datum|aethon|lucid|orion|sentrix|eon|cortex|forge|mp4|webm|gif|png|jpe?g|webp|svg|pdf|json|api|url|id|h\.?264|h\.?265|aac|wav|m4a|opus|ffmpeg|webgl|webgpu|hdr|fps|4k|8k|ui|ux|ok|cancel|pro|beta)$', re.I)

def letters(s):
    return [c for c in s if c.isalpha()]

BRANDWORD = re.compile(r'datum|prism|aethon|lucid|orion|sentrix|technology group', re.I)
# brand voice, stays in Latin in every language by the product-name rule
STRAPLINES = {'datum presents', 'a product of datum technology group'}

def is_exempt(key):
    k = re.sub(r'<[^>]+>', '', key).strip()
    if not letters(k): return True          # pure numbers, punctuation, times
    if len(k.split()) == 1: return True      # single token: brand, protocol, proper noun
    if BRAND.match(k): return True
    if ' '.join(k.split()).lower() in STRAPLINES: return True
    # a brand strapline ("A PRODUCT OF DATUM TECHNOLOGY GROUP", "DATUM PRESENTS") is
    # brand voice and stays in Latin by the product-name rule, not an untranslated string
    return not letters(BRANDWORD.sub('', k))

def scan(d):
    out = {}
    for f in sorted(glob.glob(os.path.join(d, '*.json'))):
        code = os.path.basename(f)[:-5]
        base = code.split('-')[0].split('_')[0]
        if base not in NONLATIN: continue
        data = json.load(open(f, encoding='utf-8'))
        hits = []
        for k, v in data.items():
            if not isinstance(v, str) or not v.strip(): continue
            if v.strip() != k.strip(): continue
            if is_exempt(k): continue
            hits.append((k, v))
        if hits: out[code] = hits
    return out

def main():
    d = sys.argv[1]
    args = sys.argv[2:]
    baseline_path = None; write = False; export = None
    for i, a in enumerate(args):
        if a == '--baseline': baseline_path = args[i+1]
        elif a == '--write-baseline': write = True
        elif a == '--export': export = args[i+1]
    hits = scan(d)
    counts = {c: len(h) for c, h in hits.items()}
    total = sum(counts.values())
    print('languages checked (non-Latin primary script): %d' % len([1 for f in glob.glob(os.path.join(d,'*.json')) if os.path.basename(f)[:-5].split('-')[0] in NONLATIN]))
    print('languages with untranslated values: %d, values: %d' % (len(counts), total))
    for c, n in sorted(counts.items(), key=lambda x: -x[1])[:10]:
        print('  %-6s %4d  e.g. %r' % (c, n, hits[c][0][0][:52]))
    if export:
        os.makedirs(export, exist_ok=True)
        for c, h in hits.items():
            json.dump({k: v for k, v in h}, open(os.path.join(export, c + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print('exported %d files to %s' % (len(hits), export))
    if baseline_path and write:
        json.dump({'counts': counts, 'total': total}, open(baseline_path, 'w'), indent=1, sort_keys=True)
        print('baseline written: %s' % baseline_path)
    elif baseline_path and os.path.isfile(baseline_path):
        base = json.load(open(baseline_path)).get('counts', {})
        grew = {c: (base.get(c, 0), n) for c, n in counts.items() if n > base.get(c, 0)}
        if grew:
            print('FAIL: untranslated count grew: ' + ', '.join('%s %d->%d' % (c, b, n) for c, (b, n) in grew.items()))
            return 1
        print('OK: every language is at or below its baseline')
    return 0

if __name__ == '__main__':
    sys.exit(main())
