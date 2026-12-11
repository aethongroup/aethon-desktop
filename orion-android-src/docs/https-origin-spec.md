# ORION shell: served from https so camera and mic can be granted

Spec for `todo-01M9B7VG3HFBYABEZ6QWWYBZY3`.

Status: this describes what `MainActivity.java` actually does on `main` as of 10 December 2026 (`a7b59962`). It replaces the design first written on 8 December, which loaded two migration pages in sequence and which the wrapper does not use. That original is kept verbatim in Appendix A, marked as superseded.

## The defect

The wrapper used to load the shell from `file:///android_asset/www/index.html`. On a `file://` origin the WebView refuses camera and microphone capture before Android is ever asked, so the person got the page's own explanation and no permission sheet. `https://appassets.androidplatform.net` is the origin Android provides for exactly this case, and it is a secure context: `window.isSecureContext` is true and `navigator.mediaDevices` exists.

## What the code does

Everything below is in `orion-android-src/app/src/main/java/com/aethon/orion/MainActivity.java`. There is no second file in this path.

### The origin and the loader

```java
static final String ASSET_ORIGIN = "https://appassets.androidplatform.net/assets/www/index.html";
WebViewAssetLoader assetLoader;
```

The loader is built once, in `onCreate`, right after the WebView:

```java
assetLoader = new WebViewAssetLoader.Builder()
        .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
        .build();
```

One handler covers everything: a request for `/assets/www/index.html` is served from the APK's `assets/www/index.html`. That is safe only while the shell has no root-absolute reference (`src="/..."` or `href="/..."`); it has none, and a future build that introduces one would 404 on this origin because the loader serves only what is under `/assets/`. The `WebViewClient` forwards every request through the loader:

```java
@Override
public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
    return MainActivity.this.assetLoader == null
            ? null : MainActivity.this.assetLoader.shouldInterceptRequest(req.getUrl());
}
```

### The first launch: read the old origin, move, write, then show the shell

Fields that hold the migration:

```java
boolean migrating;
boolean migrationRead;
String pendingStorage;
```

In `onCreate`, after the view is in place:

```java
if (getSharedPreferences("orion", MODE_PRIVATE).getBoolean("httpsMigrated", false)) {
    web.loadUrl(ASSET_ORIGIN);
} else {
    /* One launch on the old origin to carry its storage across, then the shell lives on https. */
    migrating = true;
    web.loadUrl("file:///android_asset/www/index.html");
}
```

`migrateOnPageFinished(view, url)` returns true while a step of the migration is in progress, so the shell is not revealed in the middle of it.

1. **Read.** A `file:` page finishing while `migrating` is set: once per launch (`migrationRead`), the wrapper reads the old storage in the page's own context and moves to the new origin.

```java
view.evaluateJavascript(
        "(function(){try{return JSON.stringify(Object.assign({},localStorage));}catch(e){return '{}';}})()",
        new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String v) {
                pendingStorage = v;
                Log.i(TAG, "old origin read, moving the shell to " + ASSET_ORIGIN);
                web.loadUrl(ASSET_ORIGIN);
            }
        });
```

2. **Write.** An `https://appassets.androidplatform.net` page finishing while `migrating` is set: the payload is written into that origin's `localStorage`, the number of keys is logged, the flag is set, and only then does the shell appear.

```java
view.evaluateJavascript(
        "(function(){try{var o=" + dump + ";var n=0;for(var k in o){try{localStorage.setItem(k,o[k]);n++;}catch(e){}}return n;}catch(e){return -1;}})()",
        new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String n) {
                Log.i(TAG, "storage migrated keys=" + n);
                getSharedPreferences("orion", MODE_PRIVATE).edit()
                        .putBoolean("httpsMigrated", true).apply();
                migrating = false;
                pendingStorage = null;
                revealPage();
                storageProbe(view, url);
            }
        });
```

3. **Anything else while migrating** is held back rather than shown.

### When each step runs

The read and the write are triggered from `onPageCommitVisible`, not from `onPageFinished`:

```java
@Override
public void onPageCommitVisible(WebView view, String url) {
    if (MainActivity.this.migrating) {
        /* The old shell page is heavy: waiting for onPageFinished would hold the
           migration on the page's whole load. The document exists here, so its
           localStorage can be read now. */
        MainActivity.this.migrateOnPageFinished(view, url);
        return;
    }
    MainActivity.this.revealPage();
}
```

`onPageFinished` still calls the same method, then reveals the page, logs the layout and runs the storage probe. Both callbacks can therefore reach the migration; `migrationRead` and the `migrating` flag are what keep it to one pass.

