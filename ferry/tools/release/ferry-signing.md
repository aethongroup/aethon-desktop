# FERRY's signing identity

The APK's certificate is the app's identity. Android installs an update over an existing app only
when the key matches; with a different key it refuses with INSTALL_FAILED_UPDATE_INCOMPATIBLE, which
on the phone reads "App not installed" and leaves the old app in place. **A different key cannot
install over the last.**

Measured on 2026-12-11: three FERRY builds, three different certificates, and the APK sent after the
fix could not install over the one already on the phone. The product looked like it would not open
when in truth the update was refused.

## The identity

    SHA-256  62:A3:B7:1F:2D:E6:B5:EC:CD:67:1C:13:CC:2D:8F:E2:F8:83:16:3F:77:F5:21:1C:19:EE:E8:C4:34:42:80:45
    alias    ferry
    DN       CN=FERRY by DATUM, O=DATUM, C=EG
    keystore 2630 bytes, sha256 d7257cb3677e885f46afe77b653dace735e8f2102534802dcacd72f53fb40645

It lives in the repository secrets `FERRY_KEYSTORE_B64` (base64 of the .jks) and `FERRY_KS_PASS`, and
the workflows restore it before building. This is the key already installed on the owner's phone, so
it is the one that must stay.

## The rules

- `android/build.sh` refuses to build when there is no keystore, unless `FERRY_ALLOW_NEW_KEY=1` is set
  on purpose for the first build of a new app.
- The gate and the release compare the built APK's certificate to the fingerprint above and fail on a
  difference, so a rotated key cannot ship quietly.
- Changing the identity is a decision for the owner, not a build detail: it means every installed copy
  has to be removed by hand first.

## Where the identity-signed build is made

The keystore is a repository secret today. It is moving into the `signing` environment, which allows
**main only**, so a build that runs from the `ferry` branch cannot sign with it - and must not: a branch
can edit its own build script, so a workflow that accepted a branch and handed it the keystore would
hand it to whatever that branch's `build.sh` had become.

The consequences, decided 2026-12-11:

- **Releases are cut on main.** The ferry tree merges to main and the identity-signed APK is built there.
  The merge is its own commit with nothing else in it, so a bisect can find it.
- **A branch run is behaviour proof only.** The gate checks whether `FERRY_KEYSTORE_B64` is present; when
  it is not, it signs with a throwaway key, says so in the log, and skips the certificate comparison
  rather than failing it. What a branch run proves is that the app builds, installs, opens and serves.
  What it cannot prove is the identity, and it no longer pretends to.
- **Never** make a main-dispatched workflow check out the branch in order to sign it. That is the same
  hole wearing a different hat: `build.sh` from the branch would receive the keystore.
