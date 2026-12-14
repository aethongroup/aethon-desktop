# Why opening CORTEX shows a permissions list instead of Android's dialogs

Reported 2026-12-08: «اول ما ادخل مش عايز يقولي الأذونات المطلوبة انا عايز يجيب الأذونات ع طول», and
«ودا في اي تطبيق مش التطبيق دا بس». Checked in the source, not guessed.

## What actually happens

The web app has a working set of asks (src/perms.js: Notification.requestPermission, getUserMedia for
camera and microphone, navigator.geolocation.getCurrentPosition). They are reachable from exactly one
place: tapping Allow on a row in Settings > Permissions (src/apps/settings.js:141 calls renderPerms).
Nothing asks at first open, and nothing asks at the moment a feature needs a permission. So the first
thing a person meets is the list, which is the complaint.

On the Android shell the list cannot even ask. Three gaps, all in the shell:

1. The manifest declares only REQUEST_DELETE_PACKAGES and RECORD_AUDIO (documented in
   OMNIVERSE-android-patches.md, section 1). There is no CAMERA and no ACCESS_FINE_LOCATION or
   ACCESS_COARSE_LOCATION, so Android has nothing to prompt for.
2. MainActivity.onPermissionRequest (java/MainActivity.java:865-880) grants AUDIO_CAPTURE for the app
   origin and denies everything else, so a camera request from the page is refused outright and no
   dialog appears.
3. There is no onGeolocationPermissionsShowPrompt, so a geolocation request is denied silently, and no
   permState / requestPerm / openPermSettings bridge methods, which is what src/perms.js looks for
   (src/perms.js:38-52). With the bridge absent the rows report NOT SUPPORTED and offer no button.

So "declared but never requested" is half the story here: RECORD_AUDIO is declared and is requested
(MainActivity.java:877, from the WebView's own permission request). Camera and location are neither
declared nor requested - they cannot be, until the manifest and the two callbacks exist.

## The fix, in the order it has to happen

1. Manifest: add CAMERA, ACCESS_FINE_LOCATION, ACCESS_COARSE_LOCATION. (No change to RECORD_AUDIO.)
2. MainActivity.onPermissionRequest: allow VIDEO_CAPTURE and AUDIO_CAPTURE for the app origin only,
   asking Android for the matching runtime permission first and holding the WebView request until the
   answer arrives. This is the same pattern the audio path already uses with pendingPerm.
3. MainActivity: add onGeolocationPermissionsShowPrompt, which asks for location and calls
   callback.invoke(origin, allow, false).
4. Bridge: add permState(id), requestPerm(id), openPermSettings(id) so the web permission rows can show
   the real state and can ask again from the action that needs them.
5. Web: ask at first open and again at the moment of use - when the camera app opens, when a voice
   recording starts, when maps or weather needs a fix, when the user turns alerts on - not only from
   Settings. On ColorOS one upfront run of dialogs gets denied by reflex, so the moment-of-use ask is
   the one that sticks. A line pointing at App info stays only for a permission that is permanently
   denied (PERMISSION_DENIED + "don't ask again", i.e. shouldShowRequestPermissionRationale false).

## Status

Nothing above is implemented yet, and none of it is verified. This environment has no Android
toolchain (no gradle, sdkmanager, adb or javac), so an APK cannot be built or tested here; a patch can
be written and must be labelled uncompiled until someone builds it. The web-side part (5) can be
built, deployed and tested here, and it is the half that helps on the web as well as in the shell.
