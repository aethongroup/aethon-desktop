# How IDENT's Android builds are numbered

Decided 2026-12-12, by the user's agent, because the Android lane could not cut a build at all.

## The rule

    store build   versionName = the product's number            (sentrix-desk-src/package.json)
    channel build versionName = the product's number + one patch
    versionCode   = major*10000 + minor*100 + patch, for each of those names
    the product's number therefore steps by TWO per Android release

Both numbers are derived inside `.github/workflows/ident-android.yml`. Nothing types them: a dispatch
that gives a different store number is refused, and a dispatch that gives a channel number at all is
refused because it is derived.

## Why

Two APKs of one product, one for the store and one that updates itself, cannot share a versionName.
`vc_full` has to be above `vc_store` so either installs over the other, and `tools/check-versioncode.py`
requires each APK's versionCode to equal the derivation from its own versionName. With one shared
versionName both derive the same code, so the lane could satisfy one rule or the other and never both.

Before 2026-12-11 the lane took both versionNames as dispatch inputs and the operator typed the next
number; that is how 2.2.31 (Android), 2.2.24 (Windows and Linux) and 2.2.16 (macOS) existed at once.
The fix for that was to stop typing the number. The fix for the collision is to derive the channel
build's number from the product's, which is what this file records.

## What to expect

A release reads like this:

| release | store build | channel build |
| --- | --- | --- |
| 1st | 2.2.32 / 20232 | 2.2.33 / 20233 |
| 2nd | 2.2.34 / 20234 | 2.2.35 / 20235 |

The next product number after a cut is the store build's number plus two. A person installing from
GitHub sees the channel build's number, which is one patch above the product's, and that is the only
place the two disagree.
