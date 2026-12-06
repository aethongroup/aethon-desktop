# LUCID Android release signing

The APK published as `com.aethon.lucid` is signed with one permanent key. Every future version has to
be signed with the same key, or Android refuses to install it over the app already on a phone.

- Keystore: `lucid-release.keystore` (PKCS12, RSA 4096, 10000 days)
- SHA-256 of the keystore file: `2839b32cee0dcde4df44dd956c643b851abc629a252dbc61168b5731059d242a`
- The keystore, its alias and its passwords are **not** in this repository. They live in two private
  places and in four repository secrets used by `.github/workflows/lucid-build-android.yml`:
  `LUCID_KEYSTORE_BASE64`, `LUCID_KEYSTORE_PASSWORD`, `LUCID_KEY_ALIAS`, `LUCID_KEY_PASSWORD`.

## Checking a copy is intact

```
sha256sum lucid-release.keystore
# must print 2839b32cee0dcde4df44dd956c643b851abc629a252dbc61168b5731059d242a
```

If the hash matches, the copy is the same key. If it does not, that copy is not the LUCID key.

## What losing the key would mean

The app can never be updated in place again. A new key means a new app under a new package, and the
chats on the phone do not come with it. The key is kept, not regenerated.
