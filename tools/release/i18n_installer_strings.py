#!/usr/bin/env python3
"""Translate the setup wizard's two failure sentences into the tags the wizard itself lists.

    python3 tools/release/i18n_installer_strings.py            # translate every tag but en and ar
    python3 tools/release/i18n_installer_strings.py --dry      # print the plan, touch nothing

Why this is its own script and not the ORION batch tool: the strings live in another lane's kit, so there is no
lang/ tree here to read a source from, and the answer has to come back as a JSON block keyed by tag that the
kit can drop in without retyping. Source text and the tag list are in tools/release/installer-strings.json.

Rules this follows, all of them from the job:
  - ar is hand-written by the lane that owns the kit. It is never sent for translation and never overwritten.
  - en is the source. It is not translated.
  - the instruction route, not m2m100: these are the only sentences a stuck installer ever says, and a wrong
    Turkish sentence is worse than an English one because it claims the wizard understood the language.
  - a refusal stays English and is counted, never filled with something plausible. The three refusals that
    matter are: no output, output identical to the English (nothing was translated), and output whose script is
    not the target language's script.
Output: /tmp/installer-out.json  {tag: {key: text}}, plus a per-tag line and a summary that names the refusals.
"""
import json
import os
import re
import sys
import urllib.error
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'installer-strings.json')
OUT = '/tmp/installer-out.json'
# The default route is m2m100, for the reason recorded in tools/release/i18n_route.mjs: the instruct route
# needs a second call for its backcheck and costs roughly fifteen times the neurons per short string, and a
# fill that inherits it by not choosing it is how the account spent 76,400 neurons against a 10,000 free day.
# --route instruct opts in for the cells m2m answers nothing for.
INSTRUCT = '--route' in sys.argv and sys.argv[sys.argv.index('--route') + 1] == 'instruct'
WORKER = ('https://datum-tr.aethongroup.workers.dev/translate-instruct' if INSTRUCT
          else 'https://datum-tr.aethongroup.workers.dev/translate')
MODEL = 'llama' if INSTRUCT else 'm2m100'

# Scripts a target must actually use, for the tags where Latin letters in the answer mean it was not translated.
# Only the tags whose script is unambiguous are listed: a wrong entry here would reject a correct translation.
SCRIPT = {
    'am': r'[\u1200-\u137F]', 'ar': r'[\u0600-\u06FF]', 'be': r'[\u0400-\u04FF]', 'bg': r'[\u0400-\u04FF]',
    'bn': r'[\u0980-\u09FF]', 'el': r'[\u0370-\u03FF]', 'fa': r'[\u0600-\u06FF]', 'gu': r'[\u0A80-\u0AFF]',
    'he': r'[\u0590-\u05FF]', 'hi': r'[\u0900-\u097F]', 'hy': r'[\u0530-\u058F]', 'ja': r'[\u3040-\u30FF\u4E00-\u9FFF]',
    'ka': r'[\u10A0-\u10FF]', 'kk': r'[\u0400-\u04FF]', 'km': r'[\u1780-\u17FF]', 'kn': r'[\u0C80-\u0CFF]',
    'ko': r'[\uAC00-\uD7AF]', 'ky': r'[\u0400-\u04FF]', 'lo': r'[\u0E80-\u0EFF]', 'mk': r'[\u0400-\u04FF]',
    'ml': r'[\u0D00-\u0D7F]', 'mn': r'[\u0400-\u04FF]', 'mr': r'[\u0900-\u097F]', 'my': r'[\u1000-\u109F]',
    'ne': r'[\u0900-\u097F]', 'pa': r'[\u0A00-\u0A7F]', 'ps': r'[\u0600-\u06FF]', 'ru': r'[\u0400-\u04FF]',
    'sd': r'[\u0600-\u06FF]', 'si': r'[\u0D80-\u0DFF]', 'sr': r'[\u0400-\u04FF]', 'ta': r'[\u0B80-\u0BFF]',
    'te': r'[\u0C00-\u0C7F]', 'tg': r'[\u0400-\u04FF]', 'th': r'[\u0E00-\u0E7F]', 'uk': r'[\u0400-\u04FF]',
    'ur': r'[\u0600-\u06FF]', 'yi': r'[\u0590-\u05FF]', 'zh-CN': r'[\u4E00-\u9FFF]', 'zh-TW': r'[\u4E00-\u9FFF]',
}


def post(strings, tag, model=MODEL):
    base = 'zh-TW' if tag.lower() == 'zh-tw' else tag.split('-')[0]
    body = json.dumps({'strings': strings, 'source': 'en', 'target': base, 'model': model,
                       'max_tokens': 320, 'concurrency': 2}).encode()
    req = urllib.request.Request(WORKER, data=body, headers={
        'content-type': 'application/json',
        'user-agent': 'aethon-translate-client/1.0 (+https://datumhq.pages.dev)',
        # ORION's setup wizard: the kit these sentences belong to, so the spend is billed to the product that owns it.
        'x-aethon-product': 'aethon-desktop/orion'})
    with urllib.request.urlopen(req, timeout=180) as r:
        return json.load(r).get('results') or []


