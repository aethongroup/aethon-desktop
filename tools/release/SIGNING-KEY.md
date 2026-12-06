# The Android signing key

Every Android APK this repo publishes is signed with one key. It cannot be replaced: an APK signed
with a different key cannot install over an app that is already on someone's phone, so a lost or
changed key means every existing install has to be uninstalled before it can update. Treat this
file as the record that lets the next person verify a build without hunting through secrets.

## Identity

| | |
|---|---|
| Keystore file | `sentrix-release.jks` (JKS, 2,634 bytes) |
| Keystore sha256 | `cc14c8aed8162909354273fbf19aad07d3b0ea7a95dbb84f3ef4609b10c6c21f` |
| Key alias | `sentrix` |
| Certificate SHA-256 | `FA:3E:A5:0E:A7:48:47:AC:9A:01:2D:FF:F9:0D:55:36:0C:59:C1:1C:54:53:57:26:C7:FE:74:FF:A3:94:4E:76` |
| Valid | 2026-11-28 to 2054-04-15 |
| Key algorithm | RSA 2048 |

## Where it lives

- GitHub Actions secrets on `aethongroup/aethon-desktop`: `FORGE_KEYSTORE_B64` (the keystore,
  base64), `FORGE_KEYSTORE_PASSWORD`, `FORGE_KEY_ALIAS`. These are the durable copy; CI signs
  from them and nothing else.
- No keystore file is committed to any branch in this repo, and none should be.
- An agent sandbox may hold a working copy while a build is in progress. That copy is disposable.

**Known weakness, on the record:** the keystore and its password are stored in the same place, so
losing that one store loses both and the keystore alone cannot sign anything. An independent
second copy is worth having; until one exists, this is a single point of failure and should be
described that way.

## Verifying a build against this key

```
apksigner verify --print-certs LUCID.apk | grep -i 'SHA-256 digest'
```

The digest must equal the certificate SHA-256 above. The Android build workflow asserts this
before it publishes and fails the job rather than shipping an APK that cannot update an installed
copy.

## Verifying the stored secret still holds this key

Run the `Keystore identity check` workflow (`keystore-check.yml`) by hand. It decodes the stored
secret on a fresh runner and prints the keystore sha256, the entry count and the certificate
fingerprint, so a recovery can be tested instead of assumed. Expected: one `PrivateKeyEntry`,
keystore sha256 `cc14c8ae...`, certificate fingerprint `FA:3E:A5:0E:...`.
