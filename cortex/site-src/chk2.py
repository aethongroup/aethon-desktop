import json
d = json.load(open('/tmp/merge/public/i18n/ar.json'))
for k in ['System Control Center', 'CORTEX runtime diagnostics and maintenance', 'Subsystem health',
          'Maintenance', 'Active processes', 'Restore points', 'Two-factor authentication (TOTP)',
          'Mosaic', 'Panels', 'Responding', 'Prune old processes']:
    print(repr(k[:45]), '->', repr(d.get(k)))
