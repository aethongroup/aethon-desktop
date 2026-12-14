# Al-Hayat's Android signing key is a lineage, not a setting

Decided 12 Dec 2026, after a phone that had a 2.5.0-era build could not install 2.7.4 and could say
only «التطبيق ليس مثبتًا».

## What happened

Two keys signed Al-Hayat's Android packages under one package name, `com.datum.alhayat`.

| build | versionCode | certificate (SHA-256) |
|---|---|---|
| 2.5.0, handed over 9 and 10 December | 16 | `1B:D0:EC:C5:…:FB:69:D6:97` |
| 2.6.13 and later, including 2.7.4 | 20613, 20704 | `AE:DE:E8:43:…:4C:15:09:99` |

Android refuses to replace an installed app with one signed by a different key. So the 2.7.4
package downloaded, hashed, and then died at the install step on that phone, and the installer's
dialog said only that the app was not installed.

Two publish paths existed and they disagreed. `tools/alhayat-publish.sh` pinned `1B:D0:EC:C5` and
refused anything else. `alhayat-android-publish.yml` - the path that actually published 2.6.13 and
2.7.4 - pinned nothing. The product shipped on the key its own local script forbade.

## The decision

The canonical key is `AE:DE:E8:43:…:4C:15:09:99`: the key the publish workflow builds with and the
one the live feed points at.

There is no re-sign with the old key, now or later. The old keystore is not on any machine we hold,
and even if it were, re-signing would rescue one phone and strand every copy on the newer lineage.
One key serves one lineage, so the lineage that exists is the one we keep.

The one-time cost falls on any phone carrying a 2.5.0-era build: uninstall once, install the current
package, and every update installs normally from then on. Work saved on the server is untouched.

## Where the rule lives

`alhayat-android-src/publish/accepted-signer.txt` names the one certificate. Both publish paths read
it - the workflow refuses before the digest is made, and the local script refuses before it sets
anything - and `tools/android/check-signer.sh` is the check: exit 1 for a different signer, exit 3
for could-not-measure, and both fail the step. A check that could not run is not a pass.

Changing that line is a decision with a price for every installed copy. It belongs in a commit of
its own that says why, never in a build trying to get out.

## What a person sees now

The updater reports the step and a short code rather than a raw exception, and the page turns that
into one sentence naming the step. A key mismatch is read off the downloaded package before the
installer is asked, so it can say the one useful thing: uninstall once, and if the app is not in the
app list, another account on the phone has it, so the uninstall has to be for all users.
