package dev.aethongroup.prism;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.View;
import android.view.ViewTreeObserver;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import androidx.webkit.WebViewAssetLoader;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;

/**
 * PRISM for Android: the PRISM shell, bundled, laid out at desktop width and
 * scaled to the screen. Everything the shell needs is inside the APK, so it
 * opens with no network; the app checks for its own updates on start.
 *
 * Sign-in comes back through this app's own scheme. The account backend refuses
 * a file:// return, so the shell tells the page to use aethonprism://auth and
 * this activity catches that URL, hands the code to the page, and the page
 * exchanges it through the bridge.
 */
public class MainActivity extends Activity {

    static final String TAG = "PRISM";

    /* The return URL this app can catch. Registered in the manifest below. */
    static final String RETURN_URL = "aethonprism://auth";

    // A desktop browser identity, so anything in the shell that sniffs the user
    // agent sees a computer, not a phone.
    static final String DESKTOP_UA =
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
          + "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

    private WebView web;

    /* Capture permissions are asked for at the moment a feature needs them, never up front: on ColorOS a
       run of dialogs at first launch is denied by reflex, and a permission granted before the person has
       seen what it is for is one they will switch off later. The WebView's own capture request
       (getUserMedia behind Record, Voiceover or Photo) is parked here until Android answers. */
    private static final int REQ_CAPTURE = 91;
    private PermissionRequest pendingCapture;

    /* The file picker. A WebView cancels <input type="file"> unless the shell answers onShowFileChooser,
       and the page's Import button is exactly that input: on the phone it did nothing at all, so the
       editor could not take a file in. The callback is parked here until Android returns a pick. */
    private static final int REQ_FILE = 92;
    private ValueCallback<Uri[]> pendingFiles;

    /* Element fullscreen (the stage's full-preview button) needs a view to fill; a WebView ignores
       requestFullscreen without one. */
    private FrameLayout fullscreenHost;
    private WebChromeClient.CustomViewCallback fullscreenCallback;
    private final java.util.Set<String> deniedOnce = new java.util.HashSet<>();

    /* The page is served from this https origin instead of file:///android_asset. A WebView refuses
       getUserMedia on a file:// page before Android is ever asked, so no manifest entry and no
       onPermissionRequest override could ever produce a permission sheet there. The host is the one
       androidx.webkit reserves for exactly this. */
    static final String ASSET_ORIGIN = "https://appassets.androidplatform.net/assets/index.html";
    private WebViewAssetLoader assetLoader;
    /* The page's localStorage lives per origin, so moving the page to https leaves everything saved
       under file:// behind. On the first launch after this change the old origin is read once and copied
       into the new one before the shell is shown there. */
    private boolean migrating;
    private String pendingStorage;

    private boolean granted(String perm) {
        return checkSelfPermission(perm) == android.content.pm.PackageManager.PERMISSION_GRANTED;
    }

    /* The window's real insets, in device pixels, and whether one has arrived yet. They are kept so
       they can be handed to the page again: the first insets land during the first layout, which is
       before the page has a document, and evaluateJavascript into a page that is still loading is
       dropped. Run 47725689081 came back with --native-sat empty and the first top-bar control 4px
       from the top of the screen on a device with a 128px cutout. */
    private int insTop, insBottom, insLeft, insRight;
    private boolean insetsReady;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        /* Below Android 12 the starting window itself is static XML - the system builds it in its own
           process and cannot load this app's classes, so a <drawable class="..."> there fails with
           InflateException (measured on API 30, run 47731923008). What this does is the window behind
           the WebView, which is the frame the person looks at while the shell loads: drawn at the
           page's own rule, a square box of 0.296 of the short side with the mark contained, instead of
           a bitmap the system stretches to a window of a different aspect. */
        if (Build.VERSION.SDK_INT < 31) {
            getWindow().setBackgroundDrawable(
                    new SplashMarkDrawable(this, R.drawable.splash_mark, 0xFF07040A, 0.296f));
        }

