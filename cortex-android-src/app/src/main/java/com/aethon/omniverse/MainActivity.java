package com.aethon.omniverse;

import android.app.Activity;
import android.app.DownloadManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.UiModeManager;
import android.content.ActivityNotFoundException;
import android.content.BroadcastReceiver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.Drawable;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraManager;
import android.media.AudioManager;
import android.net.Uri;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.util.Log;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewTreeObserver;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

/* loaded from: classes.dex */
public class MainActivity extends Activity {
    static final String HOME = "https://appassets.androidplatform.net/index.html";
    static final String HOOK = "(function(){if(window.__pz)return;window.__pz=1;var oc=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){var a=this;if(a.download&&/^(blob|data):/.test(a.href)){fetch(a.href).then(function(r){return r.blob()}).then(function(b){var fr=new FileReader();fr.onload=function(){var s=String(fr.result),i=s.indexOf(',')+1,d=s.slice(i);OmniApp.begin(a.download,b.type);for(var p=0;p<d.length;p+=786432)OmniApp.chunk(d.slice(p,p+786432));OmniApp.end()};fr.readAsDataURL(b)});return}return oc.apply(this,arguments)}})();";
    static final String HOST = "appassets.androidplatform.net";
    static final int PERM = 8;
    static final int PICK = 7;
    /* Geolocation gets its own request code: the callback it has to answer is a
       GeolocationPermissions.Callback, not a PermissionRequest, so sharing PERM
       would deliver the answer to the wrong object. */
    static final int GEO = 12;
    ValueCallback<Uri[]> chooser;
    Object nativeRef;
    PermissionRequest pendingPerm;
    String pendingGeoOrigin;
    android.webkit.GeolocationPermissions.Callback pendingGeoCallback;
    WebView web;
    /* The opening. The window background is the same layer-list Android's own splash draws - the mark at
       83 dp of ink on the app's fill - and this cover holds it over the page until the page has painted, so
       the mark never disappears and comes back. Run 48018233237 measured the old code: twelve frames of flat
       fill with no mark at all, because onCreate replaced the themed window background with a ColorDrawable. */
    View cover;
    boolean pageShown;          // the platform splash has been released: our own opening is on screen
    boolean webDrawn;           // the WebView has drawn a frame of its own at least once
    /* A frame drawn is not the same fact as a frame drawn after the page painted. The WebView draws
       while it is still empty - that is the draw the 5.16.22 device gate caught - so the reveal asks
       for a draw that is newer than the page's own signal, by counting them. */
    int drawCount;              // every onDraw of the WebView, including the empty ones
    int drawsAtPageReady = -1;  // drawCount when pageReady() arrived; a reveal needs a draw after it
    boolean coverGone;          // and the WebView has a frame, so our opening has come away
    /* Which signal lifted the opening. The 700 ms backstop exists so a cover can never stick, but a
       backstop that fires is not a pass: it is the same defect with a longer timer. So the reveal line
       names its path, and a run that lifted the cover on a clock says so instead of reading green. */
    String revealPath = "none";
    BroadcastReceiver pkgRx = new BroadcastReceiver() { // from class: com.aethon.omniverse.MainActivity.1
        @Override // android.content.BroadcastReceiver
        public void onReceive(Context context, Intent intent) {
            if (MainActivity.this.web == null || intent.getData() == null) {
                return;
            }
            final String str = "window.dispatchEvent(new CustomEvent('omni-apps-changed',{detail:{action:'" + (intent.getAction() == null ? "" : intent.getAction().replace("android.intent.action.PACKAGE_", "").toLowerCase()) + "',package:'" + intent.getData().getSchemeSpecificPart().replace("'", "") + "'}}))";
            MainActivity.this.web.post(new Runnable() { // from class: com.aethon.omniverse.MainActivity.1.1
                @Override // java.lang.Runnable
                public void run() {
                    MainActivity.this.web.evaluateJavascript(str, null);
                }
            });
        }
    };
    boolean immersive = true;
    boolean torch = false;
    String pendingShare = null;

    @Override
    protected void onResume() {
        super.onResume();
        UpdateAnnouncer.announce(this); // the app is the new version; say so here
        Updater.onResume();
        /* A yes that was interrupted by the "install unknown apps" screen is finished here: the
           downloaded APK is kept and handed to the installer the moment the person comes back. */
        Updater.resumePending(this);
    }

    @Override
    protected void onPause() {
        Updater.onPause();
        super.onPause();
    }

    /* loaded from: classes.dex */
    /**
     * Keep Android 12's splash on screen until the page has drawn, so there is one opening and not two.
     *
     * Below Android 12 there is no platform splash to hold, so the wrapper's own first
     * frame is the opening there.
     */
    private void holdSplashUntilPageDraws() {
        android.util.Log.i("CORTEX", "splash hold: SDK_INT=" + android.os.Build.VERSION.SDK_INT);
        if (android.os.Build.VERSION.SDK_INT < 31) {
            return;
        }
        try {
            holdSplash();
            android.util.Log.i("CORTEX", "splash held until the page draws");
        } catch (Throwable t) {
            android.util.Log.i("CORTEX", "splash could not be held: " + t.getClass().getName()
                    + ": " + t.getMessage());
        }
    }

    /* androidx.core.splashscreen, not android.window.SplashScreen: the nested KeepOnScreenCondition
       interface is not in the public SDK (the direct call does not compile, and reflection fails at
       runtime with ClassNotFoundException on an API 34 image), which is why every wrapper so far
       logged "splash could not be held" and no opening was ever actually held. The library is the
       documented way to reach that platform API and it is only used on API 31+, where a platform
       splash exists at all. */
    private void holdSplash() {
        androidx.core.splashscreen.SplashScreen splash =
                androidx.core.splashscreen.SplashScreen.installSplashScreen(this);
        splash.setKeepOnScreenCondition(
                new androidx.core.splashscreen.SplashScreen.KeepOnScreenCondition() {
                    @Override
                    public boolean shouldKeepOnScreen() {
                        return !pageShown;
                    }
                });
    }

    /* Two signals, two different jobs, and mixing them is what made the opening invisible.
       Releasing the platform splash is what puts the app's own opening on screen: the cover draws the same
       mark on the same fill, so that hand-over changes nothing a person can see. Taking the cover away is a
       second event, and it waits for the WebView's own "this content is ready to draw" callback - the
       page's requestAnimationFrame means its renderer painted, not that the compositor has a frame (run
       48096217491 caught one pure #000000 frame in between). Run 48102595592 showed the other half: the
       cover was hidden in the same call that released the splash, so no frame of the app's own opening was
       ever on screen and the strip found 11 to 15 blank frames between the platform splash and the page. */
    private void revealPage() {
        if (this.pageShown) {
            return;
        }
        this.pageShown = true;
        android.util.Log.i("CORTEX", "splash released, the app's own opening is up");
        /* The page's signal releases the platform splash. It does not lift our opening.
           5.16.23's device gate (run 48925508027) is the measurement: the page signalled its paint at
           6291 ms, the cover came away in the same call because a draw had happened after the signal,
           and the glass was one flat colour for 8396 ms afterwards - six samples of it - before
           content arrived at sample seven. A draw is not a presented frame. The opening comes away on
           the compositor's word for a draw newer than the page's paint, or on the ceiling below,
           which names itself so a run can tell "presented" from "gave up". */
        revealWhenDrawn();
        this.web.postDelayed(new Runnable() {
            @Override
            public void run() {
                if (MainActivity.this.coverGone) {
                    return;
                }
                android.util.Log.i("CORTEX", "ceiling: no presented frame 20 s after the page's paint");
                MainActivity.this.revealPath = "ceiling-timeout";
                MainActivity.this.removeCover();
            }
        }, 20000);
    }

    private void revealWhenDrawn() {
        if (this.cover == null) {
            return;
        }
        if (this.web == null || this.web.getParent() == null) {
            /* Not in the tree yet, so there is no frame to wait for. attachWeb() asks again as soon as
               it is, which is the only moment the compositor can answer. */
            return;
        }
        /* Ask for a frame, so the callback below has one to complete on rather than completing on a
           state the WebView already committed while it was empty. */
        this.web.invalidate();
        if (Build.VERSION.SDK_INT >= 23) {
            try {
                this.web.postVisualStateCallback(1L, new WebView.VisualStateCallback() {
                    @Override
                    public void onComplete(long requestId) {
                        /* One rule decides this, and it is this one. The callback is posted after the
                           page's paint signal, and it completes only for a frame the compositor
                           committed after that post - so every completion is a presented frame newer
                           than the paint. The draw counter is a second way of saying the same thing,
                           and the CORTEX lane's counter is now logged here and decides nothing: two
                           rules on one reveal is a build where the counter says presented and the
                           callback says not yet, and the verdict depends on which line runs last. */
                        android.util.Log.i("CORTEX", "the compositor presented a frame (draws=" + MainActivity.this.drawCount + ", at the page's paint=" + MainActivity.this.drawsAtPageReady + ")");
                        onWebDrawn("presented");
                    }
                });
            } catch (Throwable t) {
                android.util.Log.i("CORTEX", "no visual-state callback: " + t.getClass().getName());
            }
        }
        /* No timer here. Run 48114998503 showed what a timer does: the cover came away 700 ms after
           the splash was released because the callback had not completed, and the strip caught a pure
           black frame in the gap. The only other signal is the WebView's own onDraw (see the subclass
           where the WebView is built), and the 8 s timer at the top is the last resort, named as such
           in the log so a run that needed it cannot read as a pass. */
    }

    /** Ask the compositor again, a little later. One callback speaks for the state at the moment it was
        posted, and the page paints after that, so the first answer is often about a frame that predates
        the paint. Bounded by the ceiling in revealPage(), which is the only other way out. */
    private void askAgain() {
        if (this.coverGone || !this.pageShown || this.web == null) {
            return;
        }
        this.web.postDelayed(new Runnable() {
            @Override
            public void run() {
                if (!MainActivity.this.coverGone && MainActivity.this.pageShown) {
                    MainActivity.this.revealWhenDrawn();
                }
            }
        }, 1500);
    }