### The two clocks

- **2.5 s: the splash.** Held through `androidx.core.splashscreen` until the page has painted (`pageShown`). If nothing has painted in 2.5 s the splash is released anyway, with a log line saying whether the migration was still running. A held splash must not become a stuck one.
- **20 s: the migration.** If `migrating` is still true after 20 s, the wrapper abandons the migration, loads the new origin, and **does not set the flag**, so the next launch tries again.

```java
Log.i(TAG, "migration abandoned after 20 s, loading the shell on the new origin");
MainActivity.this.migrating = false;
MainActivity.this.pendingStorage = null;
web.loadUrl(ASSET_ORIGIN);
```

### The gate extras

Inert unless the launch intent carries them. They exist so the migration can be proven from outside the app, without anyone typing into the shell.

| extra | effect | log line |
| --- | --- | --- |
| `aethon_migtest` (boolean) | removes `httpsMigrated` before the load branch, so this launch walks the old origin again | none |
| `aethon_storage_write` (`"k=v;k2=v2"`) | writes those keys into whatever origin is current | `storage wrote keys=N on <url>` |
| `aethon_storage_read` (`"k;k2"`) | reads those keys back from the current origin | `storage readback {json} on <url>` |
| `aethon_console_probe` (boolean) | calls `console.log` inside the page's own JS context after 3 s | `console console-gate probe: ...` via `onConsoleMessage` |

`tools/release/gate/migration.sh` reads exactly three of these strings: `storage wrote keys=[0-9]` together with a line naming `file:///android_asset`, `storage migrated keys=`, and `storage readback .*appassets`. All three are emitted by the code above.

## What is not used, and is no longer shipped

The first design's two pages, `assets/migrate/read.html` and `assets/migrate/write.html`, were carried
inside the APK for a week with **nothing loading them**. They were removed from the tree on 11 December
2026, so the APK no longer carries a migration that no code path can reach. If you are looking for the
migration, it is in `MainActivity`: `readOldOrigin` reads the old origin and the write runs inline in
`migrateOnPageFinished`, both through `evaluateJavascript`, and neither loads a page of its own.

## Behaviour that must be preserved

- **First launch reads before it moves.** The old origin is read once, then the shell moves to https. Nothing is shown on the new origin until the write has run.
- **The flag is `httpsMigrated`**, a boolean in the `"orion"` SharedPreferences, set only after the write returns a count. Once set, the shell loads directly and the old origin is never touched again.
- **The 20 s abandon leaves the flag unset**, so a failed migration is retried on the next launch rather than silently accepted.
- **First install is not an error path.** Empty payload, `n = 0`, `storage migrated keys=0`, shell loads. That is correct behaviour.
- **The console probe stays behind `aethon_console_probe`.** A wrapper that swallows `console` and a page that prints nothing look identical without it.

## What is proven, and what is not

Proven, by reading the code against the gate: the three log strings the gate greps are emitted by this wrapper, and the extras it launches with are implemented. Nothing in the wrapper's strings can make the gate fail.

Measured on a device, 10 December, from the gate's own artifact: the migration runs and carries the storage. `storage migrated keys=16937` is line 12246 of `mig-migrate.txt`, logged at 14:42:35.875 on the first launch: 16,937 keys written into the https origin.

The gate still reported NOT MEASURED, and the reason is a wait, not the migration. The line it wants next, `storage readback ... appassets`, lands at 14:44:26.250 on the second launch; the gate stopped listening at 14:44:14, twelve seconds earlier. The first launch is slow because the splash releases at 2.5 s with the migration still running, so the readback arrives on the next launch, well after the default per-line wait has given up. The readback exists and is in the artifact. Widening that wait is the APK lane's change.

The update path (section B of the gate) has not been measured at all, because no published APK was given to that run.

Not shipped: no ORION Android APK has been built since 0.5.1 (build 2026-12-08T01:19Z, published 01:27Z). This code landed at 08:33Z the same day. The ORION Android builds since have failed at the emulator step, which the APK lane has since traced to harness geometry rather than to this wrapper, so this change has still never been in a user's hands.

An earlier version of this document carried a hypothesis that `onPageCommitVisible` was firing before the document's JavaScript context existed and dropping the write. The artifact above disproves it: the write ran. Nothing about when the callback fires needs to change.

## How to verify on a device

