p = '/tmp/merge/src/apps/cloud-sync.js'
s = open(p).read()
pairs = [
 ("<h3>Two-factor authentication (TOTP)</h3>", "<h3>${t('Two-factor authentication (TOTP)')}</h3>"),
 ("mfaHost.textContent=r.ok?(r.enabled?`Two-factor authentication is ENABLED${r.enabledAt?' since '+new Date(r.enabledAt).toLocaleString():''}. Remaining recovery codes: ${r.remainingRecoveryCodes??0}.`:'Two-factor authentication is disabled.'):`Unable to load MFA status: ${r.reason}`;",
  "mfaHost.textContent=r.ok?(r.enabled?t('Two-factor authentication is enabled')+(r.enabledAt?t(' since ')+new Date(r.enabledAt).toLocaleString():'')+'. '+t('Remaining recovery codes: ')+(r.remainingRecoveryCodes??0)+'.':t('Two-factor authentication is disabled.')):t('Unable to load MFA status: ')+r.reason;"),
 ("mfaHost.textContent=r.ok?'MFA enabled. Save these 10 one-time recovery codes now. They will not be shown again: '+(r.recoveryCodes||[]).join('  '):t('MFA setup failed: ')+r.reason;",
  "mfaHost.textContent=r.ok?t('MFA enabled. Save these 10 one-time recovery codes now. They will not be shown again: ')+(r.recoveryCodes||[]).join('  '):t('MFA setup failed: ')+r.reason;"),
 ("notice=r.ok?'Two-factor authentication disabled.':t('MFA disable failed: ')+r.reason;",
  "notice=r.ok?t('Two-factor authentication disabled.'):t('MFA disable failed: ')+r.reason;"),
 ("mfaHost.textContent=r.ok?'New recovery codes. All previous codes are now invalid; save these codes because they will not be shown again: '+(r.recoveryCodes||[]).join('  '):t('Recovery code rotation failed: ')+r.reason;",
  "mfaHost.textContent=r.ok?t('New recovery codes. All previous codes are now invalid; save these codes because they will not be shown again: ')+(r.recoveryCodes||[]).join('  '):t('Recovery code rotation failed: ')+r.reason;"),
]
for old, new in pairs:
    if old in s:
        s = s.replace(old, new, 1)
    else:
        print('MISS', old[:60])
open(p, 'w').write(s)

# settings: layout names go through t(n) but need dictionary keys
e = '/tmp/merge/scripts/extract.mjs'
s = open(e).read()
add = "  'Auto', 'Classic', 'Orbit', 'Lanes', 'Deck', 'Mosaic', 'Carousel', 'Panels',\n"
s = s.replace("  'Genesis Plaza', 'AETHON Campus', 'Digital Souk',\n", "  'Genesis Plaza', 'AETHON Campus', 'Digital Souk',\n" + add, 1)
open(e, 'w').write(s)
print('done')
