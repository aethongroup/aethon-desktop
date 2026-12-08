# ORION shell: serve the page from https so camera and mic can be granted

Spec for `todo-01M9B7VG3HFBYABEZ6QWWYBZY3`. Written by the ORION task agent from work it holds uncommitted, against a checkout of `aethon-desktop` that is 191 lines behind main. It is hand-appliable by description, not a patch: the base blob for `MainActivity.java` is not in the repository, so a patch would only apply with fuzz.

## The defect

The wrapper loads the shell from `file:///android_asset/www/index.html`. On a `file://` origin the WebView refuses camera and microphone capture before Android is ever asked, so the person gets the page's own explanation and no permission sheet. `https://appassets.androidplatform.net` is the origin Android provides for exactly this case, and it is a secure context: `window.isSecureContext` is true and `navigator.mediaDevices` exists.

## The unit: three files, and they land together

- `orion-android-src/app/src/main/java/com/aethon/orion/MainActivity.java`
- `orion-android-src/app/src/main/assets/migrate/read.html` (new)
- `orion-android-src/app/src/main/assets/migrate/write.html` (new)

**Landing MainActivity alone loses every saved setting on first launch.** Moving the origin moves `localStorage` with it. Without the two migration pages, the first launch loads a missing page, waits out the 4 second fallback, marks itself migrated and starts with empty storage, which is the exact loss the migration exists to prevent. The language, the theme and every saved setting go silently.

## Change 1: MainActivity.java

Apply by anchor, not by line number. If any anchor named below is missing from main's current file, stop and report rather than guessing where it goes.

### 1a. Two imports

Add beside the existing `android.webkit.*` imports:

```java
import android.webkit.WebResourceResponse;
import androidx.webkit.WebViewAssetLoader;
```

### 1b. Fields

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

### 1c. In `onCreate`, after the WebView is created

Directly after `web.setBackgroundColor(...)` and before `WebSettings s = web.getSettings();`:

```java
        assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();
        web.addJavascriptInterface(new MigrateBridge(), "OrionMigrate");
```

### 1d. `WebChromeClient`: cancel a permission request the page abandoned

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

### 1e. `WebViewClient`: serve the assets, and log the proof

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

### 1f. Load the shell through `startShell()`, and add the console probe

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

### 1g. The migration, three members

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

## Change 2: `app/src/main/assets/migrate/read.html` (new, 527 bytes)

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

## Change 3: `app/src/main/assets/migrate/write.html` (new, 854 bytes)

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

## Behaviour that must be preserved exactly

- **The 4 second fallback.** If the old origin has nothing readable, `startShell` proceeds after 4 s and starts fresh. It must not hang, and it must not leave `migrating` true.
- **The `origin_migrated` flag.** Boolean in the `"orion"` SharedPreferences. Set only in `finishMigration`, i.e. after the write page has run or the fallback fired. Once set, the shell loads directly and the migration pages are never touched again.
- **The console probe.** Behind `--ez aethon_console_probe true` only. Inert otherwise. It exists so a build gate can prove the wrapper forwards `console.log` from the page's own JS context; without it, a wrapper that swallows console and a page that prints nothing look identical.
- **First install is not an error path.** Empty payload, `n = 0`, done, shell loads. That is correct behaviour and the log should say `wrote 0 keys`.

## Note on `app/build.gradle`

`implementation 'androidx.webkit:webkit:1.10.0'` is already on main (it landed with the launcher-icon commit). That line exists only for this work: `WebViewAssetLoader` comes from it. It is not doing anything else, so do not remove it as unused while this todo is open, and do not mistake it for something the icon change needed.

## What is proven and what is not

- **Proven:** the Gradle diagnosis. On Temurin 21.0.13.1 with platform-34, `:app:compileReleaseJavaWithJavac` gave `BUILD SUCCESSFUL in 26s`, and `bash tools/ci/wrapper-compile.sh orion` with a cold `GRADLE_USER_HOME` gave `PASS: orion compiles` in 52 s. That was against the older base.
- **Not proven:** that main as it stands compiles, and that this change compiles on main. The tree the work was written in is 191 lines behind. A runner on main is the only proof of that.

## How to verify on a device

1. Fresh install, launch. Expect in logcat, in order: `origin migration: reading the old file:// storage`, then either `origin migration: wrote N keys into https://appassets.androidplatform.net` (N > 0 after an upgrade from a build that used the app) or `origin migration: nothing readable on the old origin, starting fresh`, then `origin https://appassets.androidplatform.net secure/md/keys={"secure":true,"md":"object","keys":N}`.
2. The two numbers in step 1 must agree: keys read back after migration equal the key count logged by the page.
3. Second launch: no migration lines at all, only the `secure/md/keys=` line. That is the `origin_migrated` flag working.
4. Camera: trigger a capture in the shell. A permission sheet must appear. Before the change, none did.
5. Relaunch with `adb shell am start -n com.aethon.orion/.MainActivity --ez aethon_console_probe true` and confirm `console-gate probe: this line came from the page` reaches logcat.

## Open questions for whoever applies this

- Main's `MainActivity.java` is 191 lines longer than this base. If the WebView setup, the `WebChromeClient` or the `WebViewClient` was restructured, the anchors above need re-siting. Do not apply with fuzz.
- Asset paths are checked and clean: `index.html` in build orion-web-v316 has zero `src="/..."` or `href="/..."` references, so everything resolves relative to `/assets/www/` and the loader's single `/assets/` handler covers it. If a future build introduces a root-absolute path it will 404 on the new origin, because the loader only serves what is under `/assets/`.
- The service worker registers against the new origin at `/assets/www/sw.js` with scope `/assets/www/`. Cached entries are per origin, so the old `file://` caches do not carry over; the first launch on the new origin fetches fresh. That is correct, but it means the first launch after the change is a cold cache and should not be mistaken for a regression.
- `gate/fetch-web.py` belongs to the APK agent. Nothing here needs to change it.