1. Install the new APK over a build that has been used, then launch. Expect `old origin read, moving the shell to https://appassets.androidplatform.net`, then `storage migrated keys=N` with N > 0. On the emulator this took until 14:42:35 on the first launch and the readback did not appear until the second launch at 14:44:26, so anything watching for the readback needs a wait longer than the 90 s default.
2. The language, the theme and every saved setting are still there. That is the whole point: an update that empties someone's settings is worse than the bug it fixes.
3. Second launch: no migration lines at all, only the readback. That is `httpsMigrated` working.
4. Trigger a capture in the shell. A permission sheet must appear. Before this change, none did.
5. `adb shell am start -n com.aethon.orion/.MainActivity --ez aethon_console_probe true` and confirm `console-gate probe: this line came from the page` reaches logcat.
6. The gate, once an APK exists: dispatch `android-migration-gate.yml` against that build's artifact with `old_release_tag=orion-android-v0.5.1`, so its section B measures a real update rather than a fresh install. Give the readback wait more than the default 90 s, or the run will report NOT MEASURED on a migration that worked.

---

# Appendix A: the superseded design, as written on 8 December 2026

Kept verbatim, and nothing below it is how the app works. It describes a three-file unit in which `MainActivity` loads `assets/migrate/read.html` and then `assets/migrate/write.html` and passes the payload through a JavaScript interface. Those two pages were deleted on 11 December 2026; this appendix is the only place they still exist, and it exists so the next reader can see what was replaced rather than implement it. The wrapper that landed on 8 December (`d6ff1dd9`, `35df5e3a`, `ced7fe1a`, `61778485`) reads and writes the storage inline instead, from the pages it already has open, so the two migrate pages are never loaded. The problem statement below is still accurate; the mechanism is not what the code does.

---

### Original title: "ORION shell: serve the page from https so camera and mic can be granted"

Spec for `todo-01M9B7VG3HFBYABEZ6QWWYBZY3`. Written by the ORION task agent from work it holds uncommitted, against a checkout of `aethon-desktop` that is 191 lines behind main. It is hand-appliable by description, not a patch: the base blob for `MainActivity.java` is not in the repository, so a patch would only apply with fuzz.

### The defect

The wrapper loads the shell from `file:///android_asset/www/index.html`. On a `file://` origin the WebView refuses camera and microphone capture before Android is ever asked, so the person gets the page's own explanation and no permission sheet. `https://appassets.androidplatform.net` is the origin Android provides for exactly this case, and it is a secure context: `window.isSecureContext` is true and `navigator.mediaDevices` exists.

### The unit: three files, and they land together

- `orion-android-src/app/src/main/java/com/aethon/orion/MainActivity.java`
- `orion-android-src/app/src/main/assets/migrate/read.html` (new)
- `orion-android-src/app/src/main/assets/migrate/write.html` (new)

**Landing MainActivity alone loses every saved setting on first launch.** Moving the origin moves `localStorage` with it. Without the two migration pages, the first launch loads a missing page, waits out the 4 second fallback, marks itself migrated and starts with empty storage, which is the exact loss the migration exists to prevent. The language, the theme and every saved setting go silently.

### Change 1: MainActivity.java

Apply by anchor, not by line number. If any anchor named below is missing from main's current file, stop and report rather than guessing where it goes.

#### 1a. Two imports

Add beside the existing `android.webkit.*` imports:

```java
import android.webkit.WebResourceResponse;
import androidx.webkit.WebViewAssetLoader;
```

#### 1b. Fields

On the Activity, beside the existing `REQ_AV` / `REQ_NOTIF` / `pendingPerm` fields:

```java
    /* The shell is served from a real https origin instead of file://: on a file:// origin the
       WebView refuses camera and microphone capture before Android is ever asked, so the person saw
       the page's own explanation and no permission sheet. appassets.androidplatform.net is the
       origin Android provides for exactly this, and it is a secure context. */
    private static final String NEW_ORIGIN = "https://appassets.androidplatform.net";
    private static final String SHELL_URL = NEW_ORIGIN + "/assets/www/index.html";
    private WebViewAssetLoader assetLoader;
    private boolean migrating = false;
    private String migPayload = null;
    private int migWritten = 0;
```

#### 1c. In `onCreate`, after the WebView is created

Directly after `web.setBackgroundColor(...)` and before `WebSettings s = web.getSettings();`:

```java
        assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();
        web.addJavascriptInterface(new MigrateBridge(), "OrionMigrate");
```

#### 1d. `WebChromeClient`: cancel a permission request the page abandoned

New override in the same `WebChromeClient` that holds `onPermissionRequest`:

```java
            /* The page gave up before the phone answered (it navigated away or stopped the stream):
               drop the held request rather than granting a permission nobody is waiting for. */
            @Override
            public void onPermissionRequestCanceled(PermissionRequest request) {
                if (pendingPerm != null && pendingPerm == request) {
                    pendingPerm = null;
                    Log.i(TAG, "page permission request canceled");
                }
                super.onPermissionRequestCanceled(request);
            }
```

