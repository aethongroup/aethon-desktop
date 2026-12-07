Sentrix Android 2.2.2 (DATUM stage 1)

Built from the same app sources that shipped in 2.2.0/2.2.1, with the in-app update
host moved from aethon-dl to datum-dl and a version bump (versionCode 10, versionName
2.2.2). Class list of the built dex matches the shipped 2.2.0 dex exactly (15 classes,
none added or removed); the only changed constant is the download host.

Build: sh build.sh   (JDK 17 + Android SDK build-tools 34 + platform android-34)
