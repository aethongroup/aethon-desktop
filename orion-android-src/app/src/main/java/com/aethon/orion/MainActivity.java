package com.aethon.orion;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.DownloadManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Environment;
import android.os.Message;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.DownloadListener;
import android.webkit.PermissionRequest;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.graphics.Color;
import android.graphics.drawable.BitmapDrawable;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.LayerDrawable;
import android.graphics.Bitmap;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.ConsoleMessage;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.webkit.WebViewAssetLoader;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * ORION for Android: the ORION shell, bundled, upright and phone-shaped. The
 * web view reports a phone width in portrait, so the shell renders its own phone
 * layout instead of the desktop shell shrunk into a narrow window (his ask on
 * 2026-12-07). Everything the shell needs is inside the APK, so it opens with no
 * network; the app checks for its own updates on start.
 */
public class MainActivity extends Activity {

    static final String TAG = "ORION";

    /** The view the platform insets are padded onto: the root, so the WebView shrinks inside it. */
    private View padTarget;
    /* The version line this activity draws over the WebView. Held so the gate can ask where it is: the line
       is a native view, so no page probe can report it. */
    private volatile TextView versionLine;

    // A phone browser identity, so anything in the shell that sniffs the user
    // agent gets a phone and serves the page's own mobile layout. It has to say
    // Mobile: the shell picks its branch from the width it is given, and a phone
    // UA keeps the page from being served a desktop document inside a phone frame.
    static final String PHONE_UA =
            "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 "
          + "(KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36";

    private WebView web;

    /* The page is served from this https origin instead of file:///android_asset. A WebView refuses
       getUserMedia on a file:// page before Android is ever asked, so no manifest entry and no
       onPermissionRequest override can produce a permission sheet there. The host is the one
       androidx.webkit reserves for exactly this. */
    static final String ASSET_ORIGIN = "https://appassets.androidplatform.net/assets/www/index.html";
    WebViewAssetLoader assetLoader;
    /* The page's localStorage lives per origin, so moving the page to https leaves everything saved
       under file:// behind. On the first launch after this change the old origin is read once and
       copied into the new one before the shell is shown there. */
    boolean migrating;
    boolean migrationRead;
    String pendingStorage;

    /* True once the page has painted its first frame: the splash may go. */
    boolean pageShown;

