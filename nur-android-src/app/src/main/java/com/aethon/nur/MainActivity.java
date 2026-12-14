package com.aethon.nur;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.provider.MediaStore;
import android.util.Log;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.GeolocationPermissions;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import androidx.core.content.FileProvider;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import java.io.File;
import java.util.ArrayList;
import java.util.List;

/**
 * نور: the store at nur-store.pages.dev as an app. It opens straight
 * into the site with no browser bar, the back button walks the site's own
 * history, and the app updates itself in place.
 *
 * The microphone and the camera are part of that: the store's pages use them
 * for voice input and for photo uploads. A WebView refuses getUserMedia
 * outright unless the app answers WebChromeClient.onPermissionRequest, and it
 * cannot answer honestly unless it holds the matching Android permission. So
 * the page's request is what triggers the Android dialog, at the moment the
 * page asks, and the page is granted only once that permission is really held.
 * Nothing is sent to Settings.
 *
 * Cold start: the window is put up and painted before the WebView is built, so
 * the app answers the launcher immediately and never shows an unresponsive
 * window while the store's own page is still coming up.
 */
public class MainActivity extends Activity {

    static final String TAG = "NUR";
    // The one reciter whose recitations are inside the APK. The page asks the CDN for whichever
    // reciter the person picked, and the bundled files are named only by their six-digit verse id,
    // so a name test alone answered every reciter with this folder's verse (reported 2026-12-11:
    // the picker changed the label and the same voice played).
    // Which reciter the APK actually carries, read from the build's own stamp at startup. Empty when
    // the build did not record one, and then nothing is answered from the bundle: streaming a voice is
    // recoverable, playing the wrong voice while the person asked for another is not.
    volatile String bundledReciter = "";
    /**
     * aapt strips a ".gz" extension from an asset and stores the decompressed bytes under the
     * stem, so the package cannot carry the eight hadith packs under their real names. It carries
     * them as data/hd/x.json.gz.bin, which aapt leaves alone, name and gzip bytes together, and
     * this answers a request for the real name from that file. The mapping itself is GzBinRule:
     * one rule, no list to drift. A path the rule does not cover goes to the normal asset handler
     * untouched, so a file that is really on disk under its own name still wins.
     */
    private static final class GzBinHandler implements androidx.webkit.WebViewAssetLoader.PathHandler {
        private final android.content.res.AssetManager assets;
        private final androidx.webkit.WebViewAssetLoader.PathHandler inner;

        GzBinHandler(android.content.res.AssetManager assets,
                     androidx.webkit.WebViewAssetLoader.PathHandler inner) {
            this.assets = assets;
            this.inner = inner;
        }

        @Override
        public android.webkit.WebResourceResponse handle(String path) {
            String serve = GzBinRule.assetToServe(path, assetExists(path));
            if (serve != null) {
                try {
                    return new android.webkit.WebResourceResponse("application/gzip", null, assets.open(serve));
                } catch (java.io.IOException e) {
                    Log.w(TAG, "gzbin-miss " + path + " -> " + serve + " " + e.getMessage());
                }
            }
            return inner.handle(path);
        }

        /** Is this exact path in the package, as named? The rule only applies when it is not. */
        private boolean assetExists(String path) {
            try (java.io.InputStream probe = assets.open(path)) {
                return true;
            } catch (java.io.IOException e) {
                return false;
            }
        }
    }

    private androidx.webkit.WebViewAssetLoader assetLoader;
    /* The site is packaged in the APK and served from the app's own origin, not loaded from the
       network. A Capacitor-style https origin rather than file://, because the page registers a
       service worker at directory scope and plays its recitation from its own audio/ directory:
       both need a real origin, and both then work offline. */
    static final String ORIGIN = "https://appassets.androidplatform.net";
    static final String SITE = ORIGIN + "/assets/www/index.html";

    private static final int REQ_PAGE_PERMISSIONS = 4001;
    private static final int REQ_FILE_CHOOSER = 4002;
    private static final int REQ_CAMERA = 4003;
    private static final int REQ_GEO = 4011;
    private String pendingGeoOrigin;
    private GeolocationPermissions.Callback pendingGeoCallback;

    /**
     * The store page's own background (its --bg). The window, the root view and
     * the WebView are all painted this colour, so the frame Android puts up
     * before the page paints is the same colour as the page: there is no
     * coloured screen, no flash and no logo in front of the store.
     */
    /* The surface behind the page is the launch surface's own colour, resolved from the same
       resource the cover's drawable uses (@color/splash_bg: #f4efe8 light, #0a0d0b night). It used
       to be this literal, which meant the cover was themed and the two surfaces behind it were not.
       Kept only as the fallback for the case where the resource cannot resolve. */
    static final String PAGE_BG_FALLBACK = "#f4efe8";
    private String pageBgHex = PAGE_BG_FALLBACK;

    private FrameLayout root;
    private WebView web;
    private PermissionRequest pendingPageRequest;
    private ValueCallback<Uri[]> pendingFileCallback;
    private String[] pendingAndroidPermissions = new String[0];
    private boolean backProbePushed;
    private android.widget.EditText probeField;
    private Uri cameraOutputUri;
    private long createdMs;
    private boolean firstPaintLogged;
    // The WebView's own surface is black until the page draws its first frame,
    // and the window's cream background is behind it. So the page stays hidden
    // until it has content, and the system splash stays up until then: the
    // start is one cream screen and then the store, never a black flash.
    private volatile boolean pageCommitted;
    // A cream sheet over the WebView until the page has content. The WebView
    // stays visible (so it keeps compositing); the sheet is what the eye sees
    // instead of its black first surface.
    private View cover;

    /** Gate hook: reports back from the page's own JavaScript, for the emulator proof. */
    public class Probe {
        @JavascriptInterface
        public void report(String line) {
            Log.i(TAG, "probe=" + line);
            followPageTheme(line);
        }
    }

