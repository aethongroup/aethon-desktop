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

## One key, three products

This key is not PRISM's own. It is the AETHON shared Android signing identity, and more than one
product is signed with it. Checked on 2026-12-06 by printing the public certificate fingerprints of
each stored keystore (workflow `keyid.yml`, run 47652702828) and of the published APKs:

| Stored as | Alias | Certificate SHA-256 |
|---|---|---|
| `FORGE_KEYSTORE_B64` (signs FORGE, PRISM and Sentrix) | `sentrix` | `FA:3E:A5:0E:A7:48:47:AC:9A:01:2D:FF:F9:0D:55:36:0C:59:C1:1C:54:53:57:26:C7:FE:74:FF:A3:94:4E:76` |
| `LUCID_KEYSTORE_BASE64` (LUCID only) | `lucid-0fa8baa1e374` | `E3:FF:86:77:E9:1B:09:1A:F5:3B:E5:24:36:37:34:A8:DA:EE:03:7B:D3:7E:25:E4:D5:8C:29:35:AD:05:24:5F` |
| `ORION_KEYSTORE_BASE64` (ORION only) | `orion-3bd14d122478` | `D7:79:40:91:DE:8F:72:E5:05:F3:7B:35:FE:34:BD:A7:9B:5B:93:16:FD:C6:89:90:A6:11:ED:2C:01:A8:E1:80` |

The certificate on the published `PRISM-Android-1.0.60.apk` is `fa3ea50e...4e76`, which is the
`FORGE_KEYSTORE_B64` key. So PRISM is signed with the key that also signs FORGE and Sentrix. The
secret is named after FORGE because FORGE's build was set up first; the name is not a statement
about which products use it. Nothing about the build changed because of this: the APKs were always
signed this way, the secret was just stored under a name that hid it.

**A leak of this key is a leak for all three products at once.** Anyone holding it can publish an
update that installs over the existing installs of FORGE, PRISM and Sentrix. It is one credential,
not three.

## Policy for new products

- Every new product gets its own key from the start, generated for that product.
- No new product is ever signed with an existing key, and this key is never copied into a new
  project or reused as a starting point.
- Existing products keep the key they have. Splitting this one now would break updates for every
  copy already installed, so the split is not worth doing and must not be attempted.

LUCID and ORION already follow this: each has its own keystore and its own certificate, listed
above.

## How a PRISM APK is built now

PRISM's Android APKs up to 1.0.60 were assembled in an agent sandbox, outside CI, from the native
project on branch `gate-prism-android-149` (`prism149-src`), signed with a working copy of this
keystore. From 1.0.61 on, the build is `.github/workflows/prism-build-android.yml`, parameterised by
`payload_tag`, `base_tag`, `tag`, `version` and `version_code`. It takes the published base APK,
swaps only `assets/index.html` and `assets/sw.js` for the payload's, patches `versionName` and
`versionCode` in the compiled manifest in place, and re-signs with this key. It refuses to publish
unless the base and the result are both signed with `fa3ea50e...`, the `versionCode` is higher than
the base's, every other entry in the APK is byte-identical to the base, and the APK installs over
the base on an emulator. A change to the native shell (dex, manifest structure, resources) still
needs the real Gradle project, not this repack.