    /**
     * Below Android 12 there is no platform splash to hold, so the wrapper's own first
     * frame is the opening there.
     */
    private void holdSplashUntilPageDraws() {
        android.util.Log.i(TAG, "splash hold: SDK_INT=" + android.os.Build.VERSION.SDK_INT);
        if (android.os.Build.VERSION.SDK_INT < 31) {
            return;
        }
        try {
            holdSplash();
            android.util.Log.i(TAG, "splash held until the page draws");
        } catch (Throwable t) {
            android.util.Log.i(TAG, "splash could not be held: " + t.getClass().getName()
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

    /**
     * Carry the page's storage from the old file:// origin to the https one, once, on the first launch
     * after the move. Returns true when this page finish was a migration step, so the shell is not
     * revealed yet: the old page is read, the new one is loaded, the keys are written, and only then
     * does the splash let go. The count is logged as "storage migrated keys=N", which is what the
     * build gate reads; a zero or a missing line is a failed migration, not a note.
     */
    private boolean migrateOnPageFinished(WebView view, String url) {
        if (!this.migrating) {
            return false;
        }
        if (url != null && url.startsWith("file:")) {
            if (this.migrationRead) {
                return true;
            }
            this.migrationRead = true;
            final String write = getIntent() == null ? null
                    : getIntent().getStringExtra("aethon_storage_write");
            if (write != null) {
                /* Gate only: put known keys on the old origin, so the migration has something to carry. */
                view.evaluateJavascript(writeJs(write), new ValueCallback<String>() {
                    @Override
                    public void onReceiveValue(String n) {
                        Log.i(TAG, "storage wrote keys=" + n + " on " + url);
                        readOldOrigin(view);
                    }
                });
            } else {
                readOldOrigin(view);
            }
            return true;
        }
        if (url != null && url.startsWith("https://appassets.androidplatform.net")) {
            String dump = (pendingStorage == null || "null".equals(pendingStorage)) ? "{}" : pendingStorage;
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
            return true;
        }
        /* Any other url while migrating: hold the shell back rather than show the old origin. */
        return true;
    }

    /** Read what the old origin holds, then move the shell to the https one. */
    private void readOldOrigin(WebView view) {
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
    }

    /**
     * Gate only, inert unless the launch intent carries the extra. Writes or reads the page's own
     * localStorage and logs which origin answered, so the origin migration can be proven from the
     * outside: a proof that needs someone to type into the shell is not a proof a gate can run.
     */
    private void storageProbe(WebView view, String url) {
        Intent it = getIntent();
        if (it == null) {
            return;
        }
        String write = it.getStringExtra("aethon_storage_write");
        String read = it.getStringExtra("aethon_storage_read");
        if (write != null) {
            view.evaluateJavascript(writeJs(write), new ValueCallback<String>() {
                @Override
                public void onReceiveValue(String n) {
                    Log.i(TAG, "storage wrote keys=" + n + " on " + url);
                }
            });
        }
        if (read != null) {
            String js = "(function(){var ks=" + jsonQuote(read) + ".split(';');var o={};"
                    + "for(var i=0;i<ks.length;i++){try{o[ks[i]]=localStorage.getItem(ks[i]);}catch(e){}}"
                    + "return JSON.stringify(o);})()";
            view.evaluateJavascript(js, new ValueCallback<String>() {
                @Override
                public void onReceiveValue(String v) {
                    Log.i(TAG, "storage readback " + v + " on " + url);
                }
            });
        }
    }

    /** "k=v;k2=v2" written into the current origin's localStorage; returns how many keys were set. */
    private static String writeJs(String pairs) {
        return "(function(){var p=" + jsonQuote(pairs) + ".split(';');var n=0;"
                + "for(var i=0;i<p.length;i++){var x=p[i];var j=x.indexOf('=');"
                + "if(j>0){try{localStorage.setItem(x.slice(0,j),x.slice(j+1));n++;}catch(e){}}}"
                + "return n;})()";
    }

    private static String jsonQuote(String s) {
        StringBuilder b = new StringBuilder("\"");
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '"' || c == '\\') {
                b.append('\\').append(c);
            } else if (c < 0x20) {
                b.append(String.format("\\u%04x", (int) c));
            } else {
                b.append(c);
            }
        }
        return b.append('"').toString();
    }

    /** The page has painted: let the splash go, once. The wrapper draws nothing here. */
    private void revealPage() {
        if (this.pageShown) {
            return;
        }
        this.pageShown = true;
        Log.i(TAG, "page shown, opening released");
    }

    /* What the page can ask the phone for. The four answers below turn the buttons that did nothing
       - camera, microphone, a link that opens a window, a download - into the thing they name. */
    private static final int REQ_AV = 7301;
    private static final int REQ_NOTIF = 7302;
    private PermissionRequest pendingPerm = null;
    private static final String CHANNEL_ID = "orion";

    /* The wrapper's own reading of the platform insets, kept for the page. The page cannot see this
       padding - the WebView sits inside a root view that already carries it, so the page's own
       env(safe-area-inset-*) is correctly zero - and until now it had no way to ask, so its line
       read host=none and the only number anyone could quote was the page's fallback. These four
       numbers are what the wrapper actually padded by. */
    private volatile int hostTop = 0;
    private volatile int hostBottom = 0;
    private volatile int hostLeft = 0;
    private volatile int hostRight = 0;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // The opening, per the owner's decision: the platform splash is the only
        // opening on Android. The wrapper holds that splash until the page has
        // painted its first frame and draws nothing of its own in between, so the
        // window behind the splash is a flat fill with no mark. Below Android 12
        // there is no splash to hold, and the theme's launch_background is the
        // whole opening.
        if (android.os.Build.VERSION.SDK_INT >= 31) {
            getWindow().setBackgroundDrawable(new ColorDrawable(Color.parseColor("#07090f")));
        }
        holdSplashUntilPageDraws();
        Log.i(TAG, "opening: platform splash only, held to the page's first paint; wrapper mark removed");


        web = new WebView(this);

        /* THE PAGE'S OWN NODES, ASKED FOR. A WebView exposes its page to the accessibility tree only when it is
           asked to; on the default the dump of this app carries one WebView node and no text at all (measured
           2026-12-23 on CORTEX, run 51389705804: six nodes, every one of them shell), so uiautomator cannot find
           a control on the glass and a screen reader has the same empty page. This is the one setting behind both,
           and it is the app's, not the gate's. */
        web.setImportantForAccessibility(android.view.View.IMPORTANT_FOR_ACCESSIBILITY_YES);
        web.setBackgroundColor(Color.parseColor("#07090f"));
        assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        // If the page never reports a first paint, let the splash go after 2.5 s:
        // a held splash must not become a stuck one. A migration that has not
        // finished by then is abandoned rather than left holding the screen.
        web.postDelayed(new Runnable() {
            @Override
            public void run() {
                if (MainActivity.this.pageShown) {
                    return;
                }
                /* The splash must not stick, but the migration is not on the splash's clock: a
                   held splash that hides the old page for a second is harmless, a migration
                   abandoned at 2.5 s empties the settings it was meant to carry. */
                Log.i(TAG, "no page paint in 2.5 s, releasing the splash"
                        + (MainActivity.this.migrating ? " (migration still running)" : ""));
                MainActivity.this.revealPage();
            }
        }, 2500);
        web.postDelayed(new Runnable() {
            @Override
            public void run() {
                if (!MainActivity.this.migrating) {
                    return;
                }
                Log.i(TAG, "migration abandoned after 20 s, loading the shell on the new origin");
                MainActivity.this.migrating = false;
                MainActivity.this.pendingStorage = null;
                web.loadUrl(ASSET_ORIGIN);
            }
        }, 20000);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setUserAgentString(PHONE_UA + " ORION-Android/" + BuildConfig.VERSION_NAME);
        /* With this on, window.open and target=_blank come to onCreateWindow below instead of being
           dropped; that hands them to the system browser. */
        s.setSupportMultipleWindows(true);
        s.setJavaScriptCanOpenWindowsAutomatically(true);

        /* window.ORION_HOST.insets() -> {"top":N,"bottom":N,"left":N,"right":N} in px, the wrapper's
           measured insets. The page probes for exactly this and prints the answer in its [insets]
           line; the gate asserts a real host and a non-zero bottom on a device with a bar. */
        web.addJavascriptInterface(new Object() {
            @JavascriptInterface
            public String insets() {
                return "{\"top\":" + hostTop + ",\"bottom\":" + hostBottom
                        + ",\"left\":" + hostLeft + ",\"right\":" + hostRight + "}";
            }
            /* window.ORION_HOST.versionLineRect() -> where the version line is on the screen, in device pixels.
               ORION draws that line as a TextView over the WebView (MainActivity.java:583-600), not as a page element, so the page
               cannot answer this: a DOM probe reports "no ORION version line on the page" for a line a person
               can see, which is what left the manual-update row NOT MEASURED on 2026-12-14. A width or height
               of 0 means the view is not on screen, and the gate must say it did not measure rather than tap
               at a point it guessed. This method lands directly after insets(), which is the interface the page
               already uses for the wrapper's own measurements. */
            @JavascriptInterface
            public String versionLineRect() {
                final int[] r = new int[4];
                final java.util.concurrent.CountDownLatch latch = new java.util.concurrent.CountDownLatch(1);
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        try {
                            TextView v = versionLine;
                            if (v != null && v.isShown()) {
                                int[] xy = new int[2];
                                v.getLocationOnScreen(xy);
                                r[0] = xy[0];
                                r[1] = xy[1];
                                r[2] = v.getWidth();
                                r[3] = v.getHeight();
                            }
                        } finally {
                            latch.countDown();
                        }
                    }
                });
                try {
                    latch.await(1500, java.util.concurrent.TimeUnit.MILLISECONDS);
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                }
                return "{\"x\":" + r[0] + ",\"y\":" + r[1] + ",\"w\":" + r[2] + ",\"h\":" + r[3] + "}";
            }
            /* window.ORION_HOST.perfJson() -> what this device's kernel says about its processor, in
               the shape the shell's Performance panel already parses: cpu.online_count,
               cpu.present_count, cpu.logical_total, cpu.why, cpufreq.policies[] and turbo. The page
               cannot read /sys, so a browser tab gets no answer and says so; inside the app this is
               the answer. A file this device refuses comes back as a "why" string, never as a zero,
               because a zero reads as a measurement and "refused (EACCES)" reads as what happened. */
            @JavascriptInterface
            public String perfJson() {
                return Perf.read();
            }
            /* A notification the page raises while it is not the thing on screen, shown as a phone
               notification. The shell keeps its own copy either way; this is the second surface. */
            @JavascriptInterface
            public void notifyOs(String title, String body) {
                /* Off by the owner's rule of 2026-12-11: no program of ours appears in the notification
                   shade. The page keeps its own copy of the notification in the shell; this method stays
                   because the page calls it, and it posts nothing. */
                Log.i(TAG, "notification suppressed: " + title);
            }

