# Locale-review pass over the tail: translate the strings that still carry Latin leftovers,
# one locale per request batch, model llama (instruct). Rules from the parent:
#   - out null means keep the current text, never retry.
#   - a candidate that still carries a Latin leftover by our own check is also kept as is.
#   - the 16 locales already hand-fixed are never touched.
# A cp1252 stdout raises UnicodeEncodeError on the Arabic paths and names these tools print, after the
# work is done and before the record is written. Importing the shared guard keeps the run alive and the
# log readable; tools/ci/lint-utf8-stdout.py fails a new tool that prints non-ASCII text without it.
import sys as _sys
for _stream in (_sys.stdout, _sys.stderr):
    try:
        _stream.reconfigure(encoding='utf-8', errors='backslashreplace')
    except Exception:
        pass
import json, os, re, sys, subprocess, time

SRC = open('/tmp/merge/latinreach.py').read().split('report = {}')[0]
ns = {}
exec(SRC, ns)
ALLOW_TOKENS, TECH, LAT = ns['ALLOW_TOKENS'], ns['TECH'], ns['LAT']

def leftovers(v):
    out = []
    for tok in LAT.findall(v):
        t = tok.strip("-'’.\\u2019")
        if not t or t.lower() in ALLOW_TOKENS:
            continue
        if TECH.match(t):
            continue
        if t.isupper() and len(t) <= 5:
            continue
        out.append(t)
    return out

report = json.load(open('/tmp/merge/latinall.json'))
HAND_DONE = {'el','he','uk','th','fa','sd','ps','yi','ur','ja','ko','zh-CN','zh-TW','ru','hi','ar','de','nl','fr','it','id','hu'}
apply = any('apply' in a for a in sys.argv)
log = {}
WANT = [a for a in sys.argv[1:] if not a.startswith('-')]
for l in (WANT or sorted(report, key=lambda x: -len(report[x]))):
    if not report.get(l) or l in HAND_DONE:
        continue
    keys = []
    for k, t, v in report[l]:
        if k not in keys:
            keys.append(k)
    d = json.load(open('public/i18n/%s.json' % l))
    todo = [k for k in keys if isinstance(d.get(k), str)]
    accepted = nulls = mine_rej = 0
    samples = []
    for i in range(0, len(todo), 200):
        batch = todo[i:i+200]
        # The worker records spend per product, but only for a caller that names itself: without this
        # key CORTEX's translation spend is booked with every other unnamed caller in one bucket.
        payload = json.dumps({"product": "cortex", "source": "en", "target": l, "strings": batch, "model": "llama"})
        open('/tmp/_mp.json', 'w').write(payload)
        j = {'results': []}
        for attempt in range(3):
            r = subprocess.run(['curl', '-s', '-m', '120', '-X', 'POST',
                                'https://datum-tr.aethongroup.workers.dev/translate-instruct',
                                '-H', 'content-type: application/json', '-d', '@/tmp/_mp.json'],
                               capture_output=True, text=True)
            try:
                j = json.loads(r.stdout)
                break
            except Exception:
                if attempt == 2:
                    print(l, 'CALL FAILED', r.stdout[:120], r.stderr[:80])
                else:
                    time.sleep(5)
        for res in j.get('results', []):
            k = res.get('in'); out = res.get('out')
            if k not in d:
                continue
            if not out:
                nulls += 1
                continue
            if leftovers(out):
                mine_rej += 1
                continue
            if apply:
                d[k] = out
            accepted += 1
            if len(samples) < 3:
                samples.append((k[:38], out[:52]))
    if apply and accepted:
        open('public/i18n/%s.json' % l, 'w').write(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
    log[l] = {'attempted': len(todo), 'accepted': accepted, 'null': nulls, 'rejected_by_my_check': mine_rej, 'samples': samples}
    try:
        prev = json.load(open('/tmp/merge/modelpass.json'))
    except Exception:
        prev = {}
    prev[l] = log[l]
    json.dump(prev, open('/tmp/merge/modelpass.json', 'w'), ensure_ascii=False, indent=1)
    print('%-6s attempted %3d accepted %3d null %3d mine_rej %3d' % (l, len(todo), accepted, nulls, mine_rej))
    for s in samples:
        print('        ', s[0], '->', s[1])
print('APPLIED' if apply else 'DRY RUN')
