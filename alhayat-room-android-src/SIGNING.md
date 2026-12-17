# Al-Hayat signing identity

Any build of this app that a phone is expected to install over an existing one must be signed with the
same key as the build already published. Android refuses an update whose signature differs, so a build
signed with anything else installs only after an uninstall, and an uninstall takes the person's data
with it.

The key itself is not in this repository and never should be. What is here is the identity to check
against.

## The identity

Read out of the published APK itself, not from memory or from a note:

| field | value |
| --- | --- |
| certificate SHA-256 | `1B:D0:EC:C5:01:87:14:E5:BE:4D:E4:C0:65:5D:4C:A6:B8:73:07:1B:C1:1A:D1:32:BE:A0:B9:87:FB:69:D6:97` |
| subject | `O=DATUM, CN=DATUM Al-Hayat` |
| read from | `AlHayat-2.5.0-f81c58cc.apk`, `META-INF/CERT.RSA` |

## The check

```sh
unzip -p AlHayat.apk META-INF/CERT.RSA > /tmp/cert.p7
openssl pkcs7 -inform DER -in /tmp/cert.p7 -print_certs -out /tmp/cert.pem
openssl x509 -in /tmp/cert.pem -noout -fingerprint -sha256
```

The printed fingerprint must be the one above, character for character, before the build goes anywhere
near a phone that already has Al-Hayat on it.

## Where the key lives

It exists as a repository secret in the private Al-Hayat build repository, which means a runner there
can use it and nobody can read it back: GitHub secrets are write-only. There is no copy to recover from
the secret if the original file is lost, and a new key means one uninstall on every phone that already
has the app.