    /** The last insets the window reported, kept so they can be handed over again once the page can take
        them: the first ones arrive during the first layout, before the document exists. */
    private int lastInsetT = -1, lastInsetR = -1, lastInsetB = -1, lastInsetL = -1;

    private void pushInsetsToPage(int t, int r, int b, int l) {
        lastInsetT = t; lastInsetR = r; lastInsetB = b; lastInsetL = l;
        pushLastInsets();
    }

    private void pushLastInsets() {
        try {
            if (this.web == null || lastInsetT < 0) return;
            final String js = "window.__aethonInsets&&window.__aethonInsets({top:" + lastInsetT
                    + ",right:" + lastInsetR + ",bottom:" + lastInsetB + ",left:" + lastInsetL + "})";
            this.web.post(new Runnable() { public void run() {
                try { MainActivity.this.web.evaluateJavascript(js, null); } catch (Throwable t) {}
            } });
        } catch (Throwable t) {}
    }

    /** The WebView has drawn a frame of its own: take our opening away, once, and say which signal. */
    private void onWebDrawn(String path) {
        this.webDrawn = true;
        /* The insets usually arrive before this frame, and a call into a page that has not drawn yet is
           dropped - PRISM measured exactly that on its own shell. Now that the page takes the numbers, the
           last ones are handed over the moment it can take them. */
        pushLastInsets();
        if (!"presented".equals(path)) {
            /* A draw of the view, not the compositor's word that it is on the glass. Counted and
               logged, never used as the reveal: this is the path that lifted the cover on 5.16.23 and
               left the glass flat for 8396 ms. */
            android.util.Log.i("CORTEX", "a draw is not the reveal (" + path + "); waiting for the compositor");
            return;
        }
        if (this.coverGone) {
            /* Late: the cover is already gone. Worth a line, because it says how late the compositor
               was, and a late signal is how the next run can tell a slow frame from a missing one. */
            android.util.Log.i("CORTEX", "webview drew a frame after the opening was already gone (" + path + ")");
            return;
        }
        if (!this.pageShown) {
            /* Drawn before the splash was released: remember it, and let revealPage() decide. */
            android.util.Log.i("CORTEX", "webview drew a frame before the splash was released (" + path + ")");
            return;
        }
        if (this.drawsAtPageReady >= 0 && this.drawCount <= this.drawsAtPageReady) {
            /* A draw from before the page's paint. Remembered, not used: lifting the opening here is
               what put a black glass on screen for three seconds on the 5.16.22 gate. */
            android.util.Log.i("CORTEX", "webview drew before the page signalled a paint, not the reveal (" + path + ")");
            return;
        }
        this.revealPath = path;
        removeCover();
    }

    /** Take our own opening away, once. */
    private void removeCover() {
        if (this.coverGone) {
            return;
        }
        this.coverGone = true;
        if (this.cover != null) {
            this.cover.setVisibility(View.GONE);
            this.cover = null;
        }
        android.util.Log.i("CORTEX", "page shown, opening removed path=" + this.revealPath);
    }

    /* ---- downloads ------------------------------------------------------------------------------- */
    /* One place that turns a download into a file in Downloads. A failure is not silent: it falls back to
       the system browser so the user still gets the file rather than a dead tap. */
    void enqueueDownload(String url, String userAgent, String contentDisposition, String mimeType) {
        try {
            String name = android.webkit.URLUtil.guessFileName(url, contentDisposition, mimeType);
            android.app.DownloadManager.Request req = new android.app.DownloadManager.Request(Uri.parse(url));
            if (mimeType != null) {
                req.setMimeType(mimeType);
            }
            if (userAgent != null) {
                req.addRequestHeader("User-Agent", userAgent);
            }
            req.setTitle(name);
            req.setDescription(getString(R.string.app_name));
            req.setNotificationVisibility(android.app.DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name);
            android.app.DownloadManager dm = (android.app.DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
            if (dm == null) {
                openInBrowser(url);
                return;
            }
            long id = dm.enqueue(req);
            android.util.Log.i("CORTEX", "download queued id=" + id + " name=" + name);
        } catch (Exception e) {
            android.util.Log.w("CORTEX", "download failed, handing it to the browser: " + e);
            openInBrowser(url);
        }
    }

    void openInBrowser(String url) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (Exception e) {
            android.util.Log.w("CORTEX", "no app could open " + url + ": " + e);
        }
    }

    /* ---- notifications --------------------------------------------------------------------------- */
    static final String CHANNEL = "cortex";

    /* Posts one notification, asking for POST_NOTIFICATIONS first on API 33+ where Android requires it. */
    boolean postNotification(String title, String body) {
        /* Off by the owner's rule of 2026-12-11: no program of ours appears in the notification shade.
           The bridge stays, because the page calls it, and it posts nothing - a page that asks for a
           notification gets a false and carries on. */
        android.util.Log.i("CORTEX", "notification suppressed: " + title);
        return false;
    }

    /* The page's own Notification API, mapped onto the shell. A WebView has no Notification object at all,
       so without this shim every notification the app asks for is an undefined function. */
    /* The page's update panel asks window.aethonDesktop for three things and awaits two of them:
       updateCheck() and updateApply() are Promises, and onUpdateProgress(cb) takes a callback. That name
       belongs to the desktop shell's preload bridge, which an APK does not have - so until now the panel's
       own code path never ran and "Check for updates" did nothing at all. This shim gives the page the
       shape it already expects and leaves the page untouched: the resolvers are stored on window, and the
       Java bridge (AethonUpdater) answers them with one JSON object when it has one. */
    static final String UPDATER_SHIM = "(function(){"
            + "if(!window.AethonUpdater)return;"
            + "window.aethonDesktop={"
            + "updateCheck:function(){return new Promise(function(res){window.__updCheckRes=res;"
            + "try{window.AethonUpdater.check();}catch(e){res({offline:true});}});},"
            + "updateApply:function(){return new Promise(function(res){window.__updApplyRes=res;"
            + "try{window.AethonUpdater.apply();}catch(e){res({ok:false,reason:'bridge'});}});},"
            + "onUpdateProgress:function(cb){window.__updProgressCb=cb;}"
            + "};})();";

    static final String NOTIFY_HOOK = "(function(){if(window.__omniNotify)return;window.__omniNotify=1;"
            + "function has(){try{return OmniNative.permState('notifications')!=='denied'}catch(e){return true}}"
            + "function N(t,o){this.title=t||'';this.body=(o&&o.body)||'';this.tag=(o&&o.tag)||'';"
            + "try{OmniNative.notify(String(this.title),String(this.body))}catch(e){}this.onclick=null}"
            + "N.permission=has()?'granted':'default';"
            + "N.requestPermission=function(){try{OmniNative.requestPerm('notifications')}catch(e){}"
            + "return Promise.resolve(has()?'granted':'denied')};"
            + "N.prototype.close=function(){};"
            + "try{Object.defineProperty(window,'Notification',{value:N,configurable:true,writable:true})}catch(e){window.Notification=N}"
            + "})();";

    class Bridge {
        File file;
        String mime;
        String name;
        OutputStream out;
        Uri uri;

    Bridge() {
        }

        /* The web layer calls these three when the shell has them, and otherwise falls back to asking
           the browser directly - which in a WebView is a refusal with no dialog. permState answers "on",
           "off" or "denied", where "denied" means denied for good and the only cure is App info; that is
           the only case the user should ever be sent to Settings. */
        private String permFor(String id) {
            if ("camera".equals(id)) {
                return "android.permission.CAMERA";
            }
            if ("microphone".equals(id)) {
                return "android.permission.RECORD_AUDIO";
            }
            if ("location".equals(id)) {
                return "android.permission.ACCESS_FINE_LOCATION";
            }
            if ("notifications".equals(id)) {
                return Build.VERSION.SDK_INT >= 33 ? "android.permission.POST_NOTIFICATIONS" : null;
            }
            return null;
        }

        @JavascriptInterface
        public String permState(String id) {
            String p = permFor(id);
            if (p == null) {
                /* Logged, because the page cannot tell a permission this app does not map from a bridge that never
                   answered: both used to render as NOT SUPPORTED with no Allow button, and the CORTEX gate found a
                   Camera row saying exactly that on a package whose manifest declares CAMERA (run 49388125291).
                   One line naming the id and the answer settles which of the two it is on the next gate run. */
                android.util.Log.i("CORTEX", "permState(" + id + ") -> na (no permission mapped for this id)");
                return "na";
            }
            String answer;
            if (MainActivity.this.checkSelfPermission(p) == 0) {
                answer = "on";
            } else {
                answer = MainActivity.this.shouldShowRequestPermissionRationale(p) ? "off" : "denied";
            }
            android.util.Log.i("CORTEX", "permState(" + id + ") -> " + answer + " for " + p);
            return answer;
        }

        @JavascriptInterface
        public void requestPerm(String id) {
            /* What the row asked for, said out loud before anything happens. The gate tapped the Camera
               row's Allow on 2026-12-15 and saw no system sheet; with no line here it could not tell a
               press that never reached the bridge from a request Android answered without showing
               anything, and those two have different fixes. onRequestPermissionsResult already logs the
               answer ("first-run permission ... granted="), so this is the other half of the pair. */
            String p = permFor(id);
            if (p == null) {
                android.util.Log.i("CORTEX", "perm ask(" + id + ") -> no permission is mapped for this id, so nothing was requested");
                return;
            }
            if (MainActivity.this.checkSelfPermission(p) == 0) {
                android.util.Log.i("CORTEX", "perm ask(" + id + ") -> " + p + " is already granted, so no sheet is raised");
                return;
            }
            android.util.Log.i("CORTEX", "perm ask(" + id + ") -> requestPermissions " + p);
            MainActivity.this.requestPermissions(new String[]{p}, MainActivity.PERM);
        }