    /* The surface behind the WebView is the page's theme, not the phone's and not a colour fixed
       when the app was built. Two things make those differ: the person can store a choice that
       overrides the system, and the page's canvas is its own value. So the surface follows the
       colour the page reports it is actually painting, and nothing else: a dark page on a light
       phone then has a dark surface under it instead of a cream strip along the bottom.

       The page already sends this line (probe home-painted ... theme=dark bodyBg=rgb(10, 13, 11)),
       so there is one source and it is the page's own. Absent a bodyBg, the theme's field is used,
       and absent both, the surface stays as the configuration resolved it. */
    private void followPageTheme(String line) {
        if (line == null || !line.contains("home-painted")) return;
        String hex = null;
        java.util.regex.Matcher m = java.util.regex.Pattern
                .compile("bodyBg=rgb\\(\\s*(\\d+)\\s*,\\s*(\\d+)\\s*,\\s*(\\d+)\\s*\\)")
                .matcher(line);
        if (m.find()) {
            hex = String.format("#%02X%02X%02X", Integer.parseInt(m.group(1)),
                    Integer.parseInt(m.group(2)), Integer.parseInt(m.group(3)));
        } else if (line.contains(" theme=dark")) {
            hex = "#0a0d0b";
        } else if (line.contains(" theme=light")) {
            hex = "#f6f1e6";
        }
        if (hex == null || hex.equals(pageBgHex)) return;
        pageBgHex = hex;
        final String shown = hex;
        final int colour;
        try {
            colour = Color.parseColor(hex);
        } catch (Throwable t) {
            Log.i(TAG, "the page named a surface colour this app cannot read: " + hex);
            return;
        }
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (root != null) root.setBackgroundColor(colour);
                if (web != null) web.setBackgroundColor(colour);
                Log.i(TAG, "surface followed the page: " + shown);
            }
        });
    }

    /**
     * The page's one call for the adhan. The page owns the prayer times and the sound; this owns
     * waking the device, which a page cannot do. See PrayerAdhan for the shape of the JSON.
     */
    public class Prayer {
        @JavascriptInterface
        public int setSchedule(String json) {
            int armed = PrayerAdhan.setSchedule(MainActivity.this, json);
            Log.i(TAG, "prayer bridge: " + armed + " times armed from the page");
            return armed;
        }

        @JavascriptInterface
        public void arm() {
            PrayerAdhan.arm(MainActivity.this);
        }
    }

    /**
     * The page's playback session. The page owns the audio; this owns the right to keep playing
     * when the screen locks, which a page cannot ask for. The three calls are the whole contract:
     * the page says when sound starts, when the verse or the story changes, and when it stops -
     * including when the sleep timer stops it. Absent the page (a WebView that failed to load),
     * nothing here runs and nothing of ours sits in the background.
     */
    public class Playback {
        @JavascriptInterface
        public void start(String title, String artist) {
            PlaybackService.start(MainActivity.this, title, artist);
        }

        @JavascriptInterface
        public void update(String title, String artist) {
            PlaybackService.update(MainActivity.this, title, artist);
        }

        @JavascriptInterface
        public void stop() {
            PlaybackService.stop(MainActivity.this);
        }
    }

    /**
     * The notification's transport buttons, carried back to the page that is actually playing.
     * Called from the service, so it hops to the UI thread and does nothing if the page is gone.
     */
    void pageTransport(final String cmd) {
        if (web == null || cmd == null) {
            return;
        }
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (web == null) {
                    return;
                }
                try {
                    web.evaluateJavascript("(function(){try{if(window.NurPlaybackRemote)"
                            + "window.NurPlaybackRemote('" + cmd + "')}catch(e){}})()", null);
                    Log.i(TAG, "transport sent to the page: " + cmd);
                } catch (Throwable t) {
                    Log.i(TAG, "transport could not reach the page: " + t);
                }
            }
        });
    }

    /* What this package is, read out of the bundle it carries. The page cannot answer this: its own
       BUILD global is undefined in every build, online or packaged, so asking the page returns
       "build=none" whether the bundle is current or three deployments old - which is exactly what a
       cold start in the APK reported on 9 Dec. assets/www/build-stamp.json is written at build time
       from the page the deployment served, and the gate holds it to the manifest that build pinned.
       Read once at startup, so the app can always say which build is running. */
    private String bundleStamp = "none";
    private String bundleDeployment = "none";

    private void readBundleStamp() {
        try (java.io.InputStream in = getAssets().open("www/build-stamp.json")) {
            java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
            org.json.JSONObject o = new org.json.JSONObject(bo.toString("UTF-8"));
            bundleStamp = o.optString("stamp", "none");
            bundleDeployment = o.optString("deployment", "none");
            bundledReciter = o.optString("bundled_reciter", "");
            Log.i(TAG, "apk build stamp=" + bundleStamp + " deployment=" + bundleDeployment
                    + " bundled_reciter=" + bundledReciter
                    + " apk=" + o.optString("apk_version", "none")
                    + " code=" + o.optString("version_code", "none")
                    + " bundle_build=" + o.optString("build", "none")
                    + " files=" + o.optInt("files", -1));
        } catch (Exception e) {
            bundleStamp = "missing";
            Log.i(TAG, "apk build stamp=missing (" + e.getClass().getSimpleName() + ")");
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        createdMs = SystemClock.uptimeMillis();
        Log.i(TAG, "oncreate start, cold=" + (savedInstanceState == null));

        // The page is the instrument for the rows that ask it what it is showing - which language its
        // chrome is in, where the recitation is being served from - and the devtools channel those rows
        // read exists only when the app asks for it.
        //
        // BuildConfig.DEBUG is part of the condition on purpose. An intent extra is set by whoever
        // launches the activity, so an extra alone is a switch the attacker's side of the fence
        // controls: any app on the device could start Nur with webdebug=true and hold the WebView's
        // devtools socket open, which is read the page's contents and run script in it. A release
        // build therefore never opens the channel, whatever it is launched with.
        if (BuildConfig.DEBUG && getIntent() != null && getIntent().getBooleanExtra("webdebug", false)) {
            try {
                android.webkit.WebView.setWebContentsDebuggingEnabled(true);
                Log.i(TAG, "webview devtools channel open, asked for by the launching intent");
            } catch (Throwable ignored) { }
        }

        // Edge to edge for real: the window is laid out over the system bars,
        // and the store's own background runs under the status bar, the
        // gesture bar and a notch.
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);

        // Android 12's splash is the one screen before the app; it is held
        // until the page has actually drawn, so it cannot hand over to a black
        // window. On an older phone there is no system splash to hold, and the
        // sheet over the WebView does the same job.
        holdSplashUntilPageDraws();

        // The starting window is the theme's windowBackground, which is a
        // static layer-list (@drawable/launch_background): the system
        // builds it in its own process, where an app's <drawable class> cannot
        // be inflated. The cover this activity holds over the WebView until the
        // page draws is the same layer-list, so both Android surfaces carry the
        // same 83 dp of ink and nothing pops at the hand-over.

        try {
            pageBgHex = String.format("#%06X", 0xFFFFFF & androidx.core.content.ContextCompat.getColor(this, R.color.splash_bg));
        } catch (Throwable t) {
            pageBgHex = PAGE_BG_FALLBACK;
            Log.i(TAG, "splash_bg could not be resolved, using " + PAGE_BG_FALLBACK + ": " + t);
        }
        Log.i(TAG, "surface colour for this configuration: " + pageBgHex);
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor(pageBgHex));
        setContentView(root);
        goFullScreen();

        // What is on screen, and when: the gate reads these two numbers to
        // report the cold-start gap in milliseconds.
        root.getViewTreeObserver().addOnPreDrawListener(
                new android.view.ViewTreeObserver.OnPreDrawListener() {
                    @Override
                    public boolean onPreDraw() {
                        root.getViewTreeObserver().removeOnPreDrawListener(this);
                        Log.i(TAG, "firstframe ms=" + (SystemClock.uptimeMillis() - createdMs)
                                + " bg=" + pageBgHex);
                        return true;
                    }
                });

        // The bars are hidden, so the page gets the whole screen. The one inset
        // that must still be respected is the keyboard: it takes the bottom of
        // the screen, so the page is lifted above it instead of being covered.
        ViewCompat.setOnApplyWindowInsetsListener(root, new androidx.core.view.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsetsCompat onApplyWindowInsets(View v, WindowInsetsCompat insets) {
                boolean status = insets.isVisible(WindowInsetsCompat.Type.statusBars());
                boolean nav = insets.isVisible(WindowInsetsCompat.Type.navigationBars());
                int ime = insets.getInsets(WindowInsetsCompat.Type.ime()).bottom;
                int navBottom = insets.getInsets(WindowInsetsCompat.Type.navigationBars()).bottom;
                // The gesture handle is drawn over the page even while the bars
                // are hidden, so its strip has to be reserved too: otherwise the
                // page's own bottom row sits under it and reads as clipped.
                int gestureBottom = insets.getInsets(WindowInsetsCompat.Type.systemGestures()).bottom;
                int statusTop = insets.getInsets(WindowInsetsCompat.Type.statusBars()).top;
                int cutoutTop = insets.getInsets(WindowInsetsCompat.Type.displayCutout()).top;
                int cutoutLeft = insets.getInsets(WindowInsetsCompat.Type.displayCutout()).left;
                int cutoutRight = insets.getInsets(WindowInsetsCompat.Type.displayCutout()).right;
                int bottom = Math.max(ime, Math.max(navBottom, gestureBottom));
                // The status bar is what actually covers the page, and the cutout is only sometimes
                // taller than it: this window shows the bars, so the top had to be the larger of the
                // two. It used to pad by the cutout alone, which is 0 on a phone without a notch, so
                // the page's own top row sat under a visible status bar on every such phone.
                int top = Math.max(statusTop, cutoutTop);
                Log.i(TAG, "insets status=" + status + " nav=" + nav
                        + " ime=" + ime + " navBottom=" + navBottom + " gesture=" + gestureBottom
                        + " cutoutTop=" + cutoutTop + " cutoutLeft=" + cutoutLeft
                        + " cutoutRight=" + cutoutRight + " statusTop=" + statusTop
                        + " padTop=" + top + " padBottom=" + bottom);
                // The page is kept out of the bars and the cutout by giving the WebView a viewport
                // that begins below them - margins on the WebView, not padding on this container.
                // Padding was the old way and it does not move a WebView's content: on run
                // 48889927790 the shell reported padTop=126 under the cutout and the page laid out
                // from 63, the status-bar height, because the WebView painted its page over the
                // padding. FERRY found the same mechanism in its own footer. The numbers are kept
                // on the fields so the WebView, which is created after the first frame, gets them
                // too; nothing in the page has to compute an inset of its own.
                insetTop = top;
                insetBottom = bottom;
                insetLeft = cutoutLeft;
                insetRight = cutoutRight;
                applyWebInsets();
                // Nothing hides the bars from here. When a swipe brings them
                // back, Android draws them over the page for a few seconds and
                // takes them away itself; hiding them at this point would kill
                // the swipe before he could reach anything on them. They are
                // hidden again on the next resume, focus or rotation.
                return insets;
            }
        });

        // First frame first. Building a WebView on the launch path is what makes
        // a cold start feel stuck; the window is already up and painted here.
        root.postDelayed(new Runnable() {
            @Override
            public void run() {
                createWeb();
            }
        }, 32);
    }

    private int insetTop = 0, insetBottom = 0, insetLeft = 0, insetRight = 0;

    /** Puts the bars' space on the WebView itself, where a page cannot paint over it. */
    private void applyWebInsets() {
        if (web == null) return;
        android.view.ViewGroup.LayoutParams lp = web.getLayoutParams();
        if (!(lp instanceof android.widget.FrameLayout.LayoutParams)) return;
        android.widget.FrameLayout.LayoutParams f = (android.widget.FrameLayout.LayoutParams) lp;
        if (f.topMargin == insetTop && f.bottomMargin == insetBottom
                && f.leftMargin == insetLeft && f.rightMargin == insetRight) return;
        f.setMargins(insetLeft, insetTop, insetRight, insetBottom);
        web.setLayoutParams(f);
    }

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    private void createWeb() {
        Log.i(TAG, "first frame painted, creating the WebView");
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor(pageBgHex));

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
        s.setUserAgentString(s.getUserAgentString() + " Nur/" + BuildConfig.VERSION_NAME);

        assetLoader = new androidx.webkit.WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new GzBinHandler(getAssets(),
                        new androidx.webkit.WebViewAssetLoader.AssetsPathHandler(this)))
                .build();
        readBundleStamp();
        web.addJavascriptInterface(new Probe(), "NurProbe");
        web.addJavascriptInterface(new Prayer(), "NurPrayer");
        web.addJavascriptInterface(new Playback(), "NurPlayback");
        // The service sends the notification's buttons back through this, and reads it to decide
        // whether the page may be paused when the app goes to the background.
        PlaybackService.host = this;
        web.setWebChromeClient(new Chrome());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public android.webkit.WebResourceResponse shouldInterceptRequest(
                    WebView view, android.webkit.WebResourceRequest request) {
                android.net.Uri u = request.getUrl();
                // The default reciter's recitations ship in the APK, and the page asks for them by
                // absolute URL on the recitation CDN. Answer from the bundle when the file is
                // there, and let the request through to the network when it is not: that is the
                // fallback for every other reciter, and it is what makes the app play on a phone
                // with no signal instead of showing a silent screen.
                String host = u.getHost();
                if ("everyayah.com".equals(host) || "www.everyayah.com".equals(host)) {
                    String path = u.getPath();
                    // Only the reciter the bundle actually carries is answered from it. The folder
                    // in the request is the one thing that tells two reciters apart, because the
                    // file name is the same verse id under every folder. Any other folder goes to
                    // the network, which is what the page already says for a streamed voice.
                    String reciter = bundledReciter;
                    boolean isBundledReciter = path != null && !reciter.isEmpty()
                            && path.startsWith("/" + reciter + "/");
                    int slash = path == null ? -1 : path.lastIndexOf('/');
                    if (isBundledReciter && slash >= 0 && slash < path.length() - 1) {
                        String name = path.substring(slash + 1);
                        if (name.matches("[0-9]{6}\\.mp3")) {
                            try {
                                java.io.InputStream in = getAssets().open("www/audio/" + name);
                                Log.i(TAG, "audio from bundle: " + name);
                                return new android.webkit.WebResourceResponse("audio/mpeg", null, in);
                            } catch (java.io.IOException notBundled) {
                                Log.i(TAG, "audio from network: " + name);
                            }
                        }
                    }
                }
                // Everything the page asks for - html, scripts, the audio files - is answered from
                // assets/www, so the app never depends on the network for its own content.
                return assetLoader.shouldInterceptRequest(u);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                Log.i(TAG, "loaded=" + url + " innerWidth=" + view.getWidth());
                // Where the page starts on the SCREEN, not only where it starts in the window: a rect the page
                // reports is measured from its own top-left, and a status bar, a docked bar or a cutout puts
                // that below the screen's top. FERRY's gate missed a control by 2 device pixels on 14 December
                // for exactly this. Only the app can see this, so the app says it and the gates add it - and
                // they refuse to tap at all when the line is absent.
                view.post(new Runnable() {
                    @Override
                    public void run() {
                        int[] loc = new int[2];
                        view.getLocationOnScreen(loc);
                        Log.i(TAG, "probe=weborigin x=" + loc[0] + " y=" + loc[1]);
                    }
                });
                // Which page is this frame actually running, asked of the page
                // itself: its own BUILD string, the shell the app saved on an
                // earlier load, and whether a service worker answered this
                // navigation. Without this a cached page and a live page look
                // the same from the outside.
                view.evaluateJavascript(
                        "(function(){try{return 'build='+(typeof BUILD!=='undefined'?BUILD:'none')"
                      + "+' saved='+(localStorage.getItem('mh_shell')||'none')"
                      + "+' sw='+(navigator.serviceWorker&&navigator.serviceWorker.controller"
                      + "?navigator.serviceWorker.controller.scriptURL:'none')}catch(e){return 'build=err '+e}})()",
                        value -> Log.i(TAG, "page build " + value));
                runGateProbe();
                runBackProbe(url);
            }

            @Override
            public void onPageCommitVisible(WebView view, String url) {
                if (!firstPaintLogged) {
                    firstPaintLogged = true;
                    Log.i(TAG, "pagepaint ms=" + (SystemClock.uptimeMillis() - createdMs)
                            + " url=" + url);
                }
                pageCommitted = true;
                revealPage();
                Log.i(TAG, "page shown ms=" + (SystemClock.uptimeMillis() - createdMs));
            }

            @Override
            public void doUpdateVisitedHistory(WebView view, String url, boolean isReload) {
                Log.i(TAG, "history=" + url + " canBack=" + view.canGoBack());
            }
        });

        root.addView(web, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT));
        applyWebInsets();

        /* The page's own account of itself: what it painted, how many cards, which build, and which
           theme it chose against which theme the system reports. Without a bridge those lines are
           written into nothing, and the question "did the page and the phone agree" can only be
           answered by looking at a screenshot. Logged under this app's own tag so a device log can
           be read without knowing a browser's tags. */
        web.addJavascriptInterface(new Object() {
            @android.webkit.JavascriptInterface
            public void report(String line) {
                Log.i(TAG, "probe " + line);
                followPageTheme(line);
            }
        }, "NurProbe");
        // The sheet that holds the screen until the page has drawn is the
        // launch surface itself, not a flat fill: the mark stays where it was
        // instead of disappearing for the length of the page load.
        cover = new View(this);
        // The cover is the same layer-list as the starting window: the mark at
        // 83 dp of ink on the fill. Both Android surfaces carry that same 83 dp,
        // because the platform's own splash icon comes to 83 dp on every phone
        // and a cover that followed the short side would pop at the hand-over.
        cover.setBackgroundResource(R.drawable.launch_background);
        root.addView(cover, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT));
        web.loadUrl(SITE);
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

        web.postDelayed(new Runnable() {
            @Override
            public void run() {
                if (!pageCommitted) {
                    Log.i(TAG, "page shown without a commit signal, after 2.5 s");
                    pageCommitted = true;
                    revealPage();
                }
            }
        }, 2500);

        // The release check is a network call; it waits until the store is on
        // screen instead of competing with the first paint.
        web.postDelayed(new Runnable() {
            @Override
            public void run() {
                Updater.checkQuietly(MainActivity.this);
            }
        }, 4000);
    }

    private class Chrome extends WebChromeClient {

        /**
         * The prayer screen asks the device for a coarse fix only when the device's timezone does not
         * name a city, and only when the person has that screen open. The page decides when to ask;
         * this answers the page's request with Android's own permission dialog, coarse only.
         */
        @Override
        public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
            if (androidx.core.content.ContextCompat.checkSelfPermission(MainActivity.this,
                    Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
                callback.invoke(origin, true, false);
                return;
            }
            pendingGeoOrigin = origin;
            pendingGeoCallback = callback;
            Log.i(TAG, "page asked for the device location; asking Android for coarse location");
            requestPermissions(new String[] { Manifest.permission.ACCESS_COARSE_LOCATION }, REQ_GEO);
        }

        /**
         * A page asked for the microphone or the camera. This app declares neither permission, so
         * there is nothing to grant and nothing to ask for: it denies and logs why.
         */
        @Override
        public void onPermissionRequest(final PermissionRequest request) {
            // Nothing in this app asks the page for a microphone or a camera. That is measured, not
            // assumed: the gate's permission row reads the page inside the APK for a file input, a
            // capture= attribute and a getUserMedia call, and reads the session for this handler ever
            // firing. On 10 Dec all four were zero, so the CAMERA and RECORD_AUDIO declarations that
            // 26830f09 removed were gating no feature that exists. So the app declares neither
            // permission, and there is nothing it could grant here. It says so and denies, instead of
            // starting a request Android answers with a refusal nobody sees. If a page ever needs one,
            // the permission is declared then and asked for at the moment that feature is opened,
            // never at launch.
            Log.i(TAG, "page asked for " + java.util.Arrays.toString(request.getResources())
                    + ", and this app declares no microphone or camera permission, so it is denied");
            request.deny();
        }

        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                         FileChooserParams params) {
            if (pendingFileCallback != null) {
                pendingFileCallback.onReceiveValue(null);
            }
            pendingFileCallback = callback;
            boolean capture = false;
            try {
                capture = params.isCaptureEnabled();
            } catch (Throwable ignored) {
            }
            Log.i(TAG, "filechooser capture=" + capture
                    + " accept=" + java.util.Arrays.toString(params.getAcceptTypes())
                    + " mode=" + params.getMode());
            if (capture) {
                // A capture input (capture=environment) is the camera button.
                //
                // The app's own CAMERA permission is NOT needed for this. The
                // intent goes to a camera app, and that app holds its own
                // permission; the only thing this app's CAMERA permission buys
                // is the page's own getUserMedia, which asks through
                // onPermissionRequest. Requiring it here is what turned the
                // camera button into the gallery: when the permission was not
                // held the capture fell through to the file picker, and a file
                // picker shows the photos.
                launchCamera(params);
                return true;
            }
            launchPicker(params);
            return true;
        }

        @Override
        public boolean onConsoleMessage(ConsoleMessage m) {
            // Source and line, like PRISM and ORION: a message with no file is
            // half a stack, and the page is the thing being debugged.
            Log.i(TAG, "console " + m.message()
                    + " (" + m.sourceId() + ":" + m.lineNumber() + ")");
            return true;
        }
    }

    /** The files button: the system picker, exactly as before. */
    private void launchPicker(WebChromeClient.FileChooserParams params) {
        try {
            Intent pick = new Intent(Intent.ACTION_GET_CONTENT);
            pick.addCategory(Intent.CATEGORY_OPENABLE);
            pick.setType("*/*");
            pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,
                    params.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE);
            String[] accept = params.getAcceptTypes();
            if (accept != null && accept.length > 0 && accept[0] != null && !accept[0].isEmpty()) {
                pick.putExtra(Intent.EXTRA_MIME_TYPES, accept);
            }
            startActivityForResult(Intent.createChooser(pick, "اختيار ملف"), REQ_FILE_CHOOSER);
        } catch (Throwable e) {
            Log.i(TAG, "file chooser failed: " + e);
            ValueCallback<Uri[]> cb = pendingFileCallback;
            pendingFileCallback = null;
            if (cb != null) {
                cb.onReceiveValue(null);
            }
        }
    }

    /**
     * The camera button: a real camera app, writing into the app's own cache
     * through the FileProvider declared in the manifest, and its result handed
     * back to the page through the same file-chooser callback.
     */
    private void launchCamera(WebChromeClient.FileChooserParams params) {
        Intent capture = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
        Uri out;
        try {
            File dir = new File(getCacheDir(), "camera");
            if (!dir.exists() && !dir.mkdirs()) {
                throw new java.io.IOException("cannot create " + dir);
            }
            File photo = new File(dir, "photo-" + System.currentTimeMillis() + ".jpg");
            out = FileProvider.getUriForFile(this, getPackageName() + ".fileprovider", photo);
        } catch (Throwable t) {
            Log.i(TAG, "camera=no output uri: " + t);
            launchPicker(params);
            return;
        }
        capture.putExtra(MediaStore.EXTRA_OUTPUT, out);
        capture.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
        // Name every app that can take the capture, before starting it. A log
        // from a phone then says whether a camera app was there at all and
        // which one answered - "it opened the photos" is a different bug from
        // "there is no camera app", and the log is the only thing that tells
        // them apart on a phone we cannot see.
        java.util.List<android.content.pm.ResolveInfo> handlers =
                getPackageManager().queryIntentActivities(capture, 0);
        StringBuilder names = new StringBuilder();
        for (android.content.pm.ResolveInfo ri : handlers) {
            if (names.length() > 0) {
                names.append(',');
            }
            names.append(ri.activityInfo.packageName).append('/').append(ri.activityInfo.name);
        }
        Log.i(TAG, "camera=handlers " + handlers.size() + " [" + names + "]");
        if (handlers.isEmpty()) {
            // Nothing on this phone can take a picture. The picker is the
            // honest fallback then, and the log says why.
            Log.i(TAG, "camera=none installed, showing the picker");
            launchPicker(params);
            return;
        }
        cameraOutputUri = out;
        Log.i(TAG, "camera=launch authority=" + out.getAuthority() + " uri=" + out);
        try {
            startActivityForResult(capture, REQ_CAMERA);
        } catch (Throwable t) {
            Log.i(TAG, "camera=launch failed: " + t);
            cameraOutputUri = null;
            launchPicker(params);
        }
    }

    /**
     * True only when Android has refused this permission for good: it was asked
     * before and the person chose "don't ask again", so a new request returns
     * denied without showing anything. That, and only that, is when a plain
     * line pointing at App info is the honest answer.
     */
    private boolean isPermanentlyDenied(String perm) {
        SharedPreferences sp = getSharedPreferences("nur", MODE_PRIVATE);
        if (!sp.getBoolean("denied_" + perm, false)) {
            return false;
        }
        return !shouldShowRequestPermissionRationale(perm);
    }

    /** The settings entry: a refused permission can be turned back on. */
    private void offerAppSettings() {
        new android.app.AlertDialog.Builder(this)
                .setTitle("الإذن مرفوض")
                .setMessage("الإذن ده مرفوض. افتح إعدادات التطبيق وفعّله، وبعدها ارجع جرّب تاني.")
                .setPositiveButton("افتح الإعدادات", new android.content.DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(android.content.DialogInterface d, int w) {
                        try {
                            startActivity(new Intent(
                                    android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                    Uri.parse("package:" + getPackageName())));
                        } catch (Throwable t) {
                            Log.i(TAG, "settings=open failed " + t);
                        }
                    }
                })
                .setNegativeButton("إلغاء", null)
                .show();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        goFullScreen();
        if (requestCode == REQ_GEO) {
            boolean ok = results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED;
            Log.i(TAG, "android permission ACCESS_COARSE_LOCATION granted=" + ok);
            if (pendingGeoCallback != null) {
                pendingGeoCallback.invoke(pendingGeoOrigin, ok, false);
            }
            pendingGeoCallback = null;
            pendingGeoOrigin = null;
            return;
        }
        if (requestCode != REQ_PAGE_PERMISSIONS) {
            return;
        }
        PermissionRequest page = pendingPageRequest;
        pendingPageRequest = null;
        if (page == null) {
            return;
        }
        List<String> granted = new ArrayList<>();
        for (int i = 0; i < permissions.length; i++) {
            boolean ok = i < results.length && results[i] == PackageManager.PERMISSION_GRANTED;
            Log.i(TAG, "android permission " + permissions[i] + " granted=" + ok);
            if (!ok) {
                continue;
            }
            if (Manifest.permission.RECORD_AUDIO.equals(permissions[i])) {
                granted.add(PermissionRequest.RESOURCE_AUDIO_CAPTURE);
            } else if (Manifest.permission.CAMERA.equals(permissions[i])) {
                granted.add(PermissionRequest.RESOURCE_VIDEO_CAPTURE);
            }
        }
        if (granted.isEmpty()) {
            boolean androidCanAskAgain = false;
            for (String perm : permissions) {
                if (shouldShowRequestPermissionRationale(perm)) {
                    androidCanAskAgain = true;
                }
            }
            Log.i(TAG, "page permission denied by the person, Android can ask again="
                    + androidCanAskAgain);
            page.deny();
            if (!androidCanAskAgain) {
                // "Don't ask again": no dialog will come next time, so this is
                // the one case where the App-info line is right.
                offerAppSettings();
            }
        } else {
            Log.i(TAG, "page permission granted after the dialog: " + granted);
            page.grant(granted.toArray(new String[0]));
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQ_CAMERA) {
            ValueCallback<Uri[]> callback = pendingFileCallback;
            pendingFileCallback = null;
            Uri out = cameraOutputUri;
            cameraOutputUri = null;
            if (callback == null) {
                Log.i(TAG, "camera=result with no page waiting");
                return;
            }
            if (resultCode == RESULT_OK && out != null) {
                Log.i(TAG, "camera=result ok uri=" + out);
                try {
                    bringPageBack("camera result");
                    Log.i(TAG, "camera=result timers resumed");
                } catch (Throwable ignored) {
                }
                callback.onReceiveValue(new Uri[]{out});
            } else {
                Log.i(TAG, "camera=result cancelled (" + resultCode + ")");
                callback.onReceiveValue(null);
            }
            return;
        }
        if (requestCode == REQ_FILE_CHOOSER) {
            ValueCallback<Uri[]> callback = pendingFileCallback;
            pendingFileCallback = null;
            if (callback == null) {
                return;
            }
            if (resultCode != RESULT_OK || data == null) {
                callback.onReceiveValue(null);
                return;
            }
            Uri single = data.getData();
            if (single != null) {
                callback.onReceiveValue(new Uri[]{single});
                return;
            }
            if (data.getClipData() != null) {
                int n = data.getClipData().getItemCount();
                Uri[] many = new Uri[n];
                for (int i = 0; i < n; i++) {
                    many[i] = data.getClipData().getItemAt(i).getUri();
                }
                callback.onReceiveValue(many);
                return;
            }
            callback.onReceiveValue(null);
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    /**
     * The emulator proof: with --ez nur_mic_probe true the page itself asks
     * for the microphone exactly as it would when someone taps its microphone,
     * and reports what came back. The Android dialog is a real one; the gate
     * screenshots it, allows it, and reads the report.
     */
    private void runGateProbe() {
        Intent intent = getIntent();
        if (intent == null) {
            return;
        }
        final boolean mic = intent.getBooleanExtra("nur_mic_probe", false);
        final boolean cam = intent.getBooleanExtra("nur_cam_probe", false);
        final boolean ime = intent.getBooleanExtra("nur_ime_probe", false);
        final boolean capBtn = intent.getBooleanExtra("nur_capture_probe", false);
        if (capBtn) {
            web.postDelayed(new Runnable() {
                @Override
                public void run() {
                    // The page's own capture sheet and its own camera button:
                    // the gate taps the real button, so the chooser it opens
                    // is the one the store asks for.
                    web.evaluateJavascript(
                            "(function(){try{"
                          + "if(typeof capPick==='function'){capPick('pf','auto','');}"
                          + "var b=document.querySelector('.capb.cam');"
                          + "if(!b){NurProbe.report('capbtn=none');return 'none';}"
                          + "var r=b.getBoundingClientRect(),d=window.devicePixelRatio||1;"
                          + "NurProbe.report('capbtn=x='+Math.round((r.left+r.width/2)*d)"
                          + "+' y='+Math.round((r.top+r.height/2)*d)+' dpr='+d"
                          + "+' text='+(b.textContent||'').trim());"
                          + "return 'ok';}catch(e){NurProbe.report('capbtn=err '+e);return 'err';}})()",
                            null);
                }
            }, 4000);
        }
        final boolean audio = intent.getBooleanExtra("nur_audio_probe", false);
        if (audio) {
            web.postDelayed(new Runnable() {
                @Override
                public void run() {
                    // Sound, asked of the page's own audio element and measured over time. A file
                    // that is present but never plays reports a src and a paused=true; a file that
                    // plays reports a currentTime that moves, and the src says which origin served
                    // it - the app's own, not the network.
                    web.evaluateJavascript(
                            "(function(){try{"
                          // The page's player carries no source until a verse is tapped, so this
                          // probe used to measure an element with nothing to play: src empty,
                          // clock at zero, paused=false, err=none - which proves nothing about
                          // whether the APK can play its own audio. Ask for a real recitation from
                          // the app's own origin instead, and leave the page's player untouched.
                          + "var a=document.querySelector('audio');"
                          + "if(!a||!(a.currentSrc||a.src)){"
                          + "var n=document.createElement('audio');"
                          + "n.src=new URL('audio/012004.mp3',location.href).href;n.preload='auto';a=n;}"
                          + "NurProbe.report('audio src='+(a.currentSrc||a.src)+' paused='+a.paused"
                          + "+' ready='+a.readyState);"
                          + "var started=false;"
                          + "function go(){if(started){return;}started=true;var p=a.play();var t0=0;"
                          + "setTimeout(function(){t0=a.currentTime;"
                          + "NurProbe.report('audio t0='+t0.toFixed(2));},1200);"
                          + "setTimeout(function(){NurProbe.report('audio t1='+a.currentTime.toFixed(2)"
                          + "+' moved='+((a.currentTime-t0)>0.3)+' paused='+a.paused"
                          + "+' ready='+a.readyState+' err='+(a.error?a.error.code:'none'));},5200);"
                          + "if(p&&p.catch){p.catch(function(e){NurProbe.report('audio refused '+e);});}}"
                          + "if(a.readyState>=2){go();}else{a.addEventListener('canplay',go);"
                          + "setTimeout(function(){if(!started){"
                          + "NurProbe.report('audio never playable ready='+a.readyState"
                          + "+' err='+(a.error?a.error.code:'none'));go();}},6000);}"
                          + "return 'ok';}catch(e){NurProbe.report('audio err '+e);return 'err';}})()",
                            null);
                }
            }, 5000);
        }
        if (intent.getBooleanExtra("nur_adhan_probe", false)) {
            // The gate's own schedule: one time, 90 s out, playing a file the APK carries. It proves
            // the alarm, the service and the audio path without needing the page to have prayer
            // times yet - the page's own times go through the same setSchedule.
            final long at = System.currentTimeMillis() + 90000L;
            String sched = "{\"times\":[{\"name\":\"probe\",\"at\":" + at
                    + ",\"sound\":\"assets/www/audio/012004.mp3\"}]}";
            int armed = PrayerAdhan.setSchedule(this, sched);
            Log.i(TAG, "probe=adhan scheduled times=" + armed + " at=" + at);
        }
        final boolean playerProbe = intent.getBooleanExtra("nur_player_probe", false);
        if (playerProbe) {
            // The page's OWN player. The audio probe above makes its own element so it can prove the APK
            // can decode a file it carries; that says nothing about whether a control on the page is
            // wired to the player a person hears. This one watches the element the page uses and reports
            // the player's own clock against wall time, so "it says it is playing" and "it is playing"
            // stop being the same reading. It reports nothing until the element has a source, and it
            // never creates one.
            web.postDelayed(new Runnable() {
                int ticks = 0;
                @Override
                public void run() {
                    ticks++;
                    web.evaluateJavascript(
                            "(function(){try{"
                          + "var a=document.querySelector('audio');"
                          + "if(!a||!(a.currentSrc||a.src)){NurProbe.report('player=idle');return 'idle';}"
                          + "var s=(a.currentSrc||a.src);"
                          + "if(window.__nurPlayerArmed){"
                          + "NurProbe.report('player t1='+a.currentTime.toFixed(2)+' at='+Date.now()"
                          + "+' paused='+a.paused+' src='+s);return 't1';}"
                          + "if(a.currentTime>0&&!a.paused){window.__nurPlayerArmed=true;"
                          + "NurProbe.report('player t0='+a.currentTime.toFixed(2)+' at='+Date.now()"
                          + "+' src='+s);return 't0';}"
                          + "NurProbe.report('player=waiting ready='+a.readyState+' paused='+a.paused"
                          + "+' err='+(a.error?a.error.code:'none')+' src='+s);"
                          + "return 'waiting';}catch(e){NurProbe.report('player=err '+e);return 'err';}})()",
                            null);
                    if (ticks < 90) {
                        web.postDelayed(this, 1000);
                    }
                }
            }, 3000);
        }
        if (intent.getBooleanExtra("nur_adhan_now", false)) {
            // The gate's deterministic adhan: fire the service and the audio path right now. Nothing
            // waits for a prayer time, so the check cannot come back NOT MEASURED because a schedule
            // did not line up.
            PrayerAdhan.playNow(this, intent.getStringExtra("nur_adhan_sound"));
        }
        final boolean live = intent.getBooleanExtra("nur_live_probe", false);
        if (live) {
            // Liveness, asked from the app side instead of from the page: a
            // Java timer puts a question to the page every 5 s, and the
            // watchdog thread logs it when the question is never answered.
            // A page whose own timers have stopped and a page whose main
            // thread is stuck look the same on screen; this tells them apart.
            final android.os.Handler lh = new android.os.Handler(android.os.Looper.getMainLooper());
            final long liveStart = SystemClock.uptimeMillis();
            lh.postDelayed(new Runnable() {
                int n = 0;
                @Override
                public void run() {
                    n++;
                    if (n > 120) {
                        return;
                    }
                    final int k = n;
                    final long at = (SystemClock.uptimeMillis() - liveStart) / 1000;
                    final boolean[] answered = {false};
                    new Thread(new Runnable() {
                        @Override
                        public void run() {
                            try {
                                Thread.sleep(4000);
                            } catch (InterruptedException e) {
                                return;
                            }
                            if (!answered[0]) {
                                Log.i(TAG, "live=" + k + " t=" + at + "s NO ANSWER in 4s"
                                        + " (the page's main thread is not taking questions)");
                            }
                        }
                    }).start();
                    web.evaluateJavascript(
                            "(function(){try{"
                          + "var g=document.getElementById('pgx'),m=document.getElementById('md');"
                          // A page timer of our own, so a frozen page is visible
                          // as a frozen count even when the page itself is silent.
                          + "window.__tk=window.__tk||0;"
                          + "if(!window.__ti){window.__ti=setInterval(function(){window.__tk++},250);}"
                          + "window.__to=window.__to||0;"
                          + "if(!window.__tq){window.__tq=setTimeout(function(){window.__to=1},1000);}"
                          + "return 'vis='+document.visibilityState+' ready='+document.readyState"
                          + "+' pgx='+(g?('['+g.textContent+']'):'no-sheet')"
                          + "+' md='+(m?('['+(m.textContent||'').slice(0,70)+']'):'none')"
                          + "+' lv='+(document.getElementById('lv')?document.getElementById('lv').textContent:'none')"
                          + "+' line='+(typeof lvLine==='function'?lvLine():'none')"
                          + "+' focus='+document.hasFocus()"
                          + "+' hdr='+(function(){var h=document.querySelector('header');return h?getComputedStyle(h).paddingTop:'none'})()"
                          + "+' tk='+(window.__tk||0)+' to='+(window.__to||0)"
                          + "+' now='+Math.round(performance.now());"
                          + "}catch(e){return 'err '+e}})()",
                            v -> {
                                answered[0] = true;
                                Log.i(TAG, "live=" + k + " t=" + at + "s " + v);
                            });
                    lh.postDelayed(this, 5000);
                }
            }, 2000);
        }
        if (ime) {
            web.postDelayed(new Runnable() {
                @Override
                public void run() {
                    // The keyboard proof: focus whatever field the store has, so
                    // the keyboard comes up over the page for the gate to see.
                    web.evaluateJavascript(
                            "(function(){var e=document.querySelector("
                          + "'input:not([type=file]),textarea,[contenteditable=true]');"
                          + "if(!e){NurProbe.report('ime=no-text-field');return 'none';}"
                          + "e.focus();NurProbe.report('ime=focused ' + (e.name||e.type||e.tagName));"
                          + "return 'ok';})()", null);
                    // The store's own fields are not always text fields (its
                    // login is a keypad), so if the page has none, raise the
                    // keyboard with a field of the app's own: what is being
                    // proven here is that the page moves above the keyboard.
                    web.postDelayed(new Runnable() {
                        @Override
                        public void run() {
                            try {
                                if (probeField != null) {
                                    return;
                                }
                                android.widget.EditText f = new android.widget.EditText(MainActivity.this);
                                f.setAlpha(0f);
                                probeField = f;
                                root.addView(f, new FrameLayout.LayoutParams(1, 1));
                                f.requestFocus();
                                android.view.inputmethod.InputMethodManager imm =
                                        (android.view.inputmethod.InputMethodManager)
                                                getSystemService(INPUT_METHOD_SERVICE);
                                if (imm != null) {
                                    imm.showSoftInput(f, android.view.inputmethod.InputMethodManager.SHOW_IMPLICIT);
                                }
                                Log.i(TAG, "ime=probe-field raised");
                            } catch (Throwable t) {
                                Log.i(TAG, "ime=probe-field failed: " + t);
                            }
                        }
                    }, 3000);
                }
            }, 6000);
        }
        if (!mic && !cam) {
            return;
        }
        final String constraints = mic && cam ? "{audio:true,video:true}"
                : mic ? "{audio:true}" : "{video:true}";
        final String script =
                "(async () => { try {"
              + "  const st = await navigator.mediaDevices.getUserMedia(" + constraints + ");"
              + "  const a = st.getAudioTracks()[0], v = st.getVideoTracks()[0];"
              + "  let bytes = 0;"
              + "  if (a) { try {"
              + "    const rec = new MediaRecorder(st); const chunks = [];"
              + "    rec.ondataavailable = e => chunks.push(e.data);"
              + "    const stopped = new Promise(r => rec.onstop = r);"
              + "    rec.start(); await new Promise(r => setTimeout(r, 2500)); rec.stop(); await stopped;"
              + "    bytes = chunks.reduce((n, c) => n + c.size, 0);"
              + "  } catch (e) { NurProbe.report('record-failed ' + e.name); } }"
              + "  NurProbe.report('mic=granted audio=' + (a ? a.readyState : 'none')"
              + "    + ' video=' + (v ? v.readyState : 'none') + ' bytes=' + bytes);"
              + "} catch (e) { NurProbe.report('mic=denied ' + e.name + ' ' + e.message); } })();";
        web.postDelayed(new Runnable() {
            @Override
            public void run() {
                web.evaluateJavascript(script, null);
            }
        }, 1500);
    }

    /**
     * The back-button proof: with --ez nur_back_probe true the page is given
     * one more history entry, the gate presses the system back button, and the
     * log shows the app walking that entry back instead of closing.
     */
    /**
     * The gate can ask for the back-button proof again in the instance that is
     * already running. Without this, a restart between the first push and the
     * press leaves the app with no history to walk, and the press leaves the
     * app - which reads as a failed back button when nothing is wrong with it.
     */
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (intent != null && intent.getBooleanExtra("nur_back_probe", false) && web != null) {
            backProbePushed = false;
            runBackProbe(web.getUrl());
        }
    }

    private void runBackProbe(String url) {
        Intent intent = getIntent();
        if (intent == null || !intent.getBooleanExtra("nur_back_probe", false)) {
            return;
        }
        if (backProbePushed) {
            return;
        }
        backProbePushed = true;
        Log.i(TAG, "backprobe=start url=" + url);
        web.postDelayed(new Runnable() {
            @Override
            public void run() {
                // A real second navigation, not a scripted history entry: the
                // app must walk back out of a page it actually loaded.
                web.loadUrl(SITE + "?gate=back");
                Log.i(TAG, "backprobe=pushed url=" + web.getUrl());
            }
        }, 1000);
    }

    /**
     * Take the cream sheet off the WebView once the page has drawn.
     */
    private void revealPage() {
        final View c = cover;
        cover = null;
        if (c == null) {
            return;
        }
        c.post(new Runnable() {
            @Override
            public void run() {
                try {
                    root.removeView(c);
                } catch (Throwable ignored) {
                }
            }
        });
    }

    /**
     * Immersive: both bars hidden, and an edge swipe brings them back for a
     * moment before they hide themselves again. Applied on every focus change,
     * so a dialog or the keyboard cannot leave the app in a windowed state.
     */
    /**
     * Keep Android 12's splash on screen until the page has drawn its first
     * content. It is the one screen before the app, and without this it hands
     * over to the WebView's black first surface. androidx.core.splashscreen is
     * the only public route to the platform's keep-on-screen condition, so that
     * is what this uses, on API 31 and up only.
     /**
     * The opening screen's mark: the fill, and the mark in a square box of
     * 0.296 of the shorter side, contained. The same rule the page uses, so
     * the native screen and the page agree on size on any phone.
     */

    private void holdSplashUntilPageDraws() {
        if (Build.VERSION.SDK_INT < 31) {
            return;
        }
        try {
            // androidx.core.splashscreen, not android.window.SplashScreen: the nested
            // KeepOnScreenCondition interface is not in the public SDK (a direct call does not
            // compile, and reflection fails at runtime with ClassNotFoundException on an API 34
            // image), which is why this wrapper logged "splash could not be held" on every build
            // and never actually held it. The library is the documented route to that platform API.
            androidx.core.splashscreen.SplashScreen splash =
                    androidx.core.splashscreen.SplashScreen.installSplashScreen(this);
            splash.setKeepOnScreenCondition(
                    new androidx.core.splashscreen.SplashScreen.KeepOnScreenCondition() {
                        @Override
                        public boolean shouldKeepOnScreen() {
                            return !pageCommitted
                                    && SystemClock.uptimeMillis() - createdMs < 12000;
                        }
                    });
            Log.i(TAG, "splash held until the page draws");
        } catch (Throwable t) {
            Log.i(TAG, "splash could not be held: " + t);
        }
    }

    private void goFullScreen() {
        WindowInsetsControllerCompat c =
                WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        // Both bars are hidden, so the store gets the whole screen. A swipe
        // from the edge brings them back the way Android does it: as a
        // temporary overlay that goes away by itself, and never by the app
        // snatching them off the screen while he is reaching for them. That is
        // why the inset listener below no longer hides them again.
        // The bars stay visible. Hiding them is what raised Android's "Viewing full screen - to exit,
        // swipe down from the top" hint over the app at launch (frame at +1910 ms in opening run
        // 48048736209), and that hint was the first thing a person saw when opening the app. The store
        // still draws edge to edge: the bars are transparent and the inset listener pads the content by
        // exactly what they take, so nothing is drawn under them.
        c.show(WindowInsetsCompat.Type.systemBars());
        c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_DEFAULT);
        getWindow().setStatusBarColor(android.graphics.Color.TRANSPARENT);
        getWindow().setNavigationBarColor(android.graphics.Color.TRANSPARENT);
    }

    @Override
    public void onConfigurationChanged(android.content.res.Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        goFullScreen();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        Log.i(TAG, "window focus=" + hasFocus);
        if (hasFocus) {
            goFullScreen();
            try {
                if (web != null) {
                    web.resumeTimers();
                }
            } catch (Throwable ignored) {
            }
        }
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) {
            Log.i(TAG, "back=walking history, url before=" + web.getUrl());
            web.goBack();
        } else {
            Log.i(TAG, "back=no history, leaving the app");
            super.onBackPressed();
        }
    }

    /**
     * Bring the page back to the front after another activity has covered it.
     *
     * A WebView behind the camera or the file picker is told its view is not
     * visible, and the browser freezes the page: its timers stop, its paint
     * stops, and it cannot bring itself back. onResume() and resumeTimers()
     * alone do not undo that, because the view never became visible again from
     * the page's point of view. Toggling the view's visibility makes the view
     * hierarchy tell the WebView it is visible, which is what releases the
     * frozen page. Both calls happen in one message, so no frame is drawn
     * between them and nothing flashes.
     */
    private void bringPageBack(String why) {
        if (web == null) {
            return;
        }
        try {
            web.onResume();
            web.resumeTimers();
            Log.i(TAG, "lifecycle web resumed (" + why + ")");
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
        Log.i(TAG, "lifecycle resume");
        // Coming back from the camera, the picker or the settings page: the
        // bars are hidden again here, so the store is full screen every time it
        // is in front and not only on a cold start.
        goFullScreen();
        bringPageBack("resume");
        if (web != null) {
            Updater.checkQuietly(this);
        }
    }

    @Override
    protected void onPause() {
        Log.i(TAG, "lifecycle pause");
        Updater.onPause();
        // Paired with onResume(), so the WebView's own pause is what the page
        // sees, and its own resume is what brings the page back.
        // A paused WebView stops its timers, and a page whose timers have stopped cannot run the
        // sleep timer and cannot carry on into the next act: playback would end at the lock screen
        // whatever the foreground service was holding. So the page is left running while sound is
        // playing, and paused as before when nothing is. The service is what keeps the process
        // alive; this is what keeps the page awake inside it.
        try {
            if (web != null) {
                if (PlaybackService.isRunning()) {
                    Log.i(TAG, "lifecycle web kept running: playback is active");
                } else {
                    web.onPause();
                    Log.i(TAG, "lifecycle web paused");
                }
            }
        } catch (Throwable ignored) {
        }
        super.onPause();
    }

    @Override
    protected void onStop() {
        Log.i(TAG, "lifecycle stop");
        super.onStop();
    }

    @Override
    protected void onDestroy() {
        // The service outlives this activity while sound is playing, and must not hold a dead one.
        PlaybackService.host = null;
        super.onDestroy();
    }
}