        web = new WebView(this);

        /* THE PAGE'S OWN NODES, ASKED FOR. A WebView exposes its page to the accessibility tree only when it is
           asked to; on the default the dump of this app carries one WebView node and no text at all (measured
           2026-12-23 on CORTEX, run 51389705804: six nodes, every one of them shell), so uiautomator cannot find
           a control on the glass and a screen reader has the same empty page. This is the one setting behind both,
           and it is the app's, not the gate's. */
        web.setImportantForAccessibility(android.view.View.IMPORTANT_FOR_ACCESSIBILITY_YES);
        /* Transparent, so the window behind it keeps drawing the mark until the page paints. With the
           WebView opaque and the root view a flat fill, the mark vanished the moment the WebView was
           attached and came back only when the page painted: measured 0 mark pixels at 578 and 1358 ms
           after the first frame, mark back at 2058 ms, on two separate runs of the same build (run
           47738996742, attempts 1 and 2, identical pixel counts). The page's own first frame carries
           the same mark at the same 29.6% of the short side, so nothing steps in size at the hand-over. */
        web.setBackgroundColor(Color.TRANSPARENT);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setUserAgentString(DESKTOP_UA + " PRISM-Android/" + BuildConfig.VERSION_NAME);

        /* target="_blank" has to reach onCreateWindow below, or a WebView drops the navigation with
           no error: the Drive card's open link was one of those. */
        s.setSupportMultipleWindows(true);
        web.addJavascriptInterface(new NativeBridge(), "PrismNative");
        web.addJavascriptInterface(new PermBridge(), "AndroidPerm");
        Ui.attach(web);
        /* Console messages reach logcat, so the launch gate can read the app's own clock instead of
           inferring timings from a frame strip that is slower than the thing being measured. The page
           logs PRISMCLOCK marks from performance.now(); this is the pipe. */
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(android.webkit.ConsoleMessage m) {
                Log.i(TAG, "console: " + m.message() + " (" + m.sourceId() + ":" + m.lineNumber() + ")");
                return true;
            }

