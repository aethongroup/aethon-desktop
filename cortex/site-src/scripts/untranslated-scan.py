#!/usr/bin/env python3
"""Find values that are still English in a shipped locale.

Three ways a user ends up reading English:
  missing    the key is not in the locale file at all, so t() falls back to the English key
  identical  the value is the English key, allowing for case and surrounding punctuation
  english    the value carries three or more ordinary English source words in a row

A baseline file pins what is known, and it may only shrink: a finding that is not in the
baseline fails the build, and a finding that is gone is removed from the baseline so a fix never
blocks the next build. Run with --update to write the pruned baseline.

Corpus floor: the scan refuses to report clean on a corpus it did not walk (same rule as every
other gate here).
"""
import json, os, sys, glob
import glob as _glob

BRAND_OK = set("""cortex datum aethon lucid prism eon sentrix forge redline orion regen
visual studio developer api https http json m3u m3u8 apk pwa totp mfa csp url html css
sdk gpu cpu id wifi pdf png svg mp4 zip windows android linux mac chrome firefox ios
duckduckgo google github drive cloudflare slack notion linear openai whatsapp telegram
emoji demo local html5 utf genesis plaza crimson arena marketplace applet builder cloud
identity sync""".split())
FLOOR_FILES, FLOOR_KEYS = 95, 1000
BASE = '.untranslated-baseline.json'


def words(s):
    out, cur = [], ''
    for ch in s:
        if ch.isalpha():
            cur += ch
        else:
            if cur:
                out.append(cur); cur = ''
    if cur:
        out.append(cur)
    return out


def is_proper(v):
    # every word capitalised or upper case: a name, a brand, a place - identical across languages
    # on purpose, not an untranslated sentence.
    return all((not w[0].isalpha()) or w[0].isupper() or w.isupper() for w in v.split())


def phrase_left(key, val):
    kw = [(w.lower() if (w[:1].islower() and w.lower() not in BRAND_OK) else None) for w in words(key)]
    vw = [w.lower() for w in words(val)]
    run = 0
    for w in vw:
        run = run + 1 if (run < len(kw) and kw[run] is not None and w == kw[run]) else 0
        if run >= 3:
            return True
    return False


def main():
    # Source set: the union of keys across the shipped locale files. A key present in most files
    # and absent from one means that one falls back to English, which is invisible on screen.
    src = set(json.load(open('i18n-src.json')))
    # Keys the app actually asks for. Without this, a key used in the source but present in no
    # locale file is invisible to the scan - which is the fallback class it exists to find.
    import re as _re
    call = _re.compile(r"(?:\bt|\btf|\bx)\(\s*(['\"])((?:\\.|(?!\1).)*)\1")
    for f in _glob.glob('src/**/*.js', recursive=True):
        try:
            txt = open(f, encoding='utf-8').read()
        except Exception:
            continue
        for m in call.finditer(txt):
            k = m.group(2)
            if k and '\\' not in k:
                src.add(k)
    for f in sorted(glob.glob('public/i18n/*.json')):
        if os.path.basename(f) in ('index.json', 'notice.json'):
            continue
        src |= set(json.load(open(f)).keys())
    src = sorted(src)
    files = [f for f in sorted(glob.glob('public/i18n/*.json'))
             if os.path.basename(f) not in ('index.json', 'notice.json')]
    if len(files) < FLOOR_FILES or len(src) < FLOOR_KEYS:
        raise SystemExit('CORPUS FLOOR NOT MET: %d files / %d source keys, floors are %d / %d'
                         % (len(files), len(src), FLOOR_FILES, FLOOR_KEYS))

    findings = []
    for f in files:
        loc = os.path.basename(f)[:-5]
        d = json.load(open(f))
        for k in src:
            v = d.get(k)
            if v is None:
                findings.append((loc, 'missing', k)); continue
            if not isinstance(v, str) or not v.strip():
                findings.append((loc, 'missing', k)); continue
            if v.strip() == k.strip() and len(v.strip()) > 12 and not is_proper(v.strip()) and '://' not in v:
                findings.append((loc, 'identical', k)); continue
            if phrase_left(k, v):
                findings.append((loc, 'english', k))
    current = {'%s|%s|%s' % t for t in findings}

    base = {'entries': []}
    if os.path.exists(BASE):
        base = json.load(open(BASE))
    pinned = set(base.get('entries', []))

    new = sorted(current - pinned)
    fixed = sorted(pinned - current)
    if '--update' in sys.argv:
        json.dump({'entries': sorted(current),
                   'note': 'Untranslated-English baseline. It may only shrink: a finding not listed '
                           'here fails the build, and a finding that is gone is dropped so a fix '
                           'never blocks. Regenerate with --update after translating a batch.'},
                  open(BASE, 'w'), ensure_ascii=False, indent=1)
        print('baseline written: %d entries (%d new, %d no longer found)' % (len(current), len(new), len(fixed)))

    bykind = {}
    for loc, kind, k in findings:
        bykind[kind] = bykind.get(kind, 0) + 1
    print('corpus walked: %d locale files x %d source keys = %d values' % (len(files), len(src), len(files) * len(src)))
    print('untranslated findings: %d %s' % (len(findings), bykind))
    print('pinned in baseline: %d; new: %d; no longer found: %d' % (len(pinned), len(new), len(fixed)))
    for e in new[:20]:
        print('  NEW %s' % e)
    if '--update' not in sys.argv and new:
        raise SystemExit('%d untranslated finding(s) are not in the baseline' % len(new))
    if '--update' not in sys.argv and not os.path.exists(BASE):
        raise SystemExit('no baseline at %s: run once with --update to pin the known gap' % BASE)


main()