            /* A file the page saved as a blob or a data URL. The download listener cannot fetch those,
               so the page hands the bytes here and they land in Downloads. */
            @JavascriptInterface
            public void saveBase64(String name, String mime, String b64) {
                try {
                    byte[] bytes = Base64.decode(b64 == null ? "" : b64, Base64.DEFAULT);
                    String safe = sanitizeName(name);
                    String type = (mime == null || mime.isEmpty()) ? "application/octet-stream" : mime;
                    if (Build.VERSION.SDK_INT >= 29) {
                        ContentValues v = new ContentValues();
                        v.put(MediaStore.Downloads.DISPLAY_NAME, safe);
                        v.put(MediaStore.Downloads.MIME_TYPE, type);
                        Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                        if (uri == null) {
                            Log.i(TAG, "save failed: no Downloads entry");
                            return;
                        }
                        java.io.OutputStream os = getContentResolver().openOutputStream(uri);
                        if (os == null) {
                            Log.i(TAG, "save failed: no stream");
                            return;
                        }
                        os.write(bytes);
                        os.close();
                        Log.i(TAG, "saved " + safe + " " + bytes.length + " bytes to " + uri);
                    } else {
                        java.io.File dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                        if (dir == null) dir = getFilesDir();
                        if (!dir.exists()) dir.mkdirs();
                        java.io.File f = new java.io.File(dir, safe);
                        java.io.FileOutputStream fo = new java.io.FileOutputStream(f);
                        fo.write(bytes);
                        fo.close();
                        Log.i(TAG, "saved " + safe + " " + bytes.length + " bytes to " + f.getAbsolutePath());
                    }
                } catch (Throwable t) {
                    Log.i(TAG, "save failed: " + t);
                }
            }