        /* Downloads from the page. A WebView never hands a blob: URL to DownloadListener, so a[download]
           inside the app writes nothing at all: the button looks like it worked and no file exists. The page
           reads the bytes and passes them here as base64, and they are written into the phone's own Downloads
           folder through MediaStore, which is what every other app on the phone does. Returns true only when
           the bytes are actually written, because the page tells the person what happened from this answer. */
        @JavascriptInterface
        public boolean saveBase64(String name, String mime, String b64) {
            try {
                byte[] bytes = android.util.Base64.decode(b64, android.util.Base64.DEFAULT);
                String safe = (name == null || name.isEmpty()) ? "cortex-download" : name.replace('/', '_');
                java.io.OutputStream stream;
                if (Build.VERSION.SDK_INT >= 29) {
                    android.content.ContentValues cv = new android.content.ContentValues();
                    cv.put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME, safe);
                    cv.put(android.provider.MediaStore.MediaColumns.MIME_TYPE, mime == null ? "application/octet-stream" : mime);
                    cv.put(android.provider.MediaStore.MediaColumns.RELATIVE_PATH, android.os.Environment.DIRECTORY_DOWNLOADS);
                    Uri target = MainActivity.this.getContentResolver().insert(android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                    if (target == null) {
                        Log.w("CORTEX", "download: MediaStore refused a row for " + safe);
                        return false;
                    }
                    stream = MainActivity.this.getContentResolver().openOutputStream(target);
                } else {
                    java.io.File dir = android.os.Environment.getExternalStoragePublicDirectory(android.os.Environment.DIRECTORY_DOWNLOADS);
                    if (dir != null && !dir.exists()) dir.mkdirs();
                    stream = new java.io.FileOutputStream(new java.io.File(dir, safe));
                }
                if (stream == null) {
                    Log.w("CORTEX", "download: no stream for " + safe);
                    return false;
                }
                stream.write(bytes);
                stream.flush();
                stream.close();
                Log.i("CORTEX", "download saved: " + safe + " (" + bytes.length + " bytes)");
                return true;
            } catch (Throwable t) {
                Log.w("CORTEX", "download failed: " + t.getClass().getSimpleName() + ": " + t.getMessage());
                return false;
            }
        }

        @JavascriptInterface
        public void notify(String title, String body) {
            MainActivity.this.postNotification(title, body);
        }

        @JavascriptInterface
        public void openPermSettings(String id) {
            try {
                Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        android.net.Uri.parse("package:" + MainActivity.this.getPackageName()));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                MainActivity.this.startActivity(i);
            } catch (Exception ignored) {
            }
        }

        private void closeQuietly() {
            try {
                if (this.out != null) {
                    this.out.close();
                }
            } catch (Exception e) {
            }
            this.out = null;
        }

        private void toast(final String str) {
            MainActivity.this.runOnUiThread(new Runnable() {
                @Override // java.lang.Runnable
                public void run() {
                    Toast.makeText(MainActivity.this, str, 1).show();
                }
            });
        }

        @JavascriptInterface
        public synchronized void begin(String str, String str2) {
            closeQuietly();
            try {
                beginUnsafe(str, str2);
            } catch (Exception e) {
                closeQuietly();
                toast("Save failed");
            }
        }

        @JavascriptInterface
        public synchronized void chunk(String str) {
            if (this.out == null) {
                return;
            }
            try {
                this.out.write(Base64.decode(str, 0));
            } catch (Exception e) {
                closeQuietly();
                toast("Save failed");
            }
        }

