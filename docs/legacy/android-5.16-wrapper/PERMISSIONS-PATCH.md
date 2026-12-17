# Android patch: real permission dialogs for CORTEX

Status: NOT compiled and NOT tested. No Android toolchain exists in the environment this was written
in (no gradle, sdkmanager, adb or javac), so the wrapper agent compiles and tests it. Nothing here is
verified. Line numbers refer to java/MainActivity.java as it stands in this repo (decompiled style).

## 1. AndroidManifest.xml - inside <manifest>, next to the existing uses-permission lines

```xml
<uses-permission android:name="android.permission.CAMERA"/>
<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION"/>
<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION"/>
```

RECORD_AUDIO and REQUEST_DELETE_PACKAGES stay exactly as they are. Nothing else is added: no storage
permission comes back, because the picker is what the user meets.

## 2. onPermissionRequest (currently lines 865-884) - grant camera as well as audio

The current body allows one resource only (audio) and denies everything else, so a camera request from
the page is refused before Android is ever asked. Replace the run() body with this. `pendingPerm` stays
for one request at a time; a second request while one is pending is denied rather than silently
dropped.

```java
public void run() {
    String[] resources = permissionRequest.getResources();
    if (!MainActivity.HOST.equals(permissionRequest.getOrigin().getHost())) {
        permissionRequest.deny();
        return;
    }
    boolean audio = false, video = false;
    for (String r : resources) {
        if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) audio = true;
        else if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) video = true;
        else { permissionRequest.deny(); return; }   // anything else stays refused
    }
    java.util.ArrayList<String> need = new java.util.ArrayList<>();
    if (audio && MainActivity.this.checkSelfPermission("android.permission.RECORD_AUDIO") != 0)
        need.add("android.permission.RECORD_AUDIO");
    if (video && MainActivity.this.checkSelfPermission("android.permission.CAMERA") != 0)
        need.add("android.permission.CAMERA");
    if (need.isEmpty()) {
        permissionRequest.grant(permissionRequest.getResources());
        return;
    }
    if (MainActivity.this.pendingPerm != null) {   // one in flight at a time
        permissionRequest.deny();
        return;
    }
    MainActivity.this.pendingPerm = permissionRequest;
    MainActivity.this.requestPermissions(need.toArray(new String[0]), MainActivity.PERM);
}
```

onRequestPermissionsResult already grants or denies pendingPerm on PERM - it needs no change, and now
covers the camera case too because the same field is used.

## 3. onGeolocationPermissionsShowPrompt - new override, next to onPermissionRequest

```java
@Override
public void onGeolocationPermissionsShowPrompt(final String origin,
        final android.webkit.GeolocationPermissions.Callback callback) {
    if (!MainActivity.HOST.equals(android.net.Uri.parse(origin).getHost())) {
        callback.invoke(origin, false, false);
        return;
    }
    final String[] perms = {"android.permission.ACCESS_FINE_LOCATION", "android.permission.ACCESS_COARSE_LOCATION"};
    if (checkSelfPermission(perms[0]) == 0 || checkSelfPermission(perms[1]) == 0) {
        callback.invoke(origin, true, false);
        return;
    }
    this.pendingGeoOrigin = origin;
    this.pendingGeoCallback = callback;
    requestPermissions(perms, MainActivity.GEO);
}
```

Add `private static final int GEO = 12;` beside PERM, and fields
`private String pendingGeoOrigin; private android.webkit.GeolocationPermissions.Callback pendingGeoCallback;`
In onRequestPermissionsResult, handle `requestCode == GEO` the same way as PERM: invoke the callback
with `grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED`, then null both
fields. Also add `web.getSettings().setGeolocationEnabled(true);` where the WebView is configured, and
`setGeolocationDatabasePath(getFilesDir().getPath())` if the platform requires it.

## 4. Bridge - three methods the web layer already looks for (src/perms.js:38-52)

Inside `class Bridge`, beside the other @JavascriptInterface methods:

```java
@JavascriptInterface
public String permState(String id) {
    String p = permFor(id);
    if (p == null) return "na";
    int r = MainActivity.this.checkSelfPermission(p);
    if (r == 0) return "on";
    // "denied" means denied for good: the OS will not show the dialog again.
    return MainActivity.this.shouldShowRequestPermissionRationale(p) ? "off" : "denied";
}

@JavascriptInterface
public void requestPerm(String id) {
    String p = permFor(id);
    if (p == null) return;
    if (MainActivity.this.checkSelfPermission(p) == 0) return;
    MainActivity.this.requestPermissions(new String[]{p}, MainActivity.PERM);
}

@JavascriptInterface
public void openPermSettings(String id) {
    try {
        android.content.Intent i = new android.content.Intent(
            android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
            android.net.Uri.parse("package:" + MainActivity.this.getPackageName()));
        i.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
        MainActivity.this.startActivity(i);
    } catch (Exception ignored) {}
}

private static String permFor(String id) {
    if ("camera".equals(id)) return "android.permission.CAMERA";
    if ("microphone".equals(id)) return "android.permission.RECORD_AUDIO";
    if ("location".equals(id)) return "android.permission.ACCESS_FINE_LOCATION";
    return null;   // contacts, overlay, battery, usage keep their own existing paths
}
```

`permState` returning "off" for a never-asked permission is deliberate: the web row then offers Allow,
tapping it calls requestPerm, and the real dialog appears. "denied" is what earns the App info line,
which is the only case the user should ever be sent to Settings.

## 5. Web side, already in this repo

src/perms.js now asks through the shell only when the shell really has requestPerm, and otherwise asks
the browser directly; it also exports ensurePerm(id) so a feature can ask at the moment it needs the
permission and learn afterwards whether it was granted or denied for good. Verified on the web build:
tapping Allow on the Camera row calls getUserMedia exactly once. Not verified inside the APK.

## What this does not do

It does not ask everything at first open. On ColorOS a burst of dialogs at launch gets denied by
reflex, so the ask that matters is the one at the moment of use, plus a single retry from the row. The
only first-open ask that should exist is for a permission the app cannot work without, and CORTEX has
none: it opens, browses, and runs every app with no permission at all.