            /* The page cannot check for updates itself: it runs from file:///android_asset,
               where fetch cannot read a file: URL at all, and a cross-origin request out of a
               file page is refused before CORS applies. So the wrapper owns the check and the
               page asks here instead of running the web's own exe branch, which compared the
               site's desktop version with this app's. */
            @JavascriptInterface
            public String updateState() {
                return Updater.stateJson();
            }

            /* The page's own "check now", when it wants one, runs the wrapper's check rather
               than a fetch it cannot make. */
            @JavascriptInterface
            public void checkForUpdate() {
                Updater.checkNow(MainActivity.this);
            }
        }, "ORION_HOST");

        web.setWebChromeClient(new WebChromeClient() {
            /* Camera and microphone. Without this the page's getUserMedia never resolves and the
               Camera app is a dead button. The page's request is granted only after the phone's own
               runtime permission has been answered. */
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                try {
                    String[] want = request.getResources();
                    boolean cam = false, mic = false;
                    for (String r : want) {
                        if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) cam = true;
                        else if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) mic = true;
                    }
                    Log.i(TAG, "page asks for " + java.util.Arrays.toString(want));
                    if (!cam && !mic) {
                        request.deny();
                        Log.i(TAG, "page permission denied: unsupported resource");
                        return;
                    }
                    java.util.ArrayList<String> missing = new java.util.ArrayList<String>();
                    if (cam && checkSelfPermission(Manifest.permission.CAMERA)
                            != PackageManager.PERMISSION_GRANTED) {
                        missing.add(Manifest.permission.CAMERA);
                    }
                    if (mic && checkSelfPermission(Manifest.permission.RECORD_AUDIO)
                            != PackageManager.PERMISSION_GRANTED) {
                        missing.add(Manifest.permission.RECORD_AUDIO);
                    }
                    if (missing.isEmpty()) {
                        request.grant(want);
                        Log.i(TAG, "page permission granted");
                    } else {
                        pendingPerm = request;
                        requestPermissions(missing.toArray(new String[0]), REQ_AV);
                    }
                } catch (Throwable t) {
                    Log.i(TAG, "page permission failed: " + t);
                    try { request.deny(); } catch (Throwable ignored) { }
                }
            }

            /* A link that opens a window: hand it to the system browser instead of dropping it. */
            @Override
            public boolean onCreateWindow(WebView view, boolean isDialog, boolean isUserGesture,
                                          Message resultMsg) {
                final WebView probe = new WebView(MainActivity.this);
                probe.setWebViewClient(new WebViewClient() {
                    @Override
                    public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                        openExternally(req.getUrl(), "window");
                        return true;
                    }

                    @Override
                    public boolean shouldOverrideUrlLoading(WebView v, String url) {
                        openExternally(Uri.parse(url), "window-legacy");
                        return true;
                    }
                });
                try {
                    WebView.WebViewTransport transport = (WebView.WebViewTransport) resultMsg.obj;
                    transport.setWebView(probe);
                    resultMsg.sendToTarget();
                    return true;
                } catch (Throwable t) {
                    Log.i(TAG, "window open failed: " + t);
                    return false;
                }
            }

            @Override
            public boolean onConsoleMessage(ConsoleMessage m) {
                // The shell reports its own insets to the console, one line per
                // change: "[insets] padTop=N padBottom=N ... host={...}". That
                // line is the only reading of the shell's own insets there is,
                // and a console line is not evidence unless it reaches the log,
                // so every line the page prints is written here.
                Log.i(TAG, "console " + m.message()
                        + " (" + m.sourceId() + ":" + m.lineNumber() + ")");
                return true;
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                return MainActivity.this.assetLoader == null
                        ? null : MainActivity.this.assetLoader.shouldInterceptRequest(req.getUrl());
            }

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

            @Override
            public void onPageFinished(WebView view, String url) {
                if (MainActivity.this.migrateOnPageFinished(view, url)) {
                    return;
                }
                MainActivity.this.revealPage();
                logLayout("page finished");
                MainActivity.this.storageProbe(view, url);
            }
        });

        /* A download from the page: a normal URL goes to the system download manager, which also
           puts it in the notification shade. A blob or data URL cannot be fetched by it, so the
           page's own bytes come back through saveBase64 above. */
        web.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String userAgent, String contentDisposition,
                                        String mimeType, long contentLength) {
                if (url == null || url.isEmpty()) return;
                Log.i(TAG, "download " + url.substring(0, Math.min(80, url.length())) + " mime=" + mimeType);
                try {
                    if (url.startsWith("blob:") || url.startsWith("data:")) {
                        saveBlob(url, mimeType, guessName(url, contentDisposition, mimeType));
                        return;
                    }
                    DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url));
                    if (mimeType != null && !mimeType.isEmpty()) r.setMimeType(mimeType);
                    if (userAgent != null && !userAgent.isEmpty()) r.addRequestHeader("User-Agent", userAgent);
                    r.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                    r.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS,
                            guessName(url, contentDisposition, mimeType));
                    DownloadManager dm = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
                    if (dm != null) {
                        long id = dm.enqueue(r);
                        Log.i(TAG, "download queued id=" + id);
                    }
                } catch (Throwable t) {
                    Log.i(TAG, "download failed: " + t);
                }
            }
        });

        // The web view fills the window; the version line floats over its
        // bottom-left corner, small and dim, so the desktop layout is untouched.
        FrameLayout rootView = new FrameLayout(this);
        rootView.setBackgroundColor(Color.parseColor("#07090f"));
        rootView.addView(web, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        TextView ver = new TextView(this);
        versionLine = ver;
        ver.setText(getString(R.string.version_line, BuildConfig.VERSION_NAME));
        Updater.watchVersionLine(ver, getString(R.string.version_line, BuildConfig.VERSION_NAME));
        ver.setTextColor(Color.parseColor("#c8d0e0"));
        ver.setTextSize(12f);
        ver.setPadding(18, 8, 18, 8);
        ver.setBackgroundColor(Color.parseColor("#99000000"));
        ver.setContentDescription("orion-version-line");
        Log.i(TAG, "version-line=" + ver.getText());

        /* WHICH WEB BUILD THIS PACKAGE CARRIES, in a line of its own above the app version, because
           they are two different numbers and only one of them used to be visible. The payload is
           frozen when the APK is cut - gate/fetch-web.py takes the live site at that moment - so an
           installed app can be days of web builds behind its own versionName, and until this line
           existed nothing in the app said which web build it held. assets/www/BUILD-STAMP.json is
           written by the cut itself and names the site build and the moment it was taken. Read from
           the package, never from the network: the app must be able to say what it is with no
           connection, which is the same reason the payload is bundled at all. */
        TextView webLine = new TextView(this);
        String webBuild = packagedWebBuild();
        webLine.setText(getString(R.string.web_line, webBuild));
        webLine.setTextColor(Color.parseColor("#98a2b8"));
        webLine.setTextSize(11f);
        webLine.setPadding(18, 6, 18, 6);
        webLine.setBackgroundColor(Color.parseColor("#99000000"));
        webLine.setContentDescription("orion-web-line");
        Log.i(TAG, "web-line=" + webLine.getText());
        if (webBuild.isEmpty()) webLine.setVisibility(View.GONE);
        ver.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                Updater.checkNow(MainActivity.this);
            }
        });
        /* The two lines share one column so the web build sits directly above the app version and
           the version line keeps the bottom corner it has always had. */
        LinearLayout lines = new LinearLayout(this);
        lines.setOrientation(LinearLayout.VERTICAL);
        lines.addView(webLine);
        lines.addView(ver);
        FrameLayout.LayoutParams vlp = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT,
                android.view.Gravity.BOTTOM | android.view.Gravity.START);
        vlp.setMargins(8, 0, 0, 8);
        rootView.addView(lines, vlp);

        /* The window is full screen, so the bars are hidden and swipe back in over the page. Whatever
           the platform reports as a bar or a cutout is padded onto the root view, which puts the
           WebView inside it: the page then sees a zero safe area of its own and nothing is counted
           twice. The line it logs is what the safe-area gate reads. */
        padTarget = rootView;
        rootView.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsets onApplyWindowInsets(View v, WindowInsets insets) {
                applyInsets(insets);
                return insets;
            }
        });

        setContentView(rootView);
        rootView.requestApplyInsets();
        if (getIntent() != null && getIntent().getBooleanExtra("aethon_migtest", false)) {
            /* Gate only: forget that the migration ran, so this launch walks the old origin first. */
            getSharedPreferences("orion", MODE_PRIVATE).edit().remove("httpsMigrated").apply();
        }
        if (getSharedPreferences("orion", MODE_PRIVATE).getBoolean("httpsMigrated", false)) {
            web.loadUrl(ASSET_ORIGIN);
        } else {
            /* One launch on the old origin to carry its storage across, then the shell lives on https. */
            migrating = true;
            web.loadUrl("file:///android_asset/www/index.html");
        }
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
        /* The gate's perf probe: `am start ... --ez aethon_perf_probe true` prints one line,
           "perf {json}", which is the same reading the panel gets. A gate that had to open Settings
           and read a screen could pass on a stale screen; this asserts the bridge itself. Inert
           unless the extra is set. */
        if (getIntent() != null && getIntent().getBooleanExtra("aethon_perf_probe", false)) {
            web.postDelayed(new Runnable() {
                @Override
                public void run() {
                    Log.i(TAG, "perf " + Perf.read());
                }
            }, 3000);
            /* And the same reading asked for the way the panel asks for it: from inside the page, through
               the bridge. The wrapper's own call above proves the reader; this proves the page can reach
               it, which is the thing the panel depends on. */
            web.postDelayed(new Runnable() {
                @Override
                public void run() {
                    web.evaluateJavascript(
                        "try{var f=window.ORION_HOST&&window.ORION_HOST.perfJson;"
                        + "console.log('[perf] host='+(typeof f)"
                        + "+(typeof f==='function'?' cpu='+JSON.stringify(JSON.parse(f()).cpu):''))}"
                        + "catch(e){console.log('[perf] host=error '+e)}", null);
                }
            }, 5000);
        }


        /* No channel and no notification permission prompt: by the owner's rule of 2026-12-11 this app
           puts nothing in the notification shade, and a prompt for a permission nothing uses is a prompt
           for nothing. */

        goFullScreen();
        Updater.checkQuietly(this, getIntent() != null
                && getIntent().getBooleanExtra("orion_auto_update", false));
    }

    /**
     * What the platform reports as a bar or a cutout is padded onto the root view, which puts the
     * WebView inside it: the page then sees a zero safe area of its own and nothing is counted
     * twice. The line it logs is what the safe-area gate reads, so it has to be logged from both the
     * listener and the focus change - the listener alone can go unserved on a window that is created
     * full screen.
     */

    /** Anything the page wants in a window of its own belongs to the system browser, not this shell. */
    private void openExternally(Uri uri, String why) {
        if (uri == null) return;
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(java.util.Locale.ROOT);
        Log.i(TAG, "open external (" + why + ") " + scheme + " " + uri);
        if (!(scheme.equals("http") || scheme.equals("https")
                || scheme.equals("mailto") || scheme.equals("tel"))) {
            return;
        }
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, uri);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        } catch (Throwable t) {
            Log.i(TAG, "no app for " + uri + ": " + t);
        }
    }

    /** The ORION web build packaged inside this APK, with the moment it was taken.
     *
     *  "" when the package carries neither a BUILD-STAMP.json nor a page stamp: a line that says
     *  nothing is better than a number nobody can check. The cut writes assets/www/BUILD-STAMP.json
     *  (.github/workflows/orion-android.yml, "Take the live ORION web and check its viewport"), so
     *  the first branch is the normal one; the second exists for packages cut before that file did,
     *  whose page still carries <meta name="build" content="orion-web-vNNN">.
     */
    private String packagedWebBuild() {
        try (java.io.InputStream in = getAssets().open("www/BUILD-STAMP.json")) {
            java.io.ByteArrayOutputStream bos = new java.io.ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int n;
            while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
            org.json.JSONObject o = new org.json.JSONObject(bos.toString("UTF-8"));
            String stamp = o.optString("stamp", "").trim();
            String at = o.optString("fetched_at", "").trim();
            if (stamp.isEmpty()) return "";
            return at.isEmpty() ? stamp : stamp + ", taken " + at;
        } catch (Throwable t) {
            Log.i(TAG, "web-line: no BUILD-STAMP.json in the package (" + t + ")");
        }
        try (java.io.InputStream in = getAssets().open("www/index.html")) {
            byte[] buf = new byte[64 * 1024];
            int n = in.read(buf);
            String head = n > 0 ? new String(buf, 0, n, "UTF-8") : "";
            java.util.regex.Matcher m = java.util.regex.Pattern
                    .compile("<meta[^>]+name=\"build\"[^>]+content=\"([^\"]+)\"").matcher(head);
            if (m.find()) return m.group(1);
            Log.i(TAG, "web-line: the packaged page carries no build meta either");
        } catch (Throwable t) {
            Log.i(TAG, "web-line: could not read the packaged page (" + t + ")");
        }
        return "";
    }

    /** Ask the page to turn a blob: or data: download into bytes and hand them back. */
    private void saveBlob(String url, String mime, String name) {
        String js = "(function(){var u=" + jsQuote(url) + ";var nm=" + jsQuote(name)
                + ";var mi=" + jsQuote(mime == null ? "" : mime) + ";"
                + "function done(b64,m){try{ORION_HOST.saveBase64(nm,mi||m||'',b64)}"
                + "catch(e){console.log('[save] '+e)}}"
                + "try{if(u.indexOf('data:')===0){var c=u.indexOf(',');var meta=u.slice(5,c);var pay=u.slice(c+1);"
                + "if(meta.indexOf(';base64')>=0){done(pay,meta.replace(';base64',''))}"
                + "else{done(btoa(unescape(encodeURIComponent(decodeURIComponent(pay)))),meta)}return}"
                + "fetch(u).then(function(r){return r.blob()}).then(function(b){var fr=new FileReader();"
                + "fr.onload=function(){var s=String(fr.result);done(s.slice(s.indexOf(',')+1),b.type)};"
                + "fr.readAsDataURL(b)}).catch(function(e){console.log('[save] fetch '+e)})}"
                + "catch(e){console.log('[save] '+e)}})()";
        try {
            web.evaluateJavascript(js, null);
        } catch (Throwable t) {
            Log.i(TAG, "blob save failed: " + t);
        }
    }

    private static String jsQuote(String v) {
        if (v == null) return "''";
        StringBuilder b = new StringBuilder("'");
        for (int i = 0; i < v.length(); i++) {
            char c = v.charAt(i);
            if (c == '\\' || c == '\'') b.append('\\').append(c);
            else if (c == '\n') b.append("\\n");
            else if (c == '\r') b.append("\\r");
            else b.append(c);
        }
        return b.append('\'').toString();
    }

    private String guessName(String url, String contentDisposition, String mime) {
        String name = null;
        try {
            if (contentDisposition != null) {
                java.util.regex.Matcher m = java.util.regex.Pattern
                        .compile("filename\\*?=(?:UTF-8'')?\"?([^\";]+)\"?")
                        .matcher(contentDisposition);
                if (m.find()) name = m.group(1);
            }
        } catch (Throwable ignored) { }
        if (name == null && url != null) {
            int cut = url.indexOf('?');
            String p = cut >= 0 ? url.substring(0, cut) : url;
            int slash = p.lastIndexOf('/');
            if (slash >= 0 && slash + 1 < p.length()) name = p.substring(slash + 1);
        }
        if (name == null || name.trim().isEmpty()) {
            String ext = "";
            if ("image/png".equals(mime)) ext = ".png";
            else if ("application/pdf".equals(mime)) ext = ".pdf";
            else if (mime != null && mime.startsWith("text/")) ext = ".txt";
            name = "orion-download" + ext;
        }
        try {
            name = java.net.URLDecoder.decode(name, "UTF-8");
        } catch (Throwable ignored) { }
        return sanitizeName(name);
    }

    private static String sanitizeName(String name) {
        String n = name == null ? "" : name.replaceAll("[\\\\/:*?\"<>|\\r\\n\\t]", "_").trim();
        if (n.isEmpty()) n = "orion-download";
        if (n.length() > 120) n = n.substring(0, 120);
        return n;
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        super.onRequestPermissionsResult(code, perms, results);
        for (int i = 0; i < perms.length; i++) {
            Log.i(TAG, "perm " + perms[i] + " -> " + (i < results.length ? results[i] : -1));
        }
        if (code != REQ_AV || pendingPerm == null) return;
        PermissionRequest req = pendingPerm;
        pendingPerm = null;
        boolean ok = true;
        for (int r : results) if (r != PackageManager.PERMISSION_GRANTED) ok = false;
        try {
            if (ok) req.grant(req.getResources());
            else req.deny();
            Log.i(TAG, "page permission answered " + ok);
        } catch (Throwable t) {
            Log.i(TAG, "page permission answer failed: " + t);
        }
    }

    private void applyInsets(WindowInsets insets) {
        if (insets == null || padTarget == null) return;
        final boolean statusShown;
        final boolean navShown;
        final int navBottom;
        final int gesture;
        final int ime;
        final int cutTop;
        final int statusTop;
        final int cutLeft;
        final int cutRight;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            statusShown = insets.isVisible(WindowInsets.Type.statusBars());
            navShown = insets.isVisible(WindowInsets.Type.navigationBars());
            navBottom = insets.getInsets(WindowInsets.Type.navigationBars()).bottom;
            gesture = insets.getInsets(WindowInsets.Type.systemGestures()).bottom;
            ime = insets.getInsets(WindowInsets.Type.ime()).bottom;
            cutTop = insets.getInsets(WindowInsets.Type.displayCutout()).top;
            statusTop = insets.getInsets(WindowInsets.Type.statusBars()).top;
            cutLeft = insets.getInsets(WindowInsets.Type.displayCutout()).left;
            cutRight = insets.getInsets(WindowInsets.Type.displayCutout()).right;
        } else {
            statusShown = insets.getSystemWindowInsetTop() > 0;
            navShown = insets.getSystemWindowInsetBottom() > 0;
            navBottom = insets.getSystemWindowInsetBottom();
            gesture = navBottom;
            ime = 0;
            cutTop = 0;
            statusTop = insets.getSystemWindowInsetTop();
            cutLeft = 0;
            cutRight = 0;
        }
        final int padBottom = Math.max(ime, Math.max(navBottom, gesture));
        /* The top is the larger of the status bar and the cutout. This window hides the bars, so in the
           steady state the status bar reports 0 and the cutout is the whole of it - but a swipe from the
           edge brings the bar back over the page for a few seconds, and padding by the cutout alone drew
           the page's first row under it for as long as it was up. */
        final int padTop = Math.max(statusTop, cutTop);
        Log.i(TAG, "insets status=" + statusShown + " nav=" + navShown
                + " ime=" + ime + " navBottom=" + navBottom + " gesture=" + gesture
                + " cutoutTop=" + cutTop + " cutoutLeft=" + cutLeft
                + " cutoutRight=" + cutRight + " statusTop=" + statusTop
                + " padBottom=" + padBottom + " padTop=" + padTop);
        hostTop = padTop;
        hostBottom = padBottom;
        hostLeft = cutLeft;
        hostRight = cutRight;
        padTarget.setPadding(cutLeft, padTop, cutRight, padBottom);
        if (statusShown || navShown) {
            padTarget.post(new Runnable() {
                @Override
                public void run() {
                    goFullScreen();
                }
            });
        }
    }

    private void goFullScreen() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                c.setSystemBarsBehavior(
                        WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                  | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                  | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                  | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                  | View.SYSTEM_UI_FLAG_FULLSCREEN
                  | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            goFullScreen();
            WindowInsets wi = getWindow().getDecorView().getRootWindowInsets();
            if (wi != null) applyInsets(wi);
        }
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) {
            web.goBack();
        } else {
            super.onBackPressed();
        }
    }

    /**
     * Bring the page back to the front after another activity has covered it.
     *
     * A WebView behind the camera, the file picker or an external browser is
     * told its view is not visible, and the browser freezes the page: its
     * timers stop, its paint stops, and it cannot bring itself back. onResume()
     * and resumeTimers() alone do not undo that, because from the page's point
     * of view the view never became visible again. Toggling the view's
     * visibility makes the view hierarchy tell the WebView it is visible, which
     * is what releases the frozen page. Both calls happen in one message, so no
     * frame is drawn between them and nothing flashes.
     */
    private void bringPageBack(String why) {
        if (web == null) {
            return;
        }
        try {
            web.onResume();
            web.resumeTimers();
            web.setVisibility(View.INVISIBLE);
            web.setVisibility(View.VISIBLE);
            web.requestFocus();
            Log.i(TAG, "lifecycle page brought back (" + why + ")");
            web.postDelayed(new Runnable() {
                @Override
                public void run() {
                    if (web == null) {
                        return;
                    }
                    web.evaluateJavascript(
                            "(function(){try{return 'vis='+document.visibilityState"
                          + "+' hidden='+document.hidden}catch(e){return 'err '+e}})()",
                            v -> Log.i(TAG, "after " + why + " " + v));
                }
            }, 1500);
        } catch (Throwable t) {
            Log.i(TAG, "lifecycle bring back failed: " + t);
        }
    }

    /* What the page actually laid out at: the width it took, the width its
       content wants (scrollWidth, so a page wider than the viewport shows up as a
       horizontal scroll on the phone), and whether it is taller than wide. The
       build gate asserts these numbers instead of trusting the layout mode. */
    private void logLayout(final String why) {
        if (web == null) {
            return;
        }
        web.evaluateJavascript(
                "(function(){try{var d=document.documentElement;"
              + "return 'w='+window.innerWidth+' sw='+d.scrollWidth"
              + "+' h='+window.innerHeight+' sh='+d.scrollHeight"
              + "+' ua='+(navigator.userAgent.indexOf('Mobile')>=0?'mobile':'desktop')"
              + "}catch(e){return 'err '+e}})()",
                new ValueCallback<String>() {
                    @Override
                    public void onReceiveValue(String value) {
                        String v = value == null ? "" : value.replace("\"", "");
                        Log.i(TAG, "layout=" + v + " (" + why + ")");
                        java.util.regex.Matcher m =
                                java.util.regex.Pattern.compile("w=([0-9]+)").matcher(v);
                        if (m.find()) {
                            Log.i(TAG, "viewport=" + m.group(1));
                        }
                    }
                });
    }

    /* A window size change (the gate sets the phone's logical size) keeps this
       activity alive because it handles the change itself, so the page is asked
       again rather than waiting for a reload that never comes. */
    @Override
    public void onConfigurationChanged(android.content.res.Configuration c) {
        super.onConfigurationChanged(c);
        if (web != null) {
            web.postDelayed(new Runnable() {
                @Override
                public void run() {
                    logLayout("configuration changed");
                }
            }, 1200);
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        UpdateAnnouncer.announce(this); // the app is the new version; say so here
        bringPageBack("resume");
        Updater.resumePendingInstall(this);
        Updater.checkQuietly(this);
    }
}
