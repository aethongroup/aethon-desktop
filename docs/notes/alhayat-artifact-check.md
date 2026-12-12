# What can be proved about the Al-Hayat APK without a phone

Written 12 Dec 2026, for the 2.7.4 package published as `alhayat-android-v2.7.4`.

There is no adb in the agent sandboxes, so the device proof is the device lane's. Everything below is
read out of the published package itself and can be repeated anywhere the file can be downloaded.

```
curl -sSL -o AlHayat-2.7.4.apk \
  https://github.com/aethongroup/aethon-desktop/releases/download/alhayat-android-v2.7.4/AlHayat-2.7.4.apk
sha256sum AlHayat-2.7.4.apk        # fe6fcdcf0f7493ed9ae5c7e3c1d68fa7a79ed5c0324b83a8813bf28875499464
unzip -q AlHayat-2.7.4.apk -d apkx
sha256sum apkx/assets/app.html     # 5ec26d6a0a2c4670873c7b8116dc407a2f748915bd911d6a9d86806b70cf1913
cat apkx/assets/build-identity.json
grep -c webdebug apkx/classes.dex  # 1: the gated devtools socket is in the built app
grep -c KeepAlive apkx/classes.dex # 0: the foreground service is not
openssl pkcs7 -inform DER -in apkx/META-INF/CERT.RSA -print_certs | openssl x509 -outform DER \
  | sha256sum | tr 'a-f' 'A-F'
```

Measured on 2.7.4:

- the package's sha256 is the one the release lane's feed names
- `assets/app.html` is byte-identical to the page the live site serves
- `assets/build-identity.json` names the page stamp, the payload sha, the workflow and the run id
- the dex contains `webdebug` and `setWebContentsDebuggingEnabled` (the gate) and no `KeepAlive`,
  no `FirebaseMessagingService`, no `onMessageReceived` (the push path)
- the signing certificate is
  `AE:DE:E8:43:D1:21:25:58:70:62:55:B4:71:F4:06:06:F6:85:74:B1:43:F5:1B:E0:6C:6C:09:89:4C:15:09:99`,
  the key generated in this repository, subject `C=EG, O=DATUM, CN=Al-Hayat`

What none of this proves: that the app installs, opens, and is in the shared document on a real
phone. That is `tools/device/alhayat_glass_run.sh`, which needs adb and a device and says NOT
MEASURED when it does not have them.
