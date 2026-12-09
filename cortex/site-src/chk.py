import json
ar = json.load(open('/tmp/merge/public/i18n/ar.json'))
keys = ['System Control Center', 'NETWORK',
        'Quick Builder: pick a template and get a shareable cortex:// address. Saved on this device in this build.',
        'Emerald Gold', 'Enforce (no automatic actions yet)', 'Genesis Plaza',
        'Visual Studio is an early top-down editor; Developer Studio (SDK/API) is a planned milestone.']
for k in keys:
    print(repr(k[:45]), '->', repr(ar.get(k))[:70])
same = [k for k, v in ar.items() if v == k]
print('ar identity count', len(same), 'of', len(ar))
print(same[:30])
