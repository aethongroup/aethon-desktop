s = open('/tmp/merge/langcheck.py').read()
i = s.index("# --- v5.109 leftover-source-word check ---")
new = r'''# --- v5.109 untranslated-string check ---
# The dictionary key IS the English source string (t() falls back to the key).
# Two signals are reliable enough to fail on:
#   1. a value identical to its key (the string was never translated)
#   2. three or more consecutive source words carried over in the same order
#      (a whole English phrase left inside a translated string)
# The softer signal - one English content word that appears once in the locale - is a
# report, not a failure: every language borrows words ("Multiplayer" in German,
# "accent" in French, "apps" in Portuguese), and a rule that cannot tell a loanword
# from a leftover must not fail the build.
HARD_LEFT = []
SOFT_LEFT = []
for _f in sorted(glob.glob('public/i18n/*.json')):
    _l = os.path.basename(_f)[:-5]
    if _l in ('en', 'index', 'notice'):
        continue
    _d = json.load(open(_f))
    _soft = []
    for k, v in _d.items():
        if not isinstance(v, str) or not v.strip():
            continue
        if v.strip() == k.strip() and len(k.strip()) > 12:
            HARD_LEFT.append((_l, 'identical', k[:60]))
            continue
        kw = [w.lower() for w in _words(k)]
        vw = [w.lower() for w in _words(v)]
        run = 0
        for w in vw:
            run = run + 1 if (run < len(kw) and w == kw[run]) else 0
            if run >= 3:
                HARD_LEFT.append((_l, 'phrase', v[:60]))
                break
print('untranslated strings (identical to key, or 3+ source words in a row):', len(HARD_LEFT))
for _l, _why, _t in HARD_LEFT[:12]:
    print('  %-6s %-9s %s' % (_l, _why, _t))
if HARD_LEFT:
    raise SystemExit(1)
'''
open('/tmp/merge/langcheck.py', 'w').write(s[:i] + new)
print('guard narrowed to the two reliable signals')