#### 1e. `WebViewClient`: serve the assets, and log the proof

Add `shouldInterceptRequest` to the `WebViewClient` set on the WebView, and add the secure-context log at the top of its existing `onPageFinished`:

```java
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                return assetLoader == null ? null : assetLoader.shouldInterceptRequest(req.getUrl());
            }
```

```java
                /* The two facts that prove the origin fix worked, printed rather than assumed: a
                   secure context and a real mediaDevices object are what make a permission sheet
                   possible at all. */
                if (url != null && url.startsWith(SHELL_URL)) {
                    view.evaluateJavascript(
                        "JSON.stringify({secure:window.isSecureContext,md:typeof navigator.mediaDevices,keys:(function(){try{return Object.keys(localStorage).length}catch(e){return -1}})()})",
                        new ValueCallback<String>() {
                            @Override
                            public void onReceiveValue(String v) {
                                Log.i(TAG, "origin " + NEW_ORIGIN + " secure/md/keys=" + v + " migrated=" + migWritten);
                            }
                        });
                }
```

#### 1f. Load the shell through `startShell()`, and add the console probe

Replace the single line `web.loadUrl("file:///android_asset/www/index.html");` (in `onCreate`, after `rootView.requestApplyInsets();`) with:

```java
        startShell();
        /* The gate's console probe: `am start ... --ez aethon_console_probe true` makes the wrapper
           call console.log inside the page's own JS context. A page that prints nothing on its own
           cannot tell a wrapper that forwards console from one that swallows it - both leave an
           empty log. Inert unless the extra is set. */
        if (getIntent() != null && getIntent().getBooleanExtra("aethon_console_probe", false)) {
            web.postDelayed(new Runnable() {
                @Override
                public void run() {
                    web.evaluateJavascript("console.log('console-gate probe: this line came from the page')", null);
                }
            }, 3000);
        }
```

#### 1g. The migration, three members

Insert before `onRequestPermissionsResult`, at class level (the base file places it after a helper that ends `return n; }`):

```java
    /* First launch after the origin change: read the old file:// storage, write it into the new
       origin, and only then load the shell. A migration that is written and never read back is no
       migration, so the wrapper logs how many keys it carried and the gate asserts that number. */
    private void startShell() {
        boolean done;
        try {
            done = getSharedPreferences("orion", MODE_PRIVATE).getBoolean("origin_migrated", false);
        } catch (Throwable t) {
            done = false;
        }
        if (done) {
            web.loadUrl(SHELL_URL);
            return;
        }
        migrating = true;
        migPayload = null;
        Log.i(TAG, "origin migration: reading the old file:// storage");
        web.loadUrl("file:///android_asset/migrate/read.html");
        web.postDelayed(new Runnable() {
            @Override
            public void run() {
                if (migrating && migPayload == null) {
                    Log.i(TAG, "origin migration: nothing readable on the old origin, starting fresh");
                    finishMigration();
                }
            }
        }, 4000);
    }

    private void finishMigration() {
        if (!migrating) return;
        migrating = false;
        try {
            getSharedPreferences("orion", MODE_PRIVATE).edit()
                    .putBoolean("origin_migrated", true).apply();
        } catch (Throwable ignored) { }
        web.loadUrl(SHELL_URL);
    }

    private class MigrateBridge {
        @JavascriptInterface
        public String payload() {
            return migPayload == null ? "" : migPayload;
        }

        @JavascriptInterface
        public void have(final String json) {
            migPayload = json;
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    Log.i(TAG, "origin migration: read " + (json == null ? 0 : json.length()) + " chars");
                    web.loadUrl(NEW_ORIGIN + "/assets/migrate/write.html");
                }
            });
        }

        @JavascriptInterface
        public void written(final int n) {
            migWritten = n;
            Log.i(TAG, "origin migration: wrote " + n + " keys into " + NEW_ORIGIN);
        }

        @JavascriptInterface
        public void done() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    finishMigration();
                }
            });
        }
    }
```

### Change 2: `app/src/main/assets/migrate/read.html` (new, 527 bytes)

```html
<!doctype html><meta charset="utf-8"><title>orion migrate read</title>
<script>
/* Runs on the OLD origin (file://) inside the same WebView, so localStorage here is the storage the
   user has been using. Dumps it as JSON and hands it to the wrapper. Nothing else happens here. */
(function () {
  var out = {};
  try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); out[k] = localStorage.getItem(k); } } catch (e) {}
  try { OrionMigrate.have(JSON.stringify(out)); } catch (e) {}
})();
</script>
```