            /* The page asked for the microphone or the camera. Android's own dialog answers this: nothing
               is granted until the person taps Allow on the system sheet. Without this override the WebView
               refuses every capture request, which is why Record and Voiceover used to fail with the app's
               own explanation instead of a permission dialog. */
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                final String[] res = request.getResources();
                java.util.List<String> need = new java.util.ArrayList<>();
                for (String r : res) {
                    if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r) && !granted(android.Manifest.permission.RECORD_AUDIO))
                        need.add(android.Manifest.permission.RECORD_AUDIO);
                    else if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r) && !granted(android.Manifest.permission.CAMERA))
                        need.add(android.Manifest.permission.CAMERA);
                }
                if (need.isEmpty()) { request.grant(res); return; }
                if (pendingCapture != null) { try { pendingCapture.deny(); } catch (Exception e) {} }
                pendingCapture = request;
                requestPermissions(need.toArray(new String[0]), REQ_CAPTURE);
            }

            @Override
            public void onPermissionRequestCanceled(PermissionRequest request) {
                if (pendingCapture == request) pendingCapture = null;
            }

            /* <input type="file">. The page's Import, Replace media and Import .prism all click a hidden
               file input, and Android's default answer to that is to cancel the picker silently. The
               system picker is used rather than a custom one so the person gets their own Files app. */
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (pendingFiles != null) {
                    try { pendingFiles.onReceiveValue(null); } catch (Exception e) { Log.w(TAG, "old pick: " + e); }
                }
                pendingFiles = cb;
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                java.util.List<String> mimes = new java.util.ArrayList<>();
                String[] types = (params == null) ? null : params.getAcceptTypes();
                if (types != null) {
                    for (String t : types) if (t != null && !t.trim().isEmpty()) mimes.add(t.trim());
                }
                if (mimes.isEmpty()) {
                    i.setType("*/*");
                } else {
                    i.setType(mimes.size() == 1 ? mimes.get(0) : "*/*");
                    i.putExtra(Intent.EXTRA_MIME_TYPES, mimes.toArray(new String[0]));
                }
                i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,
                        params != null && params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                try {
                    startActivityForResult(i, REQ_FILE);
                } catch (Exception e) {
                    Log.w(TAG, "file picker: " + e);
                    pendingFiles = null;
                    return false;
                }
                return true;
            }

            /* The stage's full-preview button calls requestFullscreen. Without this the call is dropped. */
            @Override
            public void onShowCustomView(View v, CustomViewCallback cb) {
                if (fullscreenHost != null) { cb.onCustomViewHidden(); return; }
                fullscreenHost = new FrameLayout(MainActivity.this);
                fullscreenHost.setBackgroundColor(Color.BLACK);
                fullscreenHost.addView(v, new FrameLayout.LayoutParams(
                        FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
                android.view.ViewGroup parent = (android.view.ViewGroup) web.getParent();
                if (parent != null) {
                    parent.addView(fullscreenHost, new FrameLayout.LayoutParams(
                            FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
                }
                web.setVisibility(View.GONE);
                fullscreenCallback = cb;
                goFullScreen();
            }

            @Override
            public void onHideCustomView() {
                if (fullscreenHost == null) return;
                android.view.ViewGroup parent = (android.view.ViewGroup) web.getParent();
                if (parent != null) parent.removeView(fullscreenHost);
                fullscreenHost = null;
                web.setVisibility(View.VISIBLE);
                if (fullscreenCallback != null) {
                    try { fullscreenCallback.onCustomViewHidden(); } catch (Exception e) { Log.w(TAG, "fullscreen hide: " + e); }
                    fullscreenCallback = null;
                }
                goFullScreen();
            }

            /* A new window belongs in the real browser: Google refuses its own consent pages in a
               WebView, and the page only opens links it cannot render itself. */
            @Override
            public boolean onCreateWindow(WebView view, boolean isDialog, boolean isUserGesture, android.os.Message resultMsg) {
                WebView probe = new WebView(MainActivity.this);
                probe.setWebViewClient(new WebViewClient() {
                    @Override
                    public boolean shouldOverrideUrlLoading(WebView v, android.webkit.WebResourceRequest req) {
                        openExternal(req.getUrl().toString());
                        v.destroy();
                        return true;
                    }
                });
                WebView.WebViewTransport transport = (WebView.WebViewTransport) resultMsg.obj;
                transport.setWebView(probe);
                resultMsg.sendToTarget();
                return true;
            }
        });
        /* The service worker is refused because a worker would keep answering from its own cache after
           an APK update put new bytes in assets/, which is a stale shell nobody can clear: in the app
           the assets ARE the cache. The refusal lives in shouldInterceptRequest below, not as a second
           path handler: WebViewAssetLoader requires a handler path to end in '/', so registering
           "/assets/sw.js" threw IllegalArgumentException in build() and the app died before its first
           frame - which is how 1.0.97 through 1.0.100 shipped and never opened. */
        assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();
        web.setWebViewClient(new WebViewClient() {
            @Override
            public android.webkit.WebResourceResponse shouldInterceptRequest(WebView view, android.webkit.WebResourceRequest req) {
                String u = req.getUrl().toString();
                if (u.endsWith("/assets/sw.js") || u.contains("/assets/sw.js?")) {
                    return new android.webkit.WebResourceResponse("text/plain", "utf-8", 404, "Not Found",
                            new java.util.HashMap<String, String>(), null);
                }
                return assetLoader.shouldInterceptRequest(req.getUrl());
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (migrating) {
                    /* Old origin: read what the page saved there and carry it across. */
                    if (url != null && url.startsWith("file:")) {
                        view.evaluateJavascript(
                                "(function(){try{return JSON.stringify(Object.assign({},localStorage));}catch(e){return '{}';}})()",
                                new ValueCallback<String>() {
                                    @Override
                                    public void onReceiveValue(String v) {
                                        pendingStorage = v;
                                        web.loadUrl(ASSET_ORIGIN);
                                    }
                                });
                        return;
                    }
                    /* New origin: write those keys in before anything else runs, then stop migrating. */
                    if (url != null && url.startsWith("https://appassets.androidplatform.net")) {
                        String dump = (pendingStorage == null || "null".equals(pendingStorage)) ? "{}" : pendingStorage;
                        view.evaluateJavascript(
                                "(function(){try{var o=" + dump + ";var n=0;for(var k in o){try{localStorage.setItem(k,o[k]);n++;}catch(e){}}return n;}catch(e){return -1;}})()",
                                new ValueCallback<String>() {
                                    @Override
                                    public void onReceiveValue(String n) {
                                        Log.i(TAG, "storage migrated keys=" + n);
                                        getSharedPreferences("prism", MODE_PRIVATE).edit()
                                                .putBoolean("httpsMigrated", true).apply();
                                        migrating = false;
                                        pendingStorage = null;
                                        pushSafeAreas();
                                    }
                                });
                    }
                }
                // The account page hands the code back to the app's scheme, not to a file://
                // URL: the backend refuses those. Set before anyone can tap sign-in.
                view.evaluateJavascript("window.AethonReturn=" + "'" + RETURN_URL + "'", null);
                // Proof for the build gate that the shell is laying out at the
                // desktop width rather than the phone width.
                view.evaluateJavascript("window.PRISM_NATIVE={version:'" + BuildConfig.VERSION_NAME
                        + "',platform:'android'}", null);
                view.evaluateJavascript("window.innerWidth", new ValueCallback<String>() {
                    @Override
                    public void onReceiveValue(String value) {
                        Log.i(TAG, "viewport=" + value);
                    }
                });
                // Where the page starts on the SCREEN, not only where it starts in the window. A rect the page
                // reports is measured from its own top-left, and the page does not start at the top of the
                // screen: a status bar, a docked bar or a cutout can put it below. FERRY's gate missed a
                // control by 2 device pixels on 14 December for exactly this and read as "the app opened the
                // wrong picker" for two runs. Only the app can see this, so the app says it, and the gate
                // adds it to every rect before it taps - and refuses to tap at all when this line is absent.
                view.post(new Runnable() {
                    @Override
                    public void run() {
                        int[] loc = new int[2];
                        view.getLocationOnScreen(loc);
                        Log.i(TAG, "probe=weborigin x=" + loc[0] + " y=" + loc[1]);
                    }
                });
                // Now there is a document to hand the insets to, and the app's own bottom bar exists
                // to dock the version line above. Both are repeated once the first paint has settled.
                pushSafeAreas();
                view.postDelayed(new Runnable() {
                    @Override
                    public void run() { pushSafeAreas(); }
                }, 600);
                view.postDelayed(new Runnable() {
                    @Override
                    public void run() { pushSafeAreas(); }
                }, 1800);
            }
        });

        // The web view fills the window. Nothing is drawn over it: a version badge floating on the
        // bottom-left corner sat on top of the editor's own controls, which is a defect no matter how
        // small the label is. The version and the update check now live in the app's About surface,
        // through window.PRISM_NATIVE and PrismNative.checkUpdate().
        FrameLayout rootView = new FrameLayout(this);
        /* The same rule as the pre-31 window drawable, and now on every API level: fill plus the mark
           at 0.296 of the short side. This is what the person sees from the activity's first frame
           until the page's own first paint, so there is no frame in the launch that has no mark. */
        rootView.setBackground(new SplashMarkDrawable(this, R.drawable.splash_mark, 0xFF07040A, 0.296f));
        rootView.addView(web, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(rootView);
        applySafeAreas(rootView);
        if (getSharedPreferences("prism", MODE_PRIVATE).getBoolean("httpsMigrated", false)) {
            web.loadUrl(ASSET_ORIGIN);
        } else {
            /* One launch on the old origin to carry its storage over, then the shell lives on https. */
            migrating = true;
            web.loadUrl("file:///android_asset/index.html");
        }

        handleReturn(getIntent());
        goFullScreen();
        Updater.checkQuietly(this, getIntent() != null
                && getIntent().getBooleanExtra("prism_auto_update", false));
    }

    /* Nothing may be drawn under the status bar, the gesture bar or a camera cutout. A WebView does not
       report env(safe-area-inset-*), so the real insets are measured here and handed to the page as CSS
       variables; index.html reads max(env(...), var(--native-sa*)), which keeps a browser and this shell
       on the same rule. The keyboard is included: when it is up, the bottom inset becomes its height, so
       the mode bar and any input row sit above it instead of behind it.

       The insets are device pixels and the page thinks in CSS pixels, so they are divided by the display
       density before they are written: this shell lays the page out at the device width (viewport=412 on
       a 1080px screen, density 2.625), where one CSS pixel is one density-independent pixel. Handing the
       page "128px" for a 128-device-pixel cutout would have asked for a third of the screen. */
    private void applySafeAreas(View root) {
        root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsets onApplyWindowInsets(View v, WindowInsets insets) {
                takeInsets(insets);
                return insets;
            }
        });
        // The listener above is the intended path, and in run 47727708421 it never fired: every line in
        // the device log said ready=false, so the page never received a single inset and the mode bar
        // ran into the gesture area. A layout listener reads the window's own insets and fires on every
        // layout change, which is also what happens when the keyboard opens or the device rotates.
        root.getViewTreeObserver().addOnGlobalLayoutListener(
                new ViewTreeObserver.OnGlobalLayoutListener() {
                    @Override
                    public void onGlobalLayout() { readAndPush(); }
                });
        root.requestApplyInsets();
        readAndPush();
    }

    private void takeInsets(WindowInsets insets) {
        if (insets == null) return;
        int top, bottom, left, right;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            // The mandatory gesture area is included on purpose: the shell hides the system bars, so the
            // navigation bar reports nothing, and without it the mode bar runs to the last row of the
            // screen with the gesture pill drawn over it.
            android.graphics.Insets i = insets.getInsets(
                    WindowInsets.Type.systemBars()
                  | WindowInsets.Type.displayCutout()
                  | WindowInsets.Type.mandatorySystemGestures()
                  | WindowInsets.Type.ime());
            top = i.top; bottom = i.bottom; left = i.left; right = i.right;
        } else {
            top = insets.getSystemWindowInsetTop();
            bottom = insets.getSystemWindowInsetBottom();
            left = insets.getSystemWindowInsetLeft();
            right = insets.getSystemWindowInsetRight();
        }
        if (insetsReady && top == insTop && bottom == insBottom
                && left == insLeft && right == insRight) return;
        insTop = top; insBottom = bottom; insLeft = left; insRight = right;
        insetsReady = true;
        Log.i(TAG, "insets t=" + top + " b=" + bottom + " l=" + left + " r=" + right);
        pushSafeAreas();
    }

    /* The window's own insets, read from the decor view. Independent of whether the listener fires. */
    private void readAndPush() {
        View decor = getWindow() != null ? getWindow().getDecorView() : null;
        if (decor == null) return;
        takeInsets(decor.getRootWindowInsets());
    }

    private void pushSafeAreas() {
        Log.i(TAG, "pushSafeAreas ready=" + insetsReady + " web=" + (web != null)
                + " t=" + insTop + " b=" + insBottom);
        if (web == null || !insetsReady) return;
        float d = getResources().getDisplayMetrics().density;
        String js = "(function(){var s=document.documentElement.style;"
                + "s.setProperty('--native-sat','" + (insTop / d) + "px');"
                + "s.setProperty('--native-sab','" + (insBottom / d) + "px');"
                + "s.setProperty('--native-sal','" + (insLeft / d) + "px');"
                + "s.setProperty('--native-sar','" + (insRight / d) + "px');"
                + "window.dispatchEvent(new Event('resize'));})()";
        web.evaluateJavascript(js, null);
    }

    /* Fullscreen is the window laying out across the whole screen, not content drawn under bars that are
       still there. Decor-fits-system-windows is off on R+, and the bars are hidden and come back only as a
       transient swipe. The existing onResume and onWindowFocusChanged re-apply it, because a dialog, the
       keyboard or a permission sheet brings the bars back and they would otherwise stay. */
    private void goFullScreen() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            getWindow().setDecorFitsSystemWindows(false);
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

    /* Android's answer to a runtime request. A capture request that was waiting is granted only if the
       person allowed everything it needed; otherwise it is denied and the page says so in its own words. */
    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        super.onRequestPermissionsResult(code, perms, results);
        boolean all = results.length > 0;
        for (int i = 0; i < results.length; i++) {
            if (results[i] != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                all = false;
                if (perms != null && i < perms.length) deniedOnce.add(perms[i]);
            }
        }
        if (code == REQ_CAPTURE && pendingCapture != null) {
            try {
                if (all) pendingCapture.grant(pendingCapture.getResources());
                else pendingCapture.deny();
            } catch (Exception e) { Log.w(TAG, "capture grant: " + e); }
            pendingCapture = null;
        }
    }

    /* The permission surface the page talks to. request() is the one that matters: it fires Android's own
       dialog at the moment a feature is used. settings() is only right for a permission the system will not
       ask about again, so the page calls it only when get() reports a denial that cannot be re-asked. */
    private class PermBridge {
        private String permFor(String kind) {
            if ("mic".equals(kind)) return android.Manifest.permission.RECORD_AUDIO;
            if ("cam".equals(kind)) return android.Manifest.permission.CAMERA;
            if ("store".equals(kind) && Build.VERSION.SDK_INT < 29) return android.Manifest.permission.WRITE_EXTERNAL_STORAGE;
            return null;
        }

        @android.webkit.JavascriptInterface
        public String get(String kind) {
            String p = permFor(kind);
            if (p == null) return "unsupported";
            if (granted(p)) return "granted";
            if (deniedOnce.contains(p) && !shouldShowRequestPermissionRationale(p)) return "denied";
            return "prompt";
        }

        @android.webkit.JavascriptInterface
        public void request(final String kind) {
            final String p = permFor(kind);
            if (p == null) return;
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (!granted(p)) requestPermissions(new String[]{p}, REQ_CAPTURE);
                }
            });
        }

        @android.webkit.JavascriptInterface
        public void settings(String kind) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        startActivity(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                Uri.parse("package:" + getPackageName())));
                    } catch (Exception e) { Log.w(TAG, "settings: " + e); }
                }
            });
        }
    }

    /* The page's own way to ask for an update check, so the version line does not have to be an
       overlay on top of the editor. */
    private class NativeBridge {
        @android.webkit.JavascriptInterface
        public void checkUpdate() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() { Updater.checkNow(MainActivity.this); }
            });
        }

        /* The export wrapper asks for navigator.wakeLock, which a WebView does not have: the request fails
           inside a try/catch and a long export could run with the screen asleep. */
        @android.webkit.JavascriptInterface
        public void keepAwake(final boolean on) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        if (on) getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                        else getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    } catch (Exception e) { Log.w(TAG, "keep awake: " + e); }
                }
            });
        }

        /* Google Drive consent has to happen in the real browser: Google refuses OAuth in a WebView. */
        @android.webkit.JavascriptInterface
        public void driveConnect() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() { DriveAuth.start(MainActivity.this, web); }
            });
        }

        /* Saving an export where the person can find it. The page opens a session, sends chunks and closes
           it, so a finished video never crosses the bridge as one enormous string. */
        @android.webkit.JavascriptInterface
        public String saveBegin(final String name, final String mime) {
            if (android.os.Build.VERSION.SDK_INT < 29
                    && checkSelfPermission(android.Manifest.permission.WRITE_EXTERNAL_STORAGE)
                    != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        requestPermissions(new String[]{android.Manifest.permission.WRITE_EXTERNAL_STORAGE}, 42);
                    }
                });
                return "err:permission";
            }
            return SaveBridge.begin(MainActivity.this, name, mime);
        }

        @android.webkit.JavascriptInterface
        public String saveChunk(final String token, final String base64) {
            return SaveBridge.chunk(MainActivity.this, token, base64);
        }

        @android.webkit.JavascriptInterface
        public String saveEnd(final String token) {
            return SaveBridge.end(MainActivity.this, token);
        }

        @android.webkit.JavascriptInterface
        public void saveAbort(final String token) {
            SaveBridge.abort(MainActivity.this, token);
        }

        /* The system share sheet with the saved file attached. */
        @android.webkit.JavascriptInterface
        public void shareFile(final String uri, final String mime, final String name) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() { SaveBridge.share(MainActivity.this, uri, mime, name); }
            });
        }

        /* The page reports which button a shell dialog got. 1 is the positive one, 0 anything else. */
        @android.webkit.JavascriptInterface
        public void uiResult(final String id, final int which) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() { Ui.result(id, which); }
            });
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleReturn(intent);
    }

    /* aethonprism://auth?code=... - hand the code to the page, which exchanges it. */
    /* The picker's answer. Everything the person chose is handed back to the waiting file input. */
    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQ_FILE) {
            Uri[] picked = null;
            if (resultCode == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    int n = data.getClipData().getItemCount();
                    picked = new Uri[n];
                    for (int k = 0; k < n; k++) picked[k] = data.getClipData().getItemAt(k).getUri();
                } else if (data.getData() != null) {
                    picked = new Uri[]{ data.getData() };
                }
            }
            Log.i(TAG, "file picker returned " + (picked == null ? "nothing" : picked.length + " file(s)"));
            if (pendingFiles != null) {
                try { pendingFiles.onReceiveValue(picked); } catch (Exception e) { Log.w(TAG, "pick answer: " + e); }
                pendingFiles = null;
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    /* Anything the page cannot render inside itself opens where it belongs. */
    private void openExternal(String url) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        } catch (Exception e) {
            Log.w(TAG, "open external: " + e);
        }
    }

    private void handleReturn(Intent intent) {
        if (intent == null || intent.getData() == null) return;
        Uri u = intent.getData();
        if (!"aethonprism".equals(u.getScheme())) return;
        final String code = u.getQueryParameter("code");
        if (code == null || code.isEmpty()) return;
        Log.i(TAG, "sign-in return received");
        web.post(new Runnable() {
            @Override
            public void run() {
                web.evaluateJavascript(
                    "(function(){try{if(window.AethonAuth&&AethonAuth.finish){AethonAuth.finish('"
                    + code.replace("'", "") + "');return true;}}catch(e){}return false;})()", null);
            }
        });
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) goFullScreen();
    }

    @Override
    public void onBackPressed() {
        if (fullscreenHost != null) {
            /* Back out of full screen before it backs out of the page. */
            if (web != null) web.evaluateJavascript("(function(){try{document.exitFullscreen&&document.exitFullscreen();}catch(e){}})()", null);
            return;
        }
        if (web != null && web.canGoBack()) {
            web.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    public void onConfigurationChanged(android.content.res.Configuration config) {
        super.onConfigurationChanged(config);
        goFullScreen();
        readAndPush();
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

    @Override
    protected void onResume() {
        super.onResume();
        UpdateAnnouncer.announce(this); // the app is the new version; say so here
        goFullScreen();
        bringPageBack("resume");
        readAndPush();
        Updater.resumePendingInstall(this);
        Updater.checkQuietly(this);
    }
}
