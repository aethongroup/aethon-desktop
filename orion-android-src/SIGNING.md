# ORION Android signing

The ORION APK is signed with a dedicated ORION release key, not a shared one:
an app can only install an update over itself when the new build carries the
same key, so this key has to stay stable for the life of the app.

- keystore file sha256: 7a798854c9f6aa18d4bf54a617d9d21c6488e8a99aa85ee02c9839a64f9b54fe
- certificate SHA-256: D7:79:40:91:DE:8F:72:E5:05:F3:7B:35:FE:34:BD:A7:9B:5B:93:16:FD:C6:89:90:A6:11:ED:2C:01:A8:E1:80
- key: RSA 4096, validity 10000 days, CN=DATUM, OU=ORION, O=DATUM, L=Cairo, C=EG

Wired into this repository's secrets as `ORION_KEYSTORE_BASE64`,
`ORION_KEYSTORE_PASSWORD`, `ORION_KEY_ALIAS` and `ORION_KEY_PASSWORD`.

Backed up, private, in two places: the private repository
`aethongroup/aethon-android-keys` (keystore plus a record file) and the private
Google Drive folder "AETHON Desktop Apps". No password is written here.

If the key is lost, an installed ORION cannot be updated in place: it would
have to be uninstalled and reinstalled with a new key.