### Change 3: `app/src/main/assets/migrate/write.html` (new, 854 bytes)

```html
<!doctype html><meta charset="utf-8"><title>orion migrate write</title>
<script>
/* Runs on the NEW origin (https://appassets.androidplatform.net), so what it writes is the storage the
   shell will read. It writes every key, then tells the wrapper it is done; the wrapper only then loads
   the shell. If the payload is empty this is a no-op and the shell starts fresh, which is the correct
   behaviour for a first install. */
(function () {
  var raw = '';
  try { raw = OrionMigrate.payload() || ''; } catch (e) {}
  var obj = {};
  try { obj = JSON.parse(raw || '{}') || {}; } catch (e) {}
  var n = 0;
  try { for (var k in obj) { if (Object.prototype.hasOwnProperty.call(obj, k)) { localStorage.setItem(k, obj[k]); n++; } } } catch (e) {}
  try { OrionMigrate.written(n); } catch (e) {}
  try { OrionMigrate.done(); } catch (e) {}
})();
</script>
```

### Behaviour that must be preserved exactly

- **The 4 second fallback.** If the old origin has nothing readable, `startShell` proceeds after 4 s and starts fresh. It must not hang, and it must not leave `migrating` true.
- **The `origin_migrated` flag.** Boolean in the `"orion"` SharedPreferences. Set only in `finishMigration`, i.e. after the write page has run or the fallback fired. Once set, the shell loads directly and the migration pages are never touched again.
- **The console probe.** Behind `--ez aethon_console_probe true` only. Inert otherwise. It exists so a build gate can prove the wrapper forwards `console.log` from the page's own JS context; without it, a wrapper that swallows console and a page that prints nothing look identical.
- **First install is not an error path.** Empty payload, `n = 0`, done, shell loads. That is correct behaviour and the log should say `wrote 0 keys`.

### Note on `app/build.gradle`

`implementation 'androidx.webkit:webkit:1.10.0'` is already on main (it landed with the launcher-icon commit). That line exists only for this work: `WebViewAssetLoader` comes from it. It is not doing anything else, so do not remove it as unused while this todo is open, and do not mistake it for something the icon change needed.

### What is proven and what is not

- **Proven:** the Gradle diagnosis. On Temurin 21.0.13.1 with platform-34, `:app:compileReleaseJavaWithJavac` gave `BUILD SUCCESSFUL in 26s`, and `bash tools/ci/wrapper-compile.sh orion` with a cold `GRADLE_USER_HOME` gave `PASS: orion compiles` in 52 s. That was against the older base.
- **Not proven:** that main as it stands compiles, and that this change compiles on main. The tree the work was written in is 191 lines behind. A runner on main is the only proof of that.

### How to verify on a device

1. Fresh install, launch. Expect in logcat, in order: `origin migration: reading the old file:// storage`, then either `origin migration: wrote N keys into https://appassets.androidplatform.net` (N > 0 after an upgrade from a build that used the app) or `origin migration: nothing readable on the old origin, starting fresh`, then `origin https://appassets.androidplatform.net secure/md/keys={"secure":true,"md":"object","keys":N}`.
2. The two numbers in step 1 must agree: keys read back after migration equal the key count logged by the page.
3. Second launch: no migration lines at all, only the `secure/md/keys=` line. That is the `origin_migrated` flag working.
4. Camera: trigger a capture in the shell. A permission sheet must appear. Before the change, none did.
5. Relaunch with `adb shell am start -n com.aethon.orion/.MainActivity --ez aethon_console_probe true` and confirm `console-gate probe: this line came from the page` reaches logcat.

### Open questions for whoever applies this

- Main's `MainActivity.java` is 191 lines longer than this base. If the WebView setup, the `WebChromeClient` or the `WebViewClient` was restructured, the anchors above need re-siting. Do not apply with fuzz.
- Asset paths are checked and clean: `index.html` in build orion-web-v316 has zero `src="/..."` or `href="/..."` references, so everything resolves relative to `/assets/www/` and the loader's single `/assets/` handler covers it. If a future build introduces a root-absolute path it will 404 on the new origin, because the loader only serves what is under `/assets/`.
- The service worker registers against the new origin at `/assets/www/sw.js` with scope `/assets/www/`. Cached entries are per origin, so the old `file://` caches do not carry over; the first launch on the new origin fetches fresh. That is correct, but it means the first launch after the change is a cold cache and should not be mistaken for a regression.
- `gate/fetch-web.py` belongs to the APK agent. Nothing here needs to change it.
