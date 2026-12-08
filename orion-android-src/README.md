# ORION for Android

The Android app source for ORION. Built with the Gradle wrapper and the Android Gradle plugin; the
WebView payload is fetched at build time by `gate/fetch-web.py`.

## Before you build

- **JDK 17 or newer.** The Android Gradle plugin 8.2.1 refuses to run on Java 11 and says so:
  `Android Gradle plugin requires Java 17 to run. You are currently using Java 11.` That message
  points at the IDE, `JAVA_HOME` and `gradle.properties`, and none of them is usually the problem -
  the machine is simply on the wrong JDK. Check with `java -version` before you look anywhere else.
- **Android SDK platform 34 and build-tools 34.0.0**, with `ANDROID_HOME` (or `ANDROID_SDK_ROOT`)
  pointing at the SDK. Without it Gradle stops at "SDK location not found".
- The Gradle distribution is downloaded on the first run of `./gradlew`, so the first build needs
  network access and takes noticeably longer than the ones after it.

## Build

```sh
# the task the wrapper-compile check runs on every push
./gradlew --no-daemon :app:compileReleaseJavaWithJavac

# an installable release APK - signing is in SIGNING.md
./gradlew --no-daemon :app:assembleRelease
```

Verified 2026-12-08 on Temurin 21.0.13.1 with platform-34 and build-tools 34.0.0:
`:app:compileReleaseJavaWithJavac` finishes `BUILD SUCCESSFUL` in about 26 s from a cold Gradle home,
and `bash tools/ci/wrapper-compile.sh orion` from the repository root prints `PASS: orion compiles`.