        private void beginUnsafe(String str, String str2) throws Exception {
            this.name = (str == null || str.isEmpty()) ? "OMNIVERSE-export" : str.replaceAll("[\\\\/:*?\"<>|]", "_");
            if (str2 == null || str2.isEmpty()) {
                str2 = "application/octet-stream";
            }
            this.mime = str2;
            if (Build.VERSION.SDK_INT >= 29) {
                ContentValues contentValues = new ContentValues();
                contentValues.put("_display_name", this.name);
                contentValues.put("mime_type", this.mime);
                contentValues.put("relative_path", Environment.DIRECTORY_DOWNLOADS);
                this.uri = MainActivity.this.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, contentValues);
                this.out = MainActivity.this.getContentResolver().openOutputStream(this.uri);
                return;
            }
            File externalFilesDir = MainActivity.this.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
            externalFilesDir.mkdirs();
            this.file = new File(externalFilesDir, this.name);
            this.out = new FileOutputStream(this.file);
        }

        @JavascriptInterface
        public synchronized void end() {
            if (this.out == null) {
                return;
            }
            try {
                this.out.close();
            } catch (Exception e) {
                closeQuietly();
                toast("Save failed");
                return;
            }
            this.out = null;
            final String absolutePath = Build.VERSION.SDK_INT >= 29 ? "Downloads/" + this.name : this.file.getAbsolutePath();
            MainActivity.this.runOnUiThread(new Runnable() { // from class: com.aethon.omniverse.MainActivity.Bridge.1
                @Override // java.lang.Runnable
                public void run() {
                    Toast.makeText(MainActivity.this, "Saved: " + absolutePath, 1).show();
                }
            });
        }
    }

    /* When the current navigation started, wall clock, so the paint line can carry both clocks. */
    static long navWall = 0;
    static long startElapsed = 0;

    /* loaded from: classes.dex */
    class Native {
        Native() {
            MainActivity.startElapsed = android.os.SystemClock.elapsedRealtime();
        }

        /* The page's own first painted frame. The shell holds its opening until this arrives, so the
           hand-over happens on a paint. Run 48090242312 measured what the old signals did: the cover was
           taken away at onPageCommitVisible (the page has a document, not a frame) and again at
           onPageFinished (before the page's boot class is dropped), and the strip caught the empty window
           between them as a frame of flat fill. Neither of those is a paint; this is. */
        @JavascriptInterface
        public void pageReady() {
            MainActivity.this.runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    /* The harness reads "pagepaint ms=" out of logcat and nothing wrote it, so the
                       opening-screen phases were waiting on a line with no producer. This is that
                       producer: the page's own first painted frame, timed from the process start, with
                       the navigation's wall clock beside it so the two clocks can be compared. */
                    long now = System.currentTimeMillis();
                    /* Process.getStartElapsedRealtime is API 24 and minSdk is 23, so below 24 the
                       base is when the bridge was attached instead of when the process started. */
                    long ms;
                    String base;
                    if (android.os.Build.VERSION.SDK_INT >= 24) {
                        ms = android.os.SystemClock.elapsedRealtime()
                                - android.os.Process.getStartElapsedRealtime();
                        base = "start";
                    } else {
                        ms = android.os.SystemClock.elapsedRealtime() - MainActivity.startElapsed;
                        base = "attach";
                    }
                    long nav = MainActivity.navWall > 0 ? MainActivity.navWall : now;
                    android.util.Log.i("CORTEX", "pagepaint ms=" + ms + " wall=" + now
                            + " fp=" + ms + " fcp=" + ms + " navwall=" + nav
                            + " now=" + ms + " base=" + base);
                    android.util.Log.i("CORTEX", "page signalled its first painted frame");
                    /* The page's paint is the trigger, not the reveal: it releases the platform splash so
                       our own opening is on screen, and the cover itself comes away on the WebView's
                       drawn callback. Calling revealWhenDrawn() here skipped the splash release
                       entirely, which would have held the platform splash for the 8 s backstop. */
                    MainActivity.this.drawsAtPageReady = MainActivity.this.drawCount;
                    MainActivity.this.revealPage();
                }
            });
        }

        /**
         * Whether this build has a notification centre at all. The plain build
         * answers false, and its bridge has no notification methods, so the page
         * can say what it is instead of showing a panel that can never fill.
         */
        @JavascriptInterface
        public boolean hasNotificationCentre() {
            return false;
        }

        @JavascriptInterface
        public boolean isTv() {
            return MainActivity.this.isTvDevice();
        }

        @JavascriptInterface
        public boolean hasTouch() {
            return MainActivity.this.getPackageManager().hasSystemFeature("android.hardware.touchscreen");
        }

        @JavascriptInterface
        public String version() {
            try {
                return MainActivity.this.getPackageManager().getPackageInfo(MainActivity.this.getPackageName(), 0).versionName;
            } catch (Exception e) {
                return "2.9.0";
            }
        }

        @JavascriptInterface
        public boolean isLauncher() {
            ResolveInfo resolveActivity = MainActivity.this.getPackageManager().resolveActivity(new Intent("android.intent.action.MAIN").addCategory("android.intent.category.HOME"), 65536);
            return (resolveActivity == null || resolveActivity.activityInfo == null || !MainActivity.this.getPackageName().equals(resolveActivity.activityInfo.packageName)) ? false : true;
        }

        @JavascriptInterface
        public String listApps() throws Exception {
            PackageManager packageManager = MainActivity.this.getPackageManager();
            ArrayList<ResolveInfo> arrayList = new ArrayList(packageManager.queryIntentActivities(new Intent("android.intent.action.MAIN").addCategory("android.intent.category.LAUNCHER"), 0));
            arrayList.addAll(packageManager.queryIntentActivities(new Intent("android.intent.action.MAIN").addCategory("android.intent.category.LEANBACK_LAUNCHER"), 0));
            JSONArray jSONArray = new JSONArray();
            HashSet hashSet = new HashSet();
            for (ResolveInfo resolveInfo : arrayList) {
                String str = resolveInfo.activityInfo.packageName;
                if (!str.equals(MainActivity.this.getPackageName()) && hashSet.add(str)) {
                    JSONObject jSONObject = new JSONObject();
                    jSONObject.put("package", str);
                    jSONObject.put("label", String.valueOf(resolveInfo.loadLabel(packageManager)));
                    jSONObject.put("system", (resolveInfo.activityInfo.applicationInfo.flags & 1) != 0);
                    jSONArray.put(jSONObject);
                }
            }
            ArrayList arrayList2 = new ArrayList();
            for (int i = 0; i < jSONArray.length(); i++) {
                arrayList2.add(jSONArray.getJSONObject(i));
            }
            Collections.sort(arrayList2, new Comparator<JSONObject>() { // from class: com.aethon.omniverse.MainActivity.Native.1
                @Override // java.util.Comparator
                public int compare(JSONObject jSONObject2, JSONObject jSONObject3) {
                    return jSONObject2.optString("label").compareToIgnoreCase(jSONObject3.optString("label"));
                }
            });
            return new JSONArray((Collection) arrayList2).toString();
        }

        @JavascriptInterface
        public String getIcon(String str, int i) {
            if (i < 24 || i > 256) {
                i = 96;
            }
            try {
                Drawable applicationIcon = MainActivity.this.getPackageManager().getApplicationIcon(str);
                Bitmap createBitmap = Bitmap.createBitmap(i, i, Bitmap.Config.ARGB_8888);
                Canvas canvas = new Canvas(createBitmap);
                applicationIcon.setBounds(0, 0, i, i);
                applicationIcon.draw(canvas);
                ByteArrayOutputStream byteArrayOutputStream = new ByteArrayOutputStream();
                createBitmap.compress(Bitmap.CompressFormat.PNG, 100, byteArrayOutputStream);
                return "data:image/png;base64," + Base64.encodeToString(byteArrayOutputStream.toByteArray(), 2);
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public boolean launch(String str) {
            try {
                Intent launchIntentForPackage = MainActivity.this.getPackageManager().getLaunchIntentForPackage(str);
                if (launchIntentForPackage == null) {
                    launchIntentForPackage = MainActivity.this.getPackageManager().getLeanbackLaunchIntentForPackage(str);
                }
                if (launchIntentForPackage == null) {
                    return false;
                }
                launchIntentForPackage.addFlags(268435456);
                MainActivity.this.startActivity(launchIntentForPackage);
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean openBrowser(String str) {
            try {
                if (!BrowserActivity.isWebUrl(str)) {
                    return false;
                }
                Intent intent = new Intent(MainActivity.this, BrowserActivity.class);
                intent.putExtra(BrowserActivity.EXTRA_URL, str);
                MainActivity.this.startActivity(intent);
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean appInfo(String str) {
            try {
                // The page names the package it was built for. The Full build has
                // its own id, so the page's hardcoded name would open the other
                // app's info screen; the running package always wins.
                String pkg = (str == null || str.isEmpty() || str.equals("com.aethon.omniverse"))
                        ? MainActivity.this.getPackageName() : str;
                MainActivity.this.startActivity(new Intent("android.settings.APPLICATION_DETAILS_SETTINGS", Uri.parse("package:" + pkg)).addFlags(268435456));
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean uninstall(String str) {
            try {
                MainActivity.this.startActivity(new Intent("android.intent.action.DELETE", Uri.parse("package:" + str)).addFlags(268435456));
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean openHomeSettings() {
            try {
                MainActivity.this.startActivity(new Intent("android.settings.HOME_SETTINGS").addFlags(268435456));
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean hasAllFilesAccess() {
            return Build.VERSION.SDK_INT >= 30 ? Environment.isExternalStorageManager() : MainActivity.this.checkSelfPermission("android.permission.READ_EXTERNAL_STORAGE") == 0;
        }

        @JavascriptInterface
        public boolean requestAllFilesAccess() {
            return MainActivity.this.askFiles();
        }

        @JavascriptInterface
        public String storageRoot() {
            return Environment.getExternalStorageDirectory().getAbsolutePath();
        }

        @JavascriptInterface
        public String listDir(String str) {
            try {
                if (!hasAllFilesAccess()) {
                    return "";
                }
                if (str == null || str.isEmpty()) {
                    str = storageRoot();
                }
                File[] listFiles = new File(str).listFiles();
                JSONArray jSONArray = new JSONArray();
                if (listFiles == null) {
                    return jSONArray.toString();
                }
                Arrays.sort(listFiles, new Comparator<File>() { // from class: com.aethon.omniverse.MainActivity.Native.2
                    @Override // java.util.Comparator
                    public int compare(File file, File file2) {
                        return file.isDirectory() != file2.isDirectory() ? file.isDirectory() ? -1 : 1 : file.getName().compareToIgnoreCase(file2.getName());
                    }
                });
                for (File file : listFiles) {
                    JSONObject jSONObject = new JSONObject();
                    jSONObject.put("name", file.getName());
                    jSONObject.put("dir", file.isDirectory());
                    jSONObject.put("size", file.length());
                    jSONObject.put("modified", file.lastModified());
                    jSONArray.put(jSONObject);
                }
                return jSONArray.toString();
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public void setImmersive(final boolean z) {
            MainActivity.this.runOnUiThread(new Runnable() { // from class: com.aethon.omniverse.MainActivity.Native.3
                @Override // java.lang.Runnable
                public void run() {
                    MainActivity.this.immersive = z;
                    MainActivity.this.applyImmersive();
                }
            });
        }

        @JavascriptInterface
        public String getVolume(String str) {
            return MainActivity.this.volJson(MainActivity.streamOf(str), str);
        }

        @JavascriptInterface
        public boolean setVolume(String str, int i) {
            try {
                AudioManager audioManager = (AudioManager) MainActivity.this.getSystemService("audio");
                int stream = MainActivity.streamOf(str);
                audioManager.setStreamVolume(stream, Math.round((Math.max(0, Math.min(100, i)) * audioManager.getStreamMaxVolume(stream)) / 100.0f), 0);
                MainActivity.this.emitVolume(str);
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean canWriteSettings() {
            return Settings.System.canWrite(MainActivity.this);
        }

        @JavascriptInterface
        public boolean requestWriteSettings() {
            try {
                MainActivity.this.startActivity(new Intent("android.settings.action.MANAGE_WRITE_SETTINGS", Uri.parse("package:" + MainActivity.this.getPackageName())).addFlags(268435456));
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public int getBrightness() {
            try {
                return Math.round((Settings.System.getInt(MainActivity.this.getContentResolver(), "screen_brightness") * 100.0f) / 255.0f);
            } catch (Exception e) {
                return 50;
            }
        }

        @JavascriptInterface
        public String setBrightness(int i) {
            final int max = Math.max(1, Math.min(100, i));
            try {
                if (canWriteSettings()) {
                    Settings.System.putInt(MainActivity.this.getContentResolver(), "screen_brightness_mode", 0);
                    Settings.System.putInt(MainActivity.this.getContentResolver(), "screen_brightness", Math.round((max * 255.0f) / 100.0f));
                    return "system";
                }
            } catch (Exception e) {
            }
            try {
                MainActivity.this.runOnUiThread(new Runnable() { // from class: com.aethon.omniverse.MainActivity.Native.4
                    @Override // java.lang.Runnable
                    public void run() {
                        WindowManager.LayoutParams attributes = MainActivity.this.getWindow().getAttributes();
                        attributes.screenBrightness = max / 100.0f;
                        MainActivity.this.getWindow().setAttributes(attributes);
                    }
                });
                return "window";
            } catch (Exception e2) {
                return "error";
            }
        }

        @JavascriptInterface
        public boolean setFlashlight(boolean z) {
            try {
                CameraManager cameraManager = (CameraManager) MainActivity.this.getSystemService("camera");
                for (String str : cameraManager.getCameraIdList()) {
                    Boolean bool = (Boolean) cameraManager.getCameraCharacteristics(str).get(CameraCharacteristics.FLASH_INFO_AVAILABLE);
                    if (bool != null && bool.booleanValue()) {
                        cameraManager.setTorchMode(str, z);
                        MainActivity.this.torch = z;
                        return true;
                    }
                }
            } catch (Exception e) {
            }
            return false;
        }

        @JavascriptInterface
        public boolean isFlashlightOn() {
            return MainActivity.this.torch;
        }

        @JavascriptInterface
        public boolean isWifiEnabled() {
            try {
                return ((WifiManager) MainActivity.this.getApplicationContext().getSystemService("wifi")).isWifiEnabled();
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public String getBattery() {
            boolean z;
            try {
                Intent registerReceiver = MainActivity.this.registerReceiver(null, new IntentFilter("android.intent.action.BATTERY_CHANGED"));
                int intExtra = registerReceiver.getIntExtra("level", -1);
                int intExtra2 = registerReceiver.getIntExtra("scale", 100);
                int intExtra3 = registerReceiver.getIntExtra("status", -1);
                StringBuilder append = new StringBuilder().append("{\"percent\":").append(Math.round((intExtra * 100.0f) / intExtra2)).append(",\"charging\":");
                if (intExtra3 != 2 && intExtra3 != 5) {
                    z = false;
                    return append.append(z).append("}").toString();
                }
                z = true;
                return append.append(z).append("}").toString();
            } catch (Exception e) {
                return "{\"percent\":-1,\"charging\":false}";
            }
        }

        @JavascriptInterface
        public boolean openPanel(String str) {
            Intent intent;
            try {
                if ("internet".equals(str) && Build.VERSION.SDK_INT >= 29) {
                    intent = new Intent("android.settings.panel.action.INTERNET_CONNECTIVITY");
                } else if ("volume".equals(str) && Build.VERSION.SDK_INT >= 29) {
                    intent = new Intent("android.settings.panel.action.VOLUME");
                } else if (!"nfc".equals(str) || Build.VERSION.SDK_INT < 29) {
                    if (!"wifi".equals(str) && !"internet".equals(str)) {
                        if ("bluetooth".equals(str)) {
                            intent = new Intent("android.settings.BLUETOOTH_SETTINGS");
                        } else if ("airplane".equals(str)) {
                            intent = new Intent("android.settings.AIRPLANE_MODE_SETTINGS");
                        } else if ("dnd".equals(str)) {
                            intent = new Intent("android.settings.ZEN_MODE_PRIORITY_SETTINGS");
                        } else if ("display".equals(str)) {
                            intent = new Intent("android.settings.DISPLAY_SETTINGS");
                        } else if ("battery".equals(str)) {
                            intent = new Intent("android.intent.action.POWER_USAGE_SUMMARY");
                        } else if ("location".equals(str)) {
                            intent = new Intent("android.settings.LOCATION_SOURCE_SETTINGS");
                        } else if ("storage".equals(str)) {
                            intent = new Intent("android.settings.INTERNAL_STORAGE_SETTINGS");
                        } else if ("apps".equals(str)) {
                            intent = new Intent("android.settings.APPLICATION_SETTINGS");
                        } else if ("accessibility".equals(str)) {
                            intent = new Intent("android.settings.ACCESSIBILITY_SETTINGS");
                        } else {
                            if (!"hotspot".equals(str)) {
                                return false;
                            }
                            intent = new Intent().setClassName("com.android.settings", "com.android.settings.TetherSettings");
                        }
                    }
                    intent = new Intent("android.settings.WIFI_SETTINGS");
                } else {
                    intent = new Intent("android.settings.panel.action.NFC");
                }
                MainActivity.this.startActivity(intent.addFlags(268435456));
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean expandNotifications() {
            try {
                Class.forName("android.app.StatusBarManager").getMethod("expandNotificationsPanel", new Class[0]).invoke(MainActivity.this.getSystemService("statusbar"), new Object[0]);
                return true;
            } catch (Throwable th) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean openSettings() {
            try {
                MainActivity.this.startActivity(new Intent("android.settings.SETTINGS").addFlags(268435456));
                return true;
            } catch (Exception e) {
                return false;
            }
        }
    }

    boolean askFiles() {
        try {
            if (Build.VERSION.SDK_INT >= 30) {
                android.util.Log.i("CORTEX", "perm ask: storage (MANAGE_APP_ALL_FILES_ACCESS_PERMISSION) at first use");
                try {
                    startActivity(new Intent("android.settings.MANAGE_APP_ALL_FILES_ACCESS_PERMISSION", Uri.parse("package:" + getPackageName())));
                } catch (Exception e) {
                    startActivity(new Intent("android.settings.MANAGE_ALL_FILES_ACCESS_PERMISSION"));
                }
            } else {
                android.util.Log.i("CORTEX", "perm ask: storage (READ_EXTERNAL_STORAGE, WRITE_EXTERNAL_STORAGE) at first use");
                requestPermissions(new String[]{"android.permission.READ_EXTERNAL_STORAGE", "android.permission.WRITE_EXTERNAL_STORAGE"}, 9);
            }
            return true;
        } catch (Exception e2) {
            return false;
        }
    }

    void applyImmersive() {
        if (this.web == null) {
            return;
        }
        /* Both bars, not just the status bar: hiding only statusBars() left the navigation bar taking a
           strip off the bottom of every screen, which is the thing he sees. The page keeps its own
           padding from the safe-area insets, so this stops the bars taking space without running content
           under them, and BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE is the swipe Android expects. */
        if (Build.VERSION.SDK_INT >= 30) {
            /* THE WINDOW FILLS THE DISPLAY, AND THE PAGE IS WHAT PADS. Measured 2026-12-25 (gate run
               51818176998): the app window was [0,63][1080,1857] on a 1080x1920 display - 63px of status bar at
               the top and 63px of navigation bar at the bottom taken out of the window itself - while this
               listener also handed the page those same numbers, so the page padded a window that had already
               been inset. That is the strip he sees, and it is the same shape in every app that pads from
               env() alone. With decor-fitting off the window is the whole display, the insets arrive as
               numbers, and the page's max(env(), pushed) pads exactly once. */
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController insetsController = getWindow().getInsetsController();
            if (insetsController == null) {
                return;
            }
            if (!this.immersive) {
                insetsController.show(WindowInsets.Type.systemBars());
                return;
            } else {
                insetsController.hide(WindowInsets.Type.systemBars());
                insetsController.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                return;
            }
        }
        /* 5894 = HIDE_NAVIGATION(2) | FULLSCREEN(4) | LAYOUT_STABLE(256) | LAYOUT_HIDE_NAVIGATION(512)
           | LAYOUT_FULLSCREEN(1024) | IMMERSIVE_STICKY(4096). The old 4356 left the navigation bar up. */
        getWindow().getDecorView().setSystemUiVisibility(this.immersive ? 5894 : 0);
    }

    @Override // android.app.Activity, android.view.Window.Callback
    public void onWindowFocusChanged(boolean z) {
        super.onWindowFocusChanged(z);
        if (z) {
            applyImmersive();
            WebView webView = this.web;
            if (webView != null) {
                webView.requestFocus();
            }
        }
    }

    boolean isTvDevice() {
        UiModeManager uiModeManager = (UiModeManager) getSystemService("uimode");
        return (uiModeManager != null && uiModeManager.getCurrentModeType() == 4) || getPackageManager().hasSystemFeature("android.software.leanback");
    }

    static int streamOf(String str) {
        if ("ring".equals(str)) {
            return 2;
        }
        if ("alarm".equals(str)) {
            return 4;
        }
        if ("notification".equals(str)) {
            return 5;
        }
        if ("call".equals(str)) {
            return 0;
        }
        return "system".equals(str) ? 1 : 3;
    }

    String volJson(int i, String str) {
        AudioManager audioManager = (AudioManager) getSystemService("audio");
        int streamVolume = audioManager.getStreamVolume(i);
        int streamMaxVolume = audioManager.getStreamMaxVolume(i);
        return "{\"stream\":\"" + (str == null ? "music" : str.replace("\"", "")) + "\",\"level\":" + streamVolume + ",\"max\":" + streamMaxVolume + ",\"percent\":" + (streamMaxVolume == 0 ? 0 : Math.round((streamVolume * 100.0f) / streamMaxVolume)) + "}";
    }

    void emitVolume(String str) {
        final String str2 = "window.dispatchEvent(new CustomEvent('omni-volume',{detail:" + volJson(streamOf(str), str) + "}))";
        this.web.post(new Runnable() { // from class: com.aethon.omniverse.MainActivity.2
            @Override // java.lang.Runnable
            public void run() {
                MainActivity.this.web.evaluateJavascript(str2, null);
            }
        });
    }

    @Override // android.app.Activity, android.view.KeyEvent.Callback
    public boolean onKeyDown(int i, KeyEvent keyEvent) {
        if (!isTvDevice() && (i == 24 || i == 25)) {
            ((AudioManager) getSystemService("audio")).adjustStreamVolume(3, i == 24 ? 1 : -1, 0);
            emitVolume("music");
            return true;
        }
        return super.onKeyDown(i, keyEvent);
    }

    @Override // android.app.Activity, android.view.KeyEvent.Callback
    public boolean onKeyUp(int i, KeyEvent keyEvent) {
        if (isTvDevice() || !(i == 24 || i == 25)) {
            return super.onKeyUp(i, keyEvent);
        }
        return true;
    }

    @Override // android.app.Activity
    protected void onStart() {
        super.onStart();
        IntentFilter intentFilter = new IntentFilter();
        intentFilter.addAction("android.intent.action.PACKAGE_ADDED");
        intentFilter.addAction("android.intent.action.PACKAGE_REMOVED");
        intentFilter.addAction("android.intent.action.PACKAGE_REPLACED");
        intentFilter.addDataScheme("package");
        registerReceiver(this.pkgRx, intentFilter);
    }

    @Override // android.app.Activity
    protected void onStop() {
        super.onStop();
        try {
            unregisterReceiver(this.pkgRx);
        } catch (Exception e) {
        }
    }

    String shareJs(Intent intent) {
        String stringExtra;
        if (intent != null) {
            try {
                if (!"android.intent.action.SEND".equals(intent.getAction()) || (stringExtra = intent.getStringExtra("android.intent.extra.TEXT")) == null) {
                    return null;
                }
                Matcher matcher = Pattern.compile("https?://\\S+").matcher(stringExtra);
                String group = matcher.find() ? matcher.group() : stringExtra;
                String stringExtra2 = intent.getStringExtra("android.intent.extra.SUBJECT");
                if (stringExtra2 == null) {
                    stringExtra2 = "";
                }
                return "(function(){var d={url:" + JSONObject.quote(group) + ",text:" + JSONObject.quote(stringExtra) + ",title:" + JSONObject.quote(stringExtra2) + "};window.__omniSharePending=d;window.dispatchEvent(new CustomEvent('omni-share',{detail:d}))})()";
            } catch (Exception e) {
                return null;
            }
        }
        return null;
    }

    @Override // android.app.Activity
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (this.web == null) {
            return;
        }
        authReturn(intent);
        String shareJs = shareJs(intent);
        if (shareJs != null) {
            this.web.evaluateJavascript(shareJs, null);
        } else {
            this.web.evaluateJavascript("window.dispatchEvent(new CustomEvent('omni-home'))", null);
        }
    }

    /* The sign-in return, in the same shape the IDENT app proved on a device: the provider sends a
       one-time handoff code to aethoncortex://auth, and this puts it in the page's own storage at the
       app's own origin, then reloads so the page reads it on boot. The token is never logged - the log
       line carries its length, which is what the gate greps. */
    private void authReturn(Intent intent) {
        try {
            Uri data = intent == null ? null : intent.getData();
            if (data == null || !"aethoncortex".equals(data.getScheme()) || !"auth".equals(data.getHost())) {
                return;
            }
            String token = data.getQueryParameter("token");
            if (token == null || token.isEmpty()) {
                return;
            }
            final String js = "try{localStorage.setItem('aethon_token'," + JSONObject.quote(token) + ");}catch(e){}";
            final WebView view = this.web;
            if (view == null) {
                return;
            }
            view.post(new Runnable() {
                public void run() {
                    view.evaluateJavascript(js, null);
                    /* The readback runs BEFORE the reload, and that order is load-bearing: since the page
                       verifies the token against /api/auth/me and clears the session on a 401, a readback
                       after the reload measures the page's refusal rather than the app's write. On
                       2026-12-19 the gate read len=0 for that reason and looked like a lost token. The
                       product behaviour is unchanged - write, then reload - and the line still carries the
                       length and never the value. */
                    view.postDelayed(new Runnable() {
                        public void run() {
                            view.evaluateJavascript("(function(){try{var v=localStorage.getItem('aethon_token')||'';return 'len='+v.length}catch(e){return 'err'}})()",
                                    new ValueCallback<String>() {
                                        public void onReceiveValue(String v) {
                                            android.util.Log.i("CORTEX", "sign-in return: aethon_token " + v);
                                        }
                                    });
                        }
                    }, 120);
                    view.postDelayed(new Runnable() {
                        public void run() {
                            view.loadUrl(HOME);
                        }
                    }, 400);
                }
            });
            android.util.Log.i("CORTEX", "sign-in returned to the app");
        } catch (Throwable e) {
            android.util.Log.w("CORTEX", "sign-in return failed: " + e);
        }
    }

    @Override // android.app.Activity
    protected void onCreate(Bundle bundle) {
        super.onCreate(bundle);
        /* With the bars hidden the display cutout is the only thing left at the top edge; letting the
           window use it is what makes the page's own safe-area padding the thing that decides, rather
           than a black band. */
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }
        this.web = new WebView(this) {
            /* The WebView's own draw. postVisualStateCallback is the compositor's word and it is
               asked for too, but on run 48114998503 it had not completed 2.4 s after the page's paint,
               so this is the second, earlier signal: the view itself drawing. */
            @Override
            protected void onDraw(Canvas canvas) {
                super.onDraw(canvas);
                MainActivity.this.drawCount++;
                if (!MainActivity.this.webDrawn) {
                    MainActivity.this.onWebDrawn("view-drawn");
                }
            }
        };
        OmniNotifications.ui = this;
        final FrameLayout frameLayout = new FrameLayout(this);
        /* The WebView is deliberately NOT added to this layout here. The window's first frame is the
           opening itself - the layer-list above, drawn from resources, with nothing in front of it -
           because that is the frame the platform times. Run 48277322023 measured what adding it here
           costs: the page painted at 1.34 s, then the WebView's first draw held the UI thread for
           2.7 s (Choreographer "Skipped 162 frames"), and ActivityTaskManager's Displayed line waited
           for it - 4.18 s for a window that had been ready at 1.34 s. It goes in one frame later, in
           attachWeb(), so the opening is up before any of the page's work starts. */
        this.cover = new View(this);
        this.cover.setBackgroundResource(R.drawable.launch_background);
        frameLayout.addView(this.cover, new FrameLayout.LayoutParams(-1, -1));
        setContentView(frameLayout);
        /* The window's own background is the opening fill. Whatever happens between the platform
           splash leaving and the first frame of the app's content, the frame behind it is #04100b and
           never black: run 48114998503 caught exactly one pure black frame in that gap. */
        getWindow().setBackgroundDrawable(new ColorDrawable(getResources().getColor(R.color.splash_bg)));
        /* The gate's full-screen proof reads the bars' real state, so the window reports the insets it
           actually has on every change instead of what applyImmersive() asked for. Below API 30 there is
           no way to ask whether a bar is visible - the flags only say what was requested - so it says so
           rather than printing a number it cannot measure. The insets are returned untouched, so the
           page's own safe-area padding still gets them. */
        frameLayout.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsets onApplyWindowInsets(View view, WindowInsets insets) {
                /* THE NUMBERS GO TO THE PAGE. This listener used to measure and return them untouched -
                   "the page is what pads" - and the page had only env(safe-area-inset-*), which on Android is
                   the display cutout and nothing else: 0 on a phone without a notch, whatever the status bar
                   takes. Device pixels leave here; the page divides by devicePixelRatio at that boundary. */
                try {
                    int t, r, b, l;
                    if (Build.VERSION.SDK_INT >= 30) {
                        android.graphics.Insets sb = insets.getInsets(WindowInsets.Type.systemBars()
                                | WindowInsets.Type.displayCutout());
                        t = sb.top; r = sb.right; b = sb.bottom; l = sb.left;
                    } else {
                        t = insets.getSystemWindowInsetTop(); r = insets.getSystemWindowInsetRight();
                        b = insets.getSystemWindowInsetBottom(); l = insets.getSystemWindowInsetLeft();
                    }
                    pushInsetsToPage(t, r, b, l);
                } catch (Throwable t) { }
                if (Build.VERSION.SDK_INT >= 30) {
                    /* The numbers as well as the state. This window returns the insets untouched and the
                       page is what pads, so the line says padded=page rather than claiming a padding the
                       app did not apply - but statusTop is the number that says whether anything has to
                       pad at all, and without it a reader could not tell. */
                    android.graphics.Insets cut = insets.getInsets(WindowInsets.Type.displayCutout());
                    android.util.Log.i("CORTEX", "insets status=" + insets.isVisible(WindowInsets.Type.statusBars())
                            + " nav=" + insets.isVisible(WindowInsets.Type.navigationBars())
                            + " ime=" + insets.getInsets(WindowInsets.Type.ime()).bottom
                            + " navBottom=" + insets.getInsets(WindowInsets.Type.navigationBars()).bottom
                            + " gesture=" + insets.getInsets(WindowInsets.Type.systemGestures()).bottom
                            + " cutoutTop=" + cut.top + " cutoutLeft=" + cut.left + " cutoutRight=" + cut.right
                            + " statusTop=" + insets.getInsets(WindowInsets.Type.statusBars()).top
                            + " padded=page measured=isVisible");
                } else {
                    android.util.Log.i("CORTEX", "insets status=unknown nav=unknown measured=none (below API 30)");
                }
                return insets;
            }
        });
        holdSplashUntilPageDraws();
        this.web.postDelayed(new Runnable() {
            @Override
            public void run() {
                if (!MainActivity.this.pageShown) {
                    /* A backstop only. The page signals its own first frame; this exists for a page
                       that cannot (an old build, a script error) and it is long enough that it cannot
                       fire while the app is still painting. */
                    android.util.Log.i("CORTEX", "page never signalled a paint, opening removed after 8 s");
                    MainActivity.this.revealPath = "timer-8s";
                    MainActivity.this.revealPage();
                    MainActivity.this.removeCover();
                }
            }
        }, 8000);
        /* The window behind the page is the app's own launch fill, not a second dark. It was #070b16
           here while the splash and the page are #04100b, so any frame between the cover and the
           page's first paint was a different colour from both sides of it. */
        this.web.setBackgroundColor(getResources().getColor(R.color.splash_bg));
        this.web.setFocusable(true);
        this.web.setFocusableInTouchMode(true);
        this.web.requestFocus();
        /* Not a flat colour: the window background IS the opening screen, the same layer-list the platform
           splash draws, so the hand-over from the splash to this window changes nothing a person can see. */
        getWindow().setBackgroundDrawable(getResources().getDrawable(R.drawable.launch_background));
        WebSettings settings = this.web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setGeolocationEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setMixedContentMode(0);
        settings.setUserAgentString(settings.getUserAgentString() + " OmniApp/1.0");
        /* THE PAGE'S OWN NODES, ASKED FOR. A WebView exposes its page to the accessibility tree only when it
           is asked to; on the default the dump of this app carried one WebView node and no text at all
           (measured 2026-12-23, run 51389705804: six nodes, every one of them shell), so uiautomator could not
           find a control on the glass and a screen reader would have had the same empty page. This is the one
           setting behind both, and it is the app's, not the gate's. */
        this.web.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_YES);
        /* window.open and target=_blank are dropped by a WebView that has not declared multiple windows: the
           page asks for a window and nothing happens, with no error in the console or in logcat. Declared
           here, and the window is never shown - onCreateWindow below reads its first URL and hands it to
           the system, so a link that wants a new tab opens in the browser the user already has. */
        settings.setSupportMultipleWindows(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(true);
        this.web.addJavascriptInterface(new Bridge(), "OmniApp");
        // The notification centre is only declared by the sideload edition now (see
        // app/src/sideload/AndroidManifest.xml). The bridge follows the manifest rather than the other way
        // round: a build that registers NativeFull without the service declared would tell the page it has a
        // panel that can never fill.
        Native r0 = ("full".equals(BuildConfig.FLAVOR) || "sideload".equals(BuildConfig.FLAVOR))
                ? new NativeFull() : new Native();
        this.nativeRef = r0;
        this.web.addJavascriptInterface(r0, "OmniNative");
        this.web.addJavascriptInterface(new UpdateBridge(this), "AethonUpdater");
        /* A download the page offers is a file the user asked for. Before this, the shell had no download
           listener at all, so an http(s) download was a silent no-op; the blob/data path below already
           saves through OmniApp. This one hands the URL to Android's DownloadManager, which writes into
           the public Downloads folder and shows its own completion notification - a file that is really
           on the device, visible in Files, not a tab in another app. */
        this.web.setDownloadListener(new android.webkit.DownloadListener() {
            @Override // android.webkit.DownloadListener
            public void onDownloadStart(String url, String userAgent, String contentDisposition, String mimeType, long contentLength) {
                MainActivity.this.enqueueDownload(url, userAgent, contentDisposition, mimeType);
            }
        });
        this.web.setWebViewClient(new WebViewClient() { // from class: com.aethon.omniverse.MainActivity.3
            @Override // android.webkit.WebViewClient
            public void onPageCommitVisible(WebView webView, String url) {
                /* Not a paint: the document has committed and nothing of the app is on screen yet.
                   The opening stays until the page calls pageReady(). */
                android.util.Log.i("CORTEX", "page committed, opening still up");
            }

            @Override // android.webkit.WebViewClient
            public WebResourceResponse shouldInterceptRequest(WebView webView, WebResourceRequest webResourceRequest) {
                Uri url = webResourceRequest.getUrl();
                if (!MainActivity.HOST.equals(url.getHost())) {
                    return null;
                }
                String path = url.getPath();
                if (path == null || path.equals("/") || path.isEmpty()) {
                    path = "/index.html";
                }
                try {
                    return new WebResourceResponse(MainActivity.mime(path), "utf-8", MainActivity.this.getAssets().open(path.substring(1)));
                } catch (Exception e) {
                    return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
                }
            }

            @Override // android.webkit.WebViewClient
            public boolean shouldOverrideUrlLoading(WebView webView, WebResourceRequest webResourceRequest) {
                Uri url = webResourceRequest.getUrl();
                if (MainActivity.HOST.equals(url.getHost())) {
                    return false;
                }
                try {
                    MainActivity.this.startActivity(new Intent("android.intent.action.VIEW", url));
                    return true;
                } catch (ActivityNotFoundException e) {
                    return true;
                }
            }

            @Override // android.webkit.WebViewClient
            public void onPageStarted(WebView webView, String str, Bitmap bitmap) {
                if (MainActivity.navWall == 0) MainActivity.navWall = System.currentTimeMillis();
                webView.evaluateJavascript(MainActivity.HOOK, null);
                webView.evaluateJavascript(MainActivity.NOTIFY_HOOK, null);
            }

            @Override // android.webkit.WebViewClient
            public void onPageFinished(WebView webView, String str) {
                /* The URL the WebView actually committed, read from the WebView and not from the shell's
                   own intent, plus whether there is a page behind this one: the gate's "did it load the
                   store" and "does the back button have history" proofs read these lines. */
                android.util.Log.i("CORTEX", "loaded=" + webView.getUrl()
                        + " history=" + webView.getUrl() + " gate=back canBack=" + webView.canGoBack());
                /* Also not a paint, and it fires before the page's own first frame: the opening waits
                   for pageReady() from the page itself. */
                webView.evaluateJavascript(MainActivity.HOOK, null);
                webView.evaluateJavascript(MainActivity.UPDATER_SHIM, null);
                webView.evaluateJavascript(MainActivity.NOTIFY_HOOK, null);
                MainActivity mainActivity = MainActivity.this;
                String shareJs = mainActivity.shareJs(mainActivity.getIntent());
                if (shareJs == null || MainActivity.this.pendingShare != null) {
                    return;
                }
                MainActivity.this.pendingShare = "1";
                webView.evaluateJavascript(shareJs, null);
            }
        });
        this.web.setWebChromeClient(new WebChromeClient() { // from class: com.aethon.omniverse.MainActivity.4
            /* A window the page asked for. It is never added to the screen: the first URL it loads leaves
               for the system browser through the same ACTION_VIEW path the in-page links use. */
            @Override // android.webkit.WebChromeClient
            public boolean onCreateWindow(WebView view, boolean isDialog, boolean isUserGesture, android.os.Message resultMsg) {
                final WebView probe = new WebView(MainActivity.this);
                probe.getSettings().setJavaScriptEnabled(true);
                probe.setWebViewClient(new WebViewClient() {
                    @Override // android.webkit.WebViewClient
                    public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                        MainActivity.this.openInBrowser(req.getUrl().toString());
                        probe.destroy();
                        return true;
                    }
                });
                WebView.WebViewTransport transport = (WebView.WebViewTransport) resultMsg.obj;
                transport.setWebView(probe);
                resultMsg.sendToTarget();
                return true;
            }
            @Override // android.webkit.WebChromeClient
            public boolean onConsoleMessage(android.webkit.ConsoleMessage m) {
                // Every line the page prints, in the log. A wrapper that hides its
                // page's console cannot be debugged on a device: the shell reports
                // its errors, its timings and its insets to the console, and none
                // of it existed in logcat until this override.
                android.util.Log.i("CORTEX", "console " + m.message()
                        + " (" + m.sourceId() + ":" + m.lineNumber() + ")");
                return true;
            }

            @Override // android.webkit.WebChromeClient
            public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> valueCallback, WebChromeClient.FileChooserParams fileChooserParams) {
                if (MainActivity.this.chooser != null) {
                    MainActivity.this.chooser.onReceiveValue(null);
                }
                MainActivity.this.chooser = valueCallback;
                /* What the page asked for, said out loud: whether it asked for a capture, what it
                   accepts, and which action the wrapper launches. Without this the gate had to read
                   a log line from another product's shell to decide whether the camera tile opened
                   anything, and it failed every run for a line this app never wrote. */
                boolean capture = fileChooserParams.isCaptureEnabled();
                String[] accept = fileChooserParams.getAcceptTypes();
                android.content.Intent chooserIntent = fileChooserParams.createIntent();
                android.util.Log.i("CORTEX", "filechooser capture=" + capture
                        + " accept=" + (accept == null || accept.length == 0 ? "none"
                                : android.text.TextUtils.join(",", accept))
                        + " action=" + chooserIntent.getAction());
                try {
                    MainActivity.this.startActivityForResult(chooserIntent, MainActivity.PICK);
                    return true;
                } catch (ActivityNotFoundException e) {
                    MainActivity.this.chooser = null;
                    android.util.Log.i("CORTEX", "filechooser capture=" + capture
                            + " launch failed: no activity for " + chooserIntent.getAction());
                    return false;
                }
            }

            @Override // android.webkit.WebChromeClient
            public void onPermissionRequest(final PermissionRequest permissionRequest) {
                MainActivity.this.runOnUiThread(new Runnable() { // from class: com.aethon.omniverse.MainActivity.4.1
                    @Override // java.lang.Runnable
                    public void run() {
                        /* The old body allowed audio only, so a camera request from the page was refused
                           before Android was ever asked - the user saw the app's own card and no system
                           sheet. Both captures are allowed here; anything else stays refused, and the
                           request is held until Android answers it (pendingPerm, one at a time). */
                        String[] resources = permissionRequest.getResources();
                        /* WHO MAY ASK. The shell's own surfaces are served from appassets.androidplatform.net
                           and the browser's pages keep their real origins, so a check that allowed only the
                           app's own host refused every site the user opened: a web call started inside the
                           CORTEX browser got no camera and no microphone, and Android's sheet was never
                           raised for it - the app's own refusal stood in for the system's answer. The
                           authority is the sheet. Our own pages may ask, and so may an https page the user
                           opened in the browser; in both cases Android is asked and a denial is a denial.
                           Everything else stays refused: no http, no file, no other scheme. */
                        android.net.Uri origin = permissionRequest.getOrigin();
                        boolean ownPage = MainActivity.HOST.equals(origin.getHost());
                        boolean openedSite = "https".equals(origin.getScheme());
                        if (!ownPage && !openedSite) {
                            android.util.Log.i("CORTEX", "page permission denied: ["
                                    + android.text.TextUtils.join(", ", resources)
                                    + "] the request came from " + origin
                                    + ", which is neither the app's own host nor a page opened in the browser");
                            permissionRequest.deny();
                            return;
                        }
                        boolean audio = false;
                        boolean video = false;
                        for (String r : resources) {
                            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) {
                                audio = true;
                            } else if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) {
                                video = true;
                            } else {
                                android.util.Log.i("CORTEX", "page permission denied: [" + r
                                        + "] this app grants audio and video only");
                                permissionRequest.deny();
                                return;
                            }
                        }
                        java.util.ArrayList<String> need = new java.util.ArrayList<String>();
                        if (audio && MainActivity.this.checkSelfPermission("android.permission.RECORD_AUDIO") != 0) {
                            need.add("android.permission.RECORD_AUDIO");
                        }
                        if (video && MainActivity.this.checkSelfPermission("android.permission.CAMERA") != 0) {
                            need.add("android.permission.CAMERA");
                        }
                        if (need.isEmpty()) {
                            /* Android already holds what the page asked for, so this grant is real and
                               is logged where it happens: this is the line the microphone phase reads.
                               Until now the app granted the microphone and printed nothing, so the
                               gate declared the page was never granted while another phase proved it
                               had been. One producer, one answer. */
                            android.util.Log.i("CORTEX", "page permission granted: ["
                                    + android.text.TextUtils.join(", ", permissionRequest.getResources())
                                    + "] to " + origin + (ownPage ? " (the app's own page)" : " (a page opened in the browser)"));
                            permissionRequest.grant(permissionRequest.getResources());
                            return;
                        }
                        if (MainActivity.this.pendingPerm != null) {
                            android.util.Log.i("CORTEX", "page permission denied: ["
                                    + android.text.TextUtils.join(", ", resources)
                                    + "] another capture request is still waiting for Android's answer");
                            permissionRequest.deny();
                            return;
                        }
                        MainActivity.this.pendingPerm = permissionRequest;
                        android.util.Log.i("CORTEX", "perm ask: capture (" + android.text.TextUtils.join(", ", need)
                                + ") at first use, because " + origin + " asked for it");
                        MainActivity.this.requestPermissions(need.toArray(new String[0]), MainActivity.PERM);
                    }
                });
            }

            @Override // android.webkit.WebChromeClient
            public void onGeolocationPermissionsShowPrompt(final String origin,
                    final android.webkit.GeolocationPermissions.Callback callback) {
                /* Without this override the default refuses geolocation outright: navigator.geolocation
                   never raises a sheet, so a page that asks for location looks like a page that was
                   refused. The same rule as capture: our own pages, and an https page the user opened in
                   the browser. Android is asked first in both cases, and its answer is the answer. */
                android.net.Uri geoOrigin = android.net.Uri.parse(origin);
                if (!MainActivity.HOST.equals(geoOrigin.getHost()) && !"https".equals(geoOrigin.getScheme())) {
                    callback.invoke(origin, false, false);
                    return;
                }
                final String[] perms = {"android.permission.ACCESS_FINE_LOCATION", "android.permission.ACCESS_COARSE_LOCATION"};
                if (MainActivity.this.checkSelfPermission(perms[0]) == 0
                        || MainActivity.this.checkSelfPermission(perms[1]) == 0) {
                    callback.invoke(origin, true, false);
                    return;
                }
                MainActivity.this.pendingGeoOrigin = origin;
                MainActivity.this.pendingGeoCallback = callback;
                android.util.Log.i("CORTEX", "perm ask: location (ACCESS_FINE_LOCATION, ACCESS_COARSE_LOCATION) at first use, because the page asked for it");
                MainActivity.this.requestPermissions(perms, MainActivity.GEO);
            }
        });
        if (bundle != null) {
            this.web.restoreState(bundle);
        } else {
            /* Loading a detached WebView is what makes the deferral safe: the page's own work starts
               now, while the opening is the only thing on screen, and its first draw happens when
               attachWeb() puts it in the tree. */
            this.web.loadUrl(HOME);
            /* The cold-start half of the sign-in return: when the browser hands the app back and the app
               was not running, the deep link IS the launching intent and onNewIntent never fires. */
            authReturn(getIntent());
            /* The gate's console probe: `am start ... --ez aethon_console_probe true` makes the wrapper
               call console.log inside the page's own JS context. A page that prints nothing on its own
               cannot tell a wrapper that forwards console from one that swallows it - both leave an
               empty log. Inert unless the extra is set. */
            if (getIntent() != null && getIntent().getBooleanExtra("aethon_back_probe", false)) {
                /* A second history entry made by the page, so the back proof walks the page's own history
                   rather than a URL the shell loaded itself. Inert unless the extra is set. */
                web.postDelayed(new Runnable() {
                    @Override
                    public void run() {
                        web.evaluateJavascript(
                                "history.pushState({gate:'back'}, '', location.pathname + '?gate=back')",
                                new ValueCallback<String>() {
                                    @Override
                                    public void onReceiveValue(String value) {
                                        android.util.Log.i("CORTEX", "backprobe=pushed history="
                                                + web.getUrl() + " gate=back canBack=" + web.canGoBack());
                                    }
                                });
                    }
                }, 5000);
            }
            /* THE GATE'S PANEL PROBE, and the reason it exists: the two-press proof used to reach Settings by
               a stored pixel (168 thousandths across, 754 down) and then find the erase control by its words in
               the accessibility dump. On 2026-12-23 that pixel opened Developer Accounts and the dump carried no
               page nodes, so the proof reported the product broken when what failed was its instrument.
               `am start ... --es aethon_panel_probe settings-data` asks the page itself: its own router opens
               Settings, its own scrollIntoView brings the control into frame, and the control's visible centre
               is logged from its own rect. No pixel is stored in the gate and no devtools socket is needed.
               Inert unless the extra is set. */
            if (getIntent() != null && "settings-data".equals(getIntent().getStringExtra("aethon_panel_probe"))) {
                web.postDelayed(new Runnable() {
                    @Override
                    public void run() {
                        web.evaluateJavascript(
                                "(function(){var log=function(m){try{console.log('panelprobe '+m)}catch(e){}};var started=false;try{if(window.__omni&&window.__omni.openApp){window.__omni.openApp('settings');started=true}}catch(e){}if(!started){var all=document.querySelectorAll('button,a,div,li,span');for(var i=0;i<all.length;i++){var t=(all[i].textContent||'').trim();if(t==='Settings'){try{all[i].click();started=true;log('clicked-tile')}catch(e){}break}}}log(started?'router-ok':'no-router');var n=0,t=setInterval(function(){n++;var el=document.querySelector('#st-reset');if(!el){if(n>120){clearInterval(t);log('missing id=st-reset tries='+n)}return}clearInterval(t);try{el.scrollIntoView({block:'center'})}catch(e){}setTimeout(function(){var r=el.getBoundingClientRect();var dpr=window.devicePixelRatio||1;var cx=r.left+r.width/2,cy=r.top+r.height/2;var x=Math.round(cx*dpr),y=Math.round(cy*dpr);var vis=(r.width>=8&&r.height>=8&&cy>0&&cy<window.innerHeight)?1:0;log('ok id=st-reset x='+x+' y='+y+' visible='+vis+' css='+Math.round(cx)+','+Math.round(cy)+' dpr='+dpr+' w='+Math.round(r.width)+' h='+Math.round(r.height)+' vh='+window.innerHeight)},600)},250);return 'panelprobe started'})()",
                                new ValueCallback<String>() {
                                    @Override
                                    public void onReceiveValue(String value) {
                                        android.util.Log.i("CORTEX", "panelprobe=asked value=" + value);
                                    }
                                });
                    }
                }, 4000);
            }
            if (getIntent() != null && getIntent().getBooleanExtra("aethon_console_probe", false)) {
                web.postDelayed(new Runnable() {
                    @Override
                    public void run() {
                        web.evaluateJavascript("console.log('console-gate probe: this line came from the page')", null);
                    }
                }, 3000);
            }

        }
        applyImmersive();
        /* One shot, on the traversal that is about to draw the opening. The attach is posted from
           inside it on purpose: adding the WebView here would put it in the very frame this exists to
           keep cheap. */
        frameLayout.getViewTreeObserver().addOnPreDrawListener(new ViewTreeObserver.OnPreDrawListener() {
            @Override // android.view.ViewTreeObserver.OnPreDrawListener
            public boolean onPreDraw() {
                if (!frameLayout.getViewTreeObserver().isAlive()) {
                    return true;
                }
                frameLayout.getViewTreeObserver().removeOnPreDrawListener(this);
                frameLayout.post(new Runnable() {
                    @Override
                    public void run() {
                        MainActivity.this.attachWeb(frameLayout);
                    }
                });
                return true;
            }
        });
    }

    /* Put the page in the tree, under the opening, once the window has painted a frame of its own.
       Everything before this is the opening; everything after it is the app. */
    private void attachWeb(FrameLayout frameLayout) {
        if (this.web == null || this.web.getParent() != null) {
            return;
        }
        android.util.Log.i("CORTEX", "first frame drawn, attaching the page");
        frameLayout.addView(this.web, 0, new FrameLayout.LayoutParams(-1, -1));
        this.web.requestFocus();
        if (this.pageShown) {
            revealWhenDrawn();
        }
    }

    @Override // android.app.Activity
    protected void onDestroy() {
        if (OmniNotifications.ui == this) {
            OmniNotifications.ui = null;
        }
        if (this.web != null) {
            this.web.destroy();
            this.web = null;
        }
        super.onDestroy();
    }

    static String mime(String str) {
        if (str.endsWith(".html")) {
            return "text/html";
        }
        if (str.endsWith(".js")) {
            return "application/javascript";
        }
        if (str.endsWith(".json") || str.endsWith(".webmanifest")) {
            return "application/json";
        }
        return str.endsWith(".png") ? "image/png" : str.endsWith(".css") ? "text/css" : str.endsWith(".svg") ? "image/svg+xml" : str.endsWith(".woff2") ? "font/woff2" : "application/octet-stream";
    }

    @Override // android.app.Activity
    public void onRequestPermissionsResult(int i, String[] strArr, int[] iArr) {
        /* What Android answered, one line per permission. The emulator gate reads these to prove the
           dialog was answered and not merely photographed, and until now it was looking for a line
           this app never wrote - it was inherited from the Al-Mahdi base, which logs it. */
        for (int k = 0; k < strArr.length && k < iArr.length; k++) {
            android.util.Log.i("CORTEX", "first-run permission " + strArr[k]
                    + " granted=" + (iArr[k] == PackageManager.PERMISSION_GRANTED));
        }
        PermissionRequest permissionRequest;
        if (i == PERM && (permissionRequest = this.pendingPerm) != null) {
            String granted = android.text.TextUtils.join(", ", permissionRequest.getResources());
            if (iArr.length <= 0 || iArr[0] != 0) {
                android.util.Log.i("CORTEX", "page permission denied after the dialog: [" + granted + "]");
                permissionRequest.deny();
            } else {
                android.util.Log.i("CORTEX", "page permission granted after the dialog: [" + granted + "]");
                permissionRequest.grant(permissionRequest.getResources());
            }
            this.pendingPerm = null;
        } else if (i == GEO && this.pendingGeoCallback != null) {
            this.pendingGeoCallback.invoke(this.pendingGeoOrigin,
                    iArr.length > 0 && iArr[0] == PackageManager.PERMISSION_GRANTED, false);
            this.pendingGeoOrigin = null;
            this.pendingGeoCallback = null;
        }
        // A system permission dialog can leave the WebView visible without a JS focus/visibility
        // change. Notify the page after Android has answered; the page reads the current state itself.
        if ((i == PERM || i == GEO) && this.web != null) {
            this.web.evaluateJavascript("window.dispatchEvent(new Event('cortex-permissions-changed'))", null);
        }
    }

    @Override // android.app.Activity
    protected void onActivityResult(int i, int i2, Intent intent) {
        ValueCallback<Uri[]> valueCallback;
        if (i != PICK || (valueCallback = this.chooser) == null) {
            super.onActivityResult(i, i2, intent);
        } else {
            valueCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(i2, intent));
            this.chooser = null;
        }
    }

    @Override // android.app.Activity
    protected void onSaveInstanceState(Bundle bundle) {
        super.onSaveInstanceState(bundle);
        this.web.saveState(bundle);
    }

    @Override // android.app.Activity
    public void onBackPressed() {
        /* What back actually did, not what it was supposed to do: the URL the WebView is on, whether
           there was history behind it, and where it landed when it walked. The gate reads all three. */
        boolean canGoBack = this.web.canGoBack();
        android.util.Log.i("CORTEX", "back pressed: history=" + this.web.getUrl()
                + " gate=back canBack=" + canGoBack);
        if (canGoBack) {
            this.web.goBack();
            android.util.Log.i("CORTEX", "back=walking history");
            this.web.postDelayed(new Runnable() {
                @Override
                public void run() {
                    android.util.Log.i("CORTEX", "history=" + MainActivity.this.web.getUrl()
                            + " canBack=" + MainActivity.this.web.canGoBack() + " (after back)");
                }
            }, 1200);
        } else {
            if (((Native) this.nativeRef).isLauncher()) {
                return;
            }
            moveTaskToBack(true);
        }
    }
    /**
     * The notification-centre half of the bridge. It lives in its own class so
     * the plain build can register a bridge that does not answer for it at all:
     * the page decides what to show from whether these methods exist, and a
     * method that exists but cannot work is a control that leads nowhere.
     */
    class NativeFull extends Native {
        NativeFull() {
        }

        @Override
        @JavascriptInterface
        public boolean hasNotificationCentre() {
            /* ANSWERED FROM THE MANIFEST, NOT FROM THE CLASS. Until 2026-12-18 this returned true because this
               class existed - and the class exists in every edition. When the listener moved to the sideload
               edition, the full edition kept the bridge and lost the service, so it told the page it had a
               notification centre, the page called into a listener that was never declared, and its JS died
               before it painted: run 50322644818, "the page never ran its own JS", while the plain edition on
               the same gate passed that row. A build that declares no service must answer false. */
            try {
                return MainActivity.this.getPackageManager().getServiceInfo(
                        new android.content.ComponentName(MainActivity.this, OmniNotifications.class), 0) != null;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean hasNotificationAccess() {
            String string = Settings.Secure.getString(MainActivity.this.getContentResolver(), "enabled_notification_listeners");
            return string != null && string.contains(MainActivity.this.getPackageName());
        }

        @JavascriptInterface
        public boolean requestNotificationAccess() {
            try {
                MainActivity.this.startActivity(new Intent("android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS").addFlags(268435456));
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public String listNotifications() {
            return OmniNotifications.list(MainActivity.this.getPackageManager(), MainActivity.this.getPackageName());
        }

        @JavascriptInterface
        public boolean openNotification(String str) {
            return OmniNotifications.open(str);
        }

        @JavascriptInterface
        public boolean dismissNotification(String str) {
            return OmniNotifications.dismiss(str);
        }

        @JavascriptInterface
        public boolean dismissAllNotifications() {
            return OmniNotifications.dismissAll();
        }

    }

}