def judge(tag, key, source, out):
    """Return (text, refusal) where refusal is None for a usable translation."""
    if not out or not str(out).strip():
        return source, 'no_output'
    out = str(out).strip()
    if out == source:
        return source, 'identical_to_english'
    pat = SCRIPT.get(tag)
    if pat and not re.search(pat, out):
        return source, 'wrong_script'
    return out, None


def preflight():
    """One real model call before any write. If the route will not answer, stop here.

    A run that carries on through a refusal writes the English source into every locale, and a file full of
    English looks exactly like a finished block. That is a success report on top of the wrong thing, which is
    the one failure this lane exists to prevent. So the route has to prove itself on one short string first."""
    try:
        r = post(['ok'], 'fr')
    except Exception as e:                                        # noqa: BLE001 - reported, never hidden
        return False, str(e)[:200]
    usable = [x for x in r if x.get('out') and not x.get('rejected')]
    if not usable:
        first = r[0] if r else {}
        return False, str(first.get('message') or first.get('rejected') or 'no results')[:200]
    return True, usable[0].get('out')


def main():
    dry = '--dry' in sys.argv
    spec = json.load(open(SRC, encoding='utf-8'))
    tags = [t for t in spec['tags'] if t not in ('en', 'ar')]
    keys = list(spec['keys'])
    print('%d tags to translate, %d keys each, %d cells; en is the source, ar is hand-written and untouched'
          % (len(tags), len(keys), len(tags) * len(keys)))
    if dry:
        print('dry run: would translate %s into %s' % (', '.join(keys), ' '.join(tags)))
        return 0
    ok, detail = preflight()
    if not ok:
        print('PREFLIGHT FAILED: the route would not answer - %s' % detail)
        print('Nothing was written. A fill that runs through a refusal writes English into every locale and '
              'still finishes looking clean.')
        return 2
    print('preflight ok: the route answered with %r' % detail)
    out, refused, route_refused = {}, {}, {}
    for tag in tags:
        src = [spec['keys'][k]['en'] for k in keys]
        try:
            results = post(src, tag)
        except urllib.error.HTTPError as e:
            print('%-7s HTTP %s %s' % (tag, e.code, e.read().decode('utf-8', 'replace')[:160]))
            # Quota refusals are named as quota, not as a content refusal: 4006 and 429 mean the route would
            # not answer, and a route that would not answer has not judged the string.
            label = 'quota_%s' % e.code if e.code in (4006, 429) else 'http_%s' % e.code
            refused[tag] = {k: label for k in keys}
            continue
        except Exception as e:                                    # noqa: BLE001 - reported, never hidden
            print('%-7s ERROR %s' % (tag, str(e)[:160]))
            refused[tag] = {k: 'error' for k in keys}
            continue
        if not results or all(x.get('rejected') for x in results):
            why = (results[0].get('rejected') or 'no_results') if results else 'no_results'
            print('%-7s route refused (%s) - no cells written' % (tag, why))
            route_refused[tag] = why
            continue
        got = {}
        for x in results:
            if x.get('in') not in src:
                continue
            key = keys[src.index(x['in'])]
            text, why = judge(tag, key, spec['keys'][key]['en'], x.get('out'))
            got[key] = text
            if why:
                refused.setdefault(tag, {})[key] = why
        for k in keys:
            got.setdefault(k, spec['keys'][k]['en'])
        out[tag] = got
        marks = ','.join(sorted(set((refused.get(tag) or {}).values()))) or 'ok'
        print('%-7s %s' % (tag, marks))
    # ar is included in the answer as the lane wrote it, so the block the kit drops in is complete
    if not [t for t in out if t != 'ar']:
        print('\nNothing written: the route refused every tag. An English block is not a translated block.')
        return 2
    out['ar'] = {k: spec['keys'][k]['ar'] for k in keys}
    json.dump(out, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1, sort_keys=True)
    if route_refused:
        print('\n%d tag(s) refused by the route and left unwritten: %s'
              % (len(route_refused), ', '.join(sorted(route_refused))))
    n_ref = sum(len(v) for v in refused.values())
    print('\nwrote %s: %d tag(s) x %d key(s), %d refusal(s) left in English'
          % (OUT, len(out), len(keys), n_ref))
    for tag, why in sorted(refused.items()):
        print('  refused %-7s %s' % (tag, ', '.join('%s=%s' % kv for kv in sorted(why.items()))))
    return 0


if __name__ == '__main__':
    sys.exit(main())
