package com.aethon.almahdy;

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
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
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
 * المهدي: the store at almahdy-store.pages.dev as an app. It opens straight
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

    static final String TAG = "ALMAHDY";
    static final String SITE = "https://almahdy-store.pages.dev/";
    /* THE SHELL THIS APK CARRIES. A cold start with no signal used to paint the offline notice, and main's ruling
       (2026-12-22) is that the yard cannot afford an empty screen in front of the Sheikh: "bundle the shell ... prove a
       cold start with the radio off paints the real shell before you report it". So when the main frame fails, the page
       the APK carries is served AT THE SAME ORIGIN - the request for the site's own URL is answered from assets/shell.html
       - which keeps the origin, the cookies and the page's own relative calls exactly as they are online. No second origin,
       no CORS, no new dependency. The offline notice stays as the last resort if the asset cannot be read. */
    private volatile boolean serveBundledShell = false;

    private static final int REQ_PAGE_PERMISSIONS = 4001;
    // The page's own question is what brings up Android's location dialog, exactly like the camera
    // and the microphone. A refusal is an answer the page can live with: a sale is saved without a
    // position rather than blocked on one.
    private static final int REQ_GEO = 4005;
    private GeolocationPermissions.Callback pendingGeoCallback;
    private String pendingGeoOrigin;
    private static final int REQ_FILE_CHOOSER = 4002;
    private static final int REQ_CAMERA = 4003;
    private static final int REQ_FIRST_RUN = 4004;
    /** How long the app's own opening surface takes to fade out over the page. */
    private static final long COVER_FADE_MS = 180;

    /**
     * The fade this launch actually uses. It is COVER_FADE_MS on every phone. The gate can ask for a
     * longer one through a file in the app's own external files directory, because a screencap on the
     * emulator costs 650 to 1090 ms and a 180 ms fade cannot be photographed at all - run 48341011207's
     * first frame began 195 ms after the fade line, past its end, so no frame could ever land inside it.
     * The file is read only when the harness has also armed the marker, so a phone in the yard never
     * sees either, and the number used goes into the same log line the gate takes the window from. A
     * build that measured a stretched fade therefore says so in its own log, not only in the harness.
     */
    private long coverFadeMs = COVER_FADE_MS;

    /**
     * The store page's own background (its --bg). The window, the root view and
     * the WebView are all painted this colour, so the frame Android puts up
     * before the page paints is the same colour as the page: there is no
     * coloured screen, no flash and no logo in front of the store.
     *
     * Read from res/values/colors.xml splash_bg, which the starting window's
     * layer-list also references and values-night overrides, so the fill has one
     * definition and this is the colour the device actually painted. A literal
     * here was a second copy: it would have kept the old colour after a theme
     * change, and the gate's fade judge measures its cover end from the value
     * this app logs on its firstframe line.
     */
    private String pageBg;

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
    // The page's own word that its first real render is on screen - not that it painted. The first
    // paint of this page is the skeleton: the page's boxes and empty rows, drawn before the session
    // and the store's data arrive. Holding the splash to the first paint therefore let the skeleton
    // through, which is what frame f07 of run 48451083426 photographed (#15191e, 219 colours, one
    // frame after the mark, before the full page at #11161d, 3382 colours). The page calls
    // AlmahdyProbe.ready() at the moment it takes its own ground off, and that is what the opening
    // now waits for, on both the platform splash and the cover below API 31.
    //
    // SPLASH_CAP_MS covers this flag exactly as it covers the commit: a page that never signals, a
    // bridge that never reaches it and a page that signals too late all end at the same cap. A hold
    // that can only ever wait is the same fault as a check that can only ever pass.
    private volatile boolean contentReady;
    /** One opening per launch, whoever ends it: the page's signal, or the cap. */
    private volatile boolean revealed;
    /** One mark stamp per launch, so a later commit cannot overwrite the opening's own moment. */
    private volatile boolean markLogged;
    /** Gate hook: a launch that must behave like a page which never signals, to prove the cap. */
    private volatile boolean ignoreContentReady;
    /**
     * Whether this launch built the activity from nothing - the same fact the gate calls a cold
     * start. Kept as a field because the line that names the first URL is logged from createWeb(),
     * which has no Bundle to ask: T221 read savedInstanceState there and the wrapper stopped
     * compiling (compile (almahdy) on c7c0f39, "cannot find symbol: variable savedInstanceState").
     */
    private boolean coldStart;
    /**
     * The valve, not a deadline. The cover lifts on the page's own first signal and on nothing else;
     * this number is only how long the wrapper waits before it says out loud that the page never
     * spoke. It is set above the worst measured arrival on the slowest device this is tested on: on
     * 10 December the emulator's WebView did not start the page until about 4.3 s after app start,
     * and a 2500 ms cap therefore lifted the cover onto nothing for nearly three seconds on exactly
     * the device that needed the cover most (run 48486379076).
     */
    private static final long SPLASH_CAP_MS = 8000;
    // A cream sheet over the WebView until the page has content. The WebView
    // stays visible (so it keeps compositing); the sheet is what the eye sees
    // instead of its black first surface.
    private View cover;
    /** One removal, whoever gets there first: the ramp, the timed post, or the backstop. */
    private boolean coverRemoved;
    private boolean fadeMarkerChecked;
    private boolean fadeMarkerArmed;
    private boolean stallArmed;
    private boolean firstRunAsked;

    /** Gate hook: reports back from the page's own JavaScript, for the emulator proof. */
    public class Probe {
        @JavascriptInterface
        public void report(String line) {
            Log.i(TAG, "probe=" + line);
        }

        /** The size the platform splash actually draws its mark at, in dp, for the page to match.
         *
         * The page used to hardcode 62.5 px - a number read off a 420 dpi measurement and applied to
         * a 320 dpi screen, which left its own opening mark at 75% of the splash's ink (run
         * 48553594505: splash 164 px, page 123 px, on one device in one run). splash_mark is cut at a
         * fixed dp at every density by gate/mark.sh, so its own intrinsic width over the display
         * density is the number the page needs, and it is the platform's answer rather than a
         * constant somebody typed. Empty means the page keeps its fallback. */
        @JavascriptInterface
        public String markDp() {
            try {
                android.graphics.drawable.Drawable d =
                    getResources().getDrawable(R.drawable.splash_mark, getTheme());
                float density = getResources().getDisplayMetrics().density;
                // The LONGER side. This mark is portrait, and the number that has to match the
                // platform splash is the one gate/splashsize.py checks. Run 48562014066 read the
                // width here and drew the page's opening mark at 72.5 dp against the splash's 82 dp
                // on the same screen - 87% of it - which is the unit error that gate warns about:
                // "Measuring the short side of a mark is a unit error."
                int px = d == null ? 0 : Math.max(d.getIntrinsicWidth(), d.getIntrinsicHeight());
                if (px <= 0 || density <= 0) {
                    Log.i(TAG, "mark dp=UNREADABLE px=" + px + " density=" + density);
                    return "";
                }
                float dp = px / density;
                Log.i(TAG, "mark dp=" + dp + " from splash_mark " + px + "px at density " + density);
                return String.valueOf(dp);
            } catch (Throwable t) {
                Log.i(TAG, "mark dp failed " + t);
                return "";
            }
        }

        /** The colour the platform's splash is drawn on, so the page's opening ground can be the
         * same colour rather than a guess at it.
         *
         * The page followed prefers-color-scheme and could not: Android's own documentation says
         * "WebView always sets prefers-color-scheme according to isLightTheme", and this app's theme
         * is Theme.Material (isLightTheme false), so in-app that query is a constant "dark" whatever
         * the phone is set to. Run 48562014066 measured the result: splash #f4efe8, opening #12161b.
         * The wrapper resolves the colour it is actually drawing and the page paints it. */
        @JavascriptInterface
        public String splashBg() {
            try {
                String hex = String.format("#%06x", 0xFFFFFF
                        & androidx.core.content.ContextCompat.getColor(MainActivity.this, R.color.splash_bg));
                Log.i(TAG, "splash bg=" + hex + " for the page's opening ground");
                return hex;
            } catch (Throwable t) {
                Log.i(TAG, "splash bg failed " + t);
                return "";
            }
        }

        /** The mode the app is in, so the page can start in the colour the splash was drawn in. */
        @JavascriptInterface
        public String mode() {
            return appMode();
        }

        /** The page telling the wrapper which mode he has chosen.
         *
         * The wrapper keeps it because the platform's splash is drawn before the page exists, and
         * UiModeManager.setApplicationNightMode is persisted per package: what this call changes is
         * the NEXT cold start's splash, which is the whole point of keeping it here rather than in
         * the page's own state. */
        @JavascriptInterface
        public void setMode(String m) {
            String mode = "lt".equals(m) ? "lt" : "dk";
            getSharedPreferences("almahdy", MODE_PRIVATE).edit().putString("mode", mode).apply();
            Log.i(TAG, "mode saved=" + mode);
            applyNightMode(mode);
        }

        /** The page asking the WebView when the card it just wrote is actually on screen.
         *
         * The page's own requestAnimationFrame chain reports the main thread's frames, not the
         * compositor's, and on a loaded emulator those are hundreds of milliseconds apart - which is how
         * a page that waited "two frames" still handed over to two frames of empty ground (run
         * 48549267215: f06/f07 ground with the card 0.0% drawn and no mark on either). This is the
         * WebView's own answer: postVisualStateCallback runs when the visual state, including the DOM
         * change the page just made, is ready to be drawn. The page keeps its opening mark up until it
         * comes back, so the mark leaves on the card's paint rather than on a guess about it, and the
         * page's own 400 ms floor plus the 6 s failsafe keep a WebView that never answers from holding
         * the mark forever. */
        @JavascriptInterface
        public void cardPainted() {
            final long id = SystemClock.uptimeMillis();
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (web == null || Build.VERSION.SDK_INT < 23) return;
                    try {
                        web.postVisualStateCallback(id, new WebView.VisualStateCallback() {
                            @Override
                            public void onComplete(long requestId) {
                                Log.i(TAG, "card visual state ready id=" + requestId);
                                try {
                                    web.evaluateJavascript(
                                        "window.__mahdyCardPainted&&window.__mahdyCardPainted()", null);
                                } catch (Throwable t) {
                                    Log.i(TAG, "card visual state callback failed " + t);
                                }
                            }
                        });
                    } catch (Throwable t) {
                        Log.i(TAG, "card visual state request failed " + t);
                    }
                }
            });
        }

        /**
         * The opening mark's first paint, stamped on the app's own clock.
         *
         * The page already says when it painted the mark, but it says it in performance.now(), and the
         * wrapper's reveal is logged on elapsedRealtime - two clocks, so a row that subtracted one from the
         * other would measure the clocks, not the opening. The moment is stamped here instead, on the same
         * clock as the reveal, and it is stamped in every build rather than behind the gate's fade-enabled
         * flag: a marker the gate can arm out of existence is a marker that reads NOT MEASURED on the run
         * that needed it. Measured 2026-12-20: the row this is for could not be judged on API 31+ (no cover
         * of the app's for SurfaceFlinger to watch) and could not be photographed on API 30 (the strip's
         * frames were 4140 ms apart on a shared runner), so the opening is now measured from inside the app.
         *
         * The launch's own app-mode travels in the line: a number followed by a list of the modes that were
         * measured leaves a reader guessing which one it came from, and it is read as covering all of them.
         */
        @JavascriptInterface
        public void markPainted(String appMode) {
            if (markLogged) return;
            markLogged = true;
            final String mode = (appMode == null || appMode.length() == 0) ? "unread" : appMode;
            Log.i(TAG, "mark: the opening mark is first drawn ms=" + (SystemClock.uptimeMillis() - createdMs)
                    + " app-mode=" + mode
                    + " clock=elapsedRealtime at=" + SystemClock.elapsedRealtime());
        }

        /**
         * The page's own frame is on screen: its name, its frame, and the empty places where the rows
         * will be, before the state has arrived. The page calls this once, two frames later so the
         * wrapper never lifts onto a page that has been emptied and not yet drawn, and the wrapper
         * reveals on it - because this is the moment a person sees the app instead of its mark. A
         * browser never reaches this: it has no bridge.
         *
         * Until this existed the only marker was the data one below, so a cold cache kept the opening
         * mark up for the whole state round-trip: 2826 ms of blank on the emulator (run 48479753067),
         * and the same wait on a phone with a slow connection.
         */
        @JavascriptInterface
        public void shell() {
            if (ignoreContentReady) {
                // The gate's second direction. It has to be a real launch with a real page and the
                // signal actually arriving, or the cap is proved by an argument instead of a device.
                Log.i(TAG, "shell ready ignored by request ms="
                        + (SystemClock.uptimeMillis() - createdMs));
                return;
            }
            contentReady = true;
            Log.i(TAG, "shell ready ms=" + (SystemClock.uptimeMillis() - createdMs)
                    + " pageCommitted=" + pageCommitted);
            // This arrives on the WebView's JavaScript bridge thread, and the reveal takes views off
            // the tree and starts an animation: it belongs on the thread that owns them.
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    maybeReveal();
                }
            });
        }

        /**
         * The state has arrived and been rendered. This is a marker, not a reveal: the shell is
         * already on screen, so there is nothing left to lift, and the opening is not held open for
         * it any more. It is logged so the gate can say when the numbers landed and how far behind
         * the shell they were, which is the wait this change was made to stop putting in front of a
         * person.
         */
        @JavascriptInterface
        public void ready() {
            Log.i(TAG, "data ready ms=" + (SystemClock.uptimeMillis() - createdMs)
                    + " pageCommitted=" + pageCommitted);
        }
    }

    /** The mode his app is in: the one he last chose, or the app's own default when he has not.
     *
     * The app is dark by default - the page's own default is md:'dk' - so an empty cache means dark.
     * It is never the phone's setting: the phone's setting is not what his app looks like, and
     * following it is what made the splash disagree with the app it was launching. */
    private String appMode() {
        return getSharedPreferences("almahdy", MODE_PRIVATE).getString("mode", "dk");
    }

    /** Hand the app's mode to the system, because the platform's splash is not ours to colour.
     *
     * Since Android 12 the starting window is inflated by the system process with the DEVICE's
     * configuration, so an app whose stored theme is dark is given a light splash on a light phone
     * and the hand-over changes colour (run 48562014066: splash #f4efe8, the app's opening #12161b,
     * phone set to light). UiModeManager.setApplicationNightMode is the one lever that reaches that
     * window: it is persisted for the package, so from the launch after it is called the system
     * draws the splash in the app's mode. On the very first launch after install nothing has called
     * it yet and the splash is the device's; that launch belongs to the platform, and the wrapper
     * says so in its log rather than pretending otherwise.
     *
     * Guarded by a read: setting the mode the app is already in would recreate the activity for no
     * change, and a recreate in the middle of a cold start is a launch nobody measured. */
    private void applyNightMode(String mode) {
        int want = "lt".equals(mode)
                ? android.app.UiModeManager.MODE_NIGHT_NO
                : android.app.UiModeManager.MODE_NIGHT_YES;
        try {
            if (android.os.Build.VERSION.SDK_INT < 31) {
                Log.i(TAG, "night mode applied mode=" + mode + " via=none (API "
                        + android.os.Build.VERSION.SDK_INT + "): the platform splash follows the device here");
                return;
            }
            android.app.UiModeManager um =
                    (android.app.UiModeManager) getSystemService(android.content.Context.UI_MODE_SERVICE);
            if (um == null) {
                Log.i(TAG, "night mode applied mode=" + mode + " via=none (no UiModeManager)");
                return;
            }
            /* UiModeManager.getApplicationNightMode() is not public API: it resolves against the
               framework's system API and not against the android.jar this wrapper compiles against, so
               this line did not compile at all - Al-Mahdy's wrapper has been unbuildable since it
               landed, and every wrapper-compile run since has been red on this file alone. The app's
               current mode is in its own configuration, which follows the application night mode once
               it has been set, and that is a public read. */
            int have = (getResources().getConfiguration().uiMode
                    & android.content.res.Configuration.UI_MODE_NIGHT_MASK)
                    == android.content.res.Configuration.UI_MODE_NIGHT_YES
                    ? android.app.UiModeManager.MODE_NIGHT_YES
                    : android.app.UiModeManager.MODE_NIGHT_NO;
            if (have == want) {
                Log.i(TAG, "night mode applied mode=" + mode + " via=already (" + have + ")");
                return;
            }
            um.setApplicationNightMode(want);
            Log.i(TAG, "night mode applied mode=" + mode + " via=UiModeManager (" + have + " -> " + want + ")");
        } catch (Throwable t) {
            Log.i(TAG, "night mode applied mode=" + mode + " failed " + t);
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        createdMs = SystemClock.uptimeMillis();
        coldStart = savedInstanceState == null;
        // Before anything resolves a theme colour: the app's own mode, from his last choice or the
        // app's default, so the platform draws the next cold start's splash in it.
        applyNightMode(appMode());
        ignoreContentReady = getIntent() != null
                && getIntent().getBooleanExtra("aethon_ignore_content_ready", false);
        pageBg = String.format("#%06x", 0xFFFFFF
                & androidx.core.content.ContextCompat.getColor(this, R.color.splash_bg));
        Log.i(TAG, "oncreate start, cold=" + coldStart);
        armStallWatchIfAsked();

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

        root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor(pageBg));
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
                                + " bg=" + pageBg);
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
                // The status bar's own height, logged because the gate's centring row reads it: run
                // 48472058968 came back "status bar not read, navigation bar 96 px" on a device whose
                // insets log carried both bars, and the reason was that this line never carried a top
                // inset at all - only the cutout, which is 0 on this device.
                int statusTop = insets.getInsets(WindowInsetsCompat.Type.statusBars()).top;
                int cutoutTop = insets.getInsets(WindowInsetsCompat.Type.displayCutout()).top;
                int cutoutLeft = insets.getInsets(WindowInsetsCompat.Type.displayCutout()).left;
                int cutoutRight = insets.getInsets(WindowInsetsCompat.Type.displayCutout()).right;
                int bottom = Math.max(ime, Math.max(navBottom, gestureBottom));
                // This window shows the bars, so the top is the larger of the status bar and the
                // cutout. The line below used to log statusTop and then pad by cutoutTop, so the log
                // said 63 px while the page was pushed up by 0 on a phone without a notch.
                int top = Math.max(statusTop, cutoutTop);
                Log.i(TAG, "insets status=" + status + " nav=" + nav
                        + " ime=" + ime + " navBottom=" + navBottom + " gesture=" + gestureBottom
                        + " cutoutTop=" + cutoutTop + " cutoutLeft=" + cutoutLeft
                        + " cutoutRight=" + cutoutRight + " statusTop=" + statusTop
                        + " padTop=" + top + " padBottom=" + bottom);
                // The page is kept out of the bars and the cutout by padding the window rather
                // than by CSS: with the viewport clear of them the WebView reports a zero safe
                // area, so nothing is counted twice.
                v.setPadding(cutoutLeft, top, cutoutRight, bottom);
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

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    private void createWeb() {
        Log.i(TAG, "first frame painted, creating the WebView");
        web = new WebView(this);

        /* THE PAGE'S OWN NODES, ASKED FOR. A WebView exposes its page to the accessibility tree only when it is
           asked to; on the default the dump of this app carries one WebView node and no text at all (measured
           2026-12-23 on CORTEX, run 51389705804: six nodes, every one of them shell), so uiautomator cannot find
           a control on the glass and a screen reader has the same empty page. This is the one setting behind both,
           and it is the app's, not the gate's. */
        web.setImportantForAccessibility(android.view.View.IMPORTANT_FOR_ACCESSIBILITY_YES);
        web.setBackgroundColor(Color.parseColor(pageBg));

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
        s.setUserAgentString(s.getUserAgentString() + " Almahdy-Android/" + BuildConfig.VERSION_NAME
                + "+page/" + BuildConfig.PAGE_STAMP);

        web.addJavascriptInterface(new Probe(), "AlmahdyProbe");
        web.setWebChromeClient(new Chrome());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                Log.i(TAG, "loaded=" + url + " innerWidth=" + view.getWidth());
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
                askFirstRunPermissions();
                runGateProbe();
                runBackProbe(url);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                // THE FIRST LAUNCH IN A DEAD ZONE. A freshly installed app has no service-worker cache - the cache is
                // filled by a load, and a load needs the network - so the first launch with no signal used to paint
                // WebView's own "Webpage not available". That is the launch the people he hands the app to will hit:
                // they install it at home or in the shop and open it standing in the yard. Measured 2026-12-22 by the
                // airplane rows; the page below says what is true instead of showing a browser error.
                if (req != null && req.isForMainFrame()) {
                    Log.i(TAG, "offline first load: " + err.getErrorCode() + " " + err.getDescription());
                    /* The page this APK carries, served at the site's own URL. The notice below is only the last resort. */
                    try {
                        getAssets().open("shell.html").close();
                        serveBundledShell = true;
                        Log.i(TAG, "bundled shell: serving the page this APK carries for " + view.getUrl());
                        view.loadUrl(SITE);
                        return;
                    } catch (Exception e) {
                        Log.i(TAG, "bundled shell: this APK carries no shell.html, so the offline notice is what is left");
                    }
                    try {
                        java.io.InputStream in = getAssets().open("offline.html");
                        java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream();
                        byte[] buf = new byte[4096];
                        int n;
                        while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
                        in.close();
                        String html = bo.toString("UTF-8").replace("__SITE__", SITE);
                        view.loadDataWithBaseURL(SITE, html, "text/html", "UTF-8", null);
                    } catch (Exception e) {
                        Log.i(TAG, "offline page could not be loaded: " + e);
                    }
                }
            }

            @Override
            public android.webkit.WebResourceResponse shouldInterceptRequest(WebView view,
                    android.webkit.WebResourceRequest request) {
                /* Answer the main frame from the APK's own copy when the network has already failed for it once. Only the
                   main frame: the page's own calls still go to the network, so a bundled shell that cannot reach the state
                   says so itself instead of pretending. */
                try {
                    String host = (request == null || request.getUrl() == null) ? null : request.getUrl().getHost();
                    if (serveBundledShell && request != null && request.isForMainFrame()
                            && host != null && SITE.contains(host)) {
                        java.io.InputStream in = getAssets().open("shell.html");
                        java.util.Map<String, String> h = new java.util.HashMap<>();
                        h.put("Cache-Control", "no-store");
                        return new android.webkit.WebResourceResponse("text/html", "UTF-8", 200, "OK", h, in);
                    }
                } catch (Exception e) {
                    Log.i(TAG, "bundled shell: could not be served (" + e + "), so the load goes to the network");
                }
                return null;
            }

            @Override
            public void onPageCommitVisible(WebView view, String url) {
                if (!firstPaintLogged) {
                    firstPaintLogged = true;
                    Log.i(TAG, "pagepaint ms=" + (SystemClock.uptimeMillis() - createdMs)
                            + " url=" + url);
                }
                pageCommitted = true;
                if (!contentReady) {
                    // Not an error and not a wait with no end: the cap below ends it either way. It is
                    // logged so a run can say which of the two ended the opening, and how long the
                    // page took to get from its first paint to its first real screen.
                    Log.i(TAG, "page painted ms=" + (SystemClock.uptimeMillis() - createdMs)
                            + ", holding the opening until the page says it has content");
                }
                maybeReveal();
            }

            @Override
            public void doUpdateVisitedHistory(WebView view, String url, boolean isReload) {
                Log.i(TAG, "history=" + url + " canBack=" + view.canGoBack());
            }
        });

        root.addView(web, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT));
        // The sheet that holds the screen until the page has drawn is the
        // launch surface itself, not a flat fill: the mark stays where it was
        // instead of disappearing for the length of the page load.
        // The cover is the same layer-list as the starting window: the mark at
        // 83 dp of ink on the fill. Both Android surfaces carry that same 83 dp,
        // because the platform's own splash icon comes to 83 dp on every phone
        // and a cover that followed the short side would pop at the hand-over.
        //
        // It is only needed where there is no platform splash to hold. From Android 12 the platform's
        // splash is the app's opening screen - the same fill, the same mark - it is held until the page
        // draws, and its exit is the window transition the system runs. A cover on top of that would be
        // a second opening screen that can only fade by animating on this thread, and at launch this
        // thread is inside the WebView's construction and its first draws: the watchdog measured 320 ms
        // there and two stalls of 340 and 321 ms inside performDraw (run 48441535608), which is exactly
        // where the cover's 180 ms fade was asked for and could not run.
        //
        // The cover is the symptom and the block is the disease: run 48444087140 put 454 ms of
        // WebViewChromium.init at createWeb (MainActivity.java:221) on the main thread at 722 ms of the
        // launch. This buys Android 12 and newer and leaves API 30 and below exactly as they are - the
        // same block sits behind the same cover there, and the span will still read long on those
        // phones. The durable fix is to build the WebView off the main thread, or before the reveal
        // rather than during it, and it is not this change.
        if (Build.VERSION.SDK_INT < 31) {
            cover = new View(this);
            cover.setBackgroundResource(R.drawable.launch_background);
            root.addView(cover, new FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT,
                    FrameLayout.LayoutParams.MATCH_PARENT));
        } else {
            Log.i(TAG, "reveal: no cover on this API level - the platform splash is the opening screen,"
                    + " it is held until the page draws, and the system's window transition is the reveal");
        }
        /* The first URL the wrapper loads, said out loud. A run that finds no shell signal cannot
           otherwise tell a page that never booted from an older page the device was still serving
           from its own cache, and run 48482948017 had exactly that gap. */
        Log.i(TAG, "load url=" + SITE + " cold=" + coldStart);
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

        // The cap's due instant, in the same clock the reveal line uses, so a later reader can say
        // whether the cap fired late instead of subtracting a constant from a measurement. Run
        // 48467613655 logged "page shown at the cap, after 2500 ms" and "reveal ... ms=5117": the
        // 2500 was the constant and the 5117 was the app's own reveal, and nothing in the log said
        // when the cap was due or when it actually ran, so a 2617 ms lateness on a congested main
        // thread read as a bound that was too tight.
        final long capPostedAt = SystemClock.uptimeMillis() - createdMs;
        final long capDueAt = capPostedAt + SPLASH_CAP_MS;
        Log.i(TAG, "cap posted ms=" + capPostedAt + " due ms=" + capDueAt + " cap=" + SPLASH_CAP_MS);
        web.postDelayed(new Runnable() {
            @Override
            public void run() {
                if (revealed) {
                    return;
                }
                // The cap, covering both signals. A page that never paints, a page that paints and
                // never says it has content, and a bridge that never reaches it all end here, on
                // time. The line says which signals had arrived, so the cap cannot be mistaken for
                // the page's own word in a later reading of the log.
                long ranAt = SystemClock.uptimeMillis() - createdMs;
                Log.i(TAG, "cap fired ms=" + ranAt + " due ms=" + capDueAt + " late ms="
                        + (ranAt - capDueAt) + " pageCommitted=" + pageCommitted + " contentReady=" + contentReady);
                // The valve. It does not lift the cover: lifting it here is what showed a blank
                // window for nearly three seconds on a device whose page arrived at 4.3 s. A splash
                // that lingers is not a defect; a splash that lifts onto nothing is. So the valve
                // names the page that never spoke, and the cover stays where it is.
                Log.i(TAG, "the page never spoke: no signal from the page " + SPLASH_CAP_MS
                        + " ms after start (pageCommitted=" + pageCommitted + " contentReady=" + contentReady
                        + "), so the cover stays where it is and this launch is not a measurement");
            }
        }, SPLASH_CAP_MS);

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
         * The page asked for the microphone or the camera. Grant it only when
         * the app already holds the Android permission; otherwise ask for that
         * permission now, so the Android dialog appears here and the page gets
         * its answer as soon as the person answers it.
         */
        @Override
        public void onPermissionRequest(final PermissionRequest request) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                  try {
                    List<String> needed = new ArrayList<>();
                    List<String> grantable = new ArrayList<>();
                    for (String res : request.getResources()) {
                        String perm = null;
                        if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)) {
                            perm = Manifest.permission.RECORD_AUDIO;
                        } else if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res)) {
                            perm = Manifest.permission.CAMERA;
                        }
                        if (perm == null) {
                            continue;
                        }
                        grantable.add(res);
                        if (checkSelfPermission(perm) != PackageManager.PERMISSION_GRANTED) {
                            needed.add(perm);
                        }
                    }
                    if (grantable.isEmpty()) {
                        Log.i(TAG, "page permission request not supported, denying");
                        request.deny();
                        return;
                    }
                    if (needed.isEmpty()) {
                        Log.i(TAG, "page permission granted: " + grantable);
                        request.grant(grantable.toArray(new String[0]));
                        return;
                    }
                    boolean blockedForGood = false;
                    for (String perm : needed) {
                        if (isPermanentlyDenied(perm)) {
                            blockedForGood = true;
                        }
                    }
                    if (blockedForGood) {
                        // Android will not show a dialog for this one any more;
                        // the request would come back denied with nothing on
                        // screen, so point at App info instead.
                        Log.i(TAG, "page permission refused for good: " + needed);
                        request.deny();
                        offerAppSettings();
                        return;
                    }
                    Log.i(TAG, "page permission needs the Android dialog: " + needed);
                    if (pendingPageRequest != null) {
                        pendingPageRequest.deny();
                    }
                    pendingPageRequest = request;
                    pendingAndroidPermissions = needed.toArray(new String[0]);
                    requestPermissions(pendingAndroidPermissions, REQ_PAGE_PERMISSIONS);
                  } catch (Throwable t) {
                    // Never let the permission plumbing take the app down with it:
                    // a denied page is a bad page, a dead app is a dead store.
                    Log.i(TAG, "page permission request failed: " + t);
                    try {
                        request.deny();
                    } catch (Throwable ignored) {
                    }
                  }
                }
            });
        }

        @Override
        public void onGeolocationPermissionsShowPrompt(final String origin,
                                                       final GeolocationPermissions.Callback callback) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        boolean held =
                                checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                             || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
                        Log.i(TAG, "page asked for position, held=" + held);
                        if (held) {
                            callback.invoke(origin, true, false);
                            return;
                        }
                        if (pendingGeoCallback != null) {
                            try { pendingGeoCallback.invoke(pendingGeoOrigin, false, false); } catch (Throwable ignored) {}
                        }
                        pendingGeoCallback = callback;
                        pendingGeoOrigin = origin;
                        requestPermissions(new String[]{
                                Manifest.permission.ACCESS_FINE_LOCATION,
                                Manifest.permission.ACCESS_COARSE_LOCATION}, REQ_GEO);
                    } catch (Throwable t) {
                        Log.i(TAG, "position prompt failed: " + t);
                        try { callback.invoke(origin, false, false); } catch (Throwable ignored) {}
                    }
                }
            });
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
     * First launch: Android's own permission dialogs, one after another, with
     * nothing of ours in front of them. He asked for the real prompts when he
     * opens the app, not a card listing what the app wants.
     *
     * A permission Android will not show a dialog for any more ("don't ask
     * again") is left alone here: asking again comes back denied without a
     * dialog, which looks like nothing happened. That one case gets the
     * App-info line, and only when a feature actually needs the permission.
     */
    private void askFirstRunPermissions() {
        if (firstRunAsked) {
            return;
        }
        firstRunAsked = true;
        List<String> wanted = new ArrayList<>();
        wanted.add(Manifest.permission.CAMERA);
        wanted.add(Manifest.permission.RECORD_AUDIO);
        List<String> missing = new ArrayList<>();
        for (String perm : wanted) {
            if (checkSelfPermission(perm) == PackageManager.PERMISSION_GRANTED) {
                continue;
            }
            if (isPermanentlyDenied(perm)) {
                Log.i(TAG, "permissions=skipped " + perm + ", Android will not show its dialog again");
                continue;
            }
            missing.add(perm);
        }
        if (missing.isEmpty()) {
            Log.i(TAG, "permissions=nothing to ask on first launch");
            return;
        }
        Log.i(TAG, "permissions=asking on first launch " + missing);
        requestPermissions(missing.toArray(new String[0]), REQ_FIRST_RUN);
    }

    /**
     * True only when Android has refused this permission for good: it was asked
     * before and the person chose "don't ask again", so a new request returns
     * denied without showing anything. That, and only that, is when a plain
     * line pointing at App info is the honest answer.
     */
    private boolean isPermanentlyDenied(String perm) {
        SharedPreferences sp = getSharedPreferences("almahdy", MODE_PRIVATE);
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
        if (requestCode == REQ_FIRST_RUN) {
            SharedPreferences sp = getSharedPreferences("almahdy", MODE_PRIVATE);
            for (int i = 0; i < permissions.length; i++) {
                boolean ok = i < results.length && results[i] == PackageManager.PERMISSION_GRANTED;
                Log.i(TAG, "first-run permission " + permissions[i] + " granted=" + ok);
                if (!ok) {
                    // Remembered so a later launch does not send a request
                    // Android answers with a silent denial. The page still asks
                    // at the moment it needs the permission.
                    sp.edit().putBoolean("denied_" + permissions[i], true).apply();
                }
            }
            // The camera button no longer waits on this permission: it opens a
            // camera app whatever this app was granted. Nothing to resume here.
            return;
        }
        if (requestCode == REQ_GEO) {
            boolean ok = false;
            for (int i = 0; i < permissions.length; i++) {
                ok = ok || (i < results.length && results[i] == PackageManager.PERMISSION_GRANTED);
            }
            Log.i(TAG, "position permission granted=" + ok);
            GeolocationPermissions.Callback cb = pendingGeoCallback;
            String origin = pendingGeoOrigin;
            pendingGeoCallback = null;
            pendingGeoOrigin = null;
            if (cb != null) {
                try { cb.invoke(origin, ok, false); } catch (Throwable ignored) {}
            }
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
     * The emulator proof: with --ez almahdy_mic_probe true the page itself asks
     * for the microphone exactly as it would when someone taps its microphone,
     * and reports what came back. The Android dialog is a real one; the gate
     * screenshots it, allows it, and reads the report.
     */
    private void runGateProbe() {
        Intent intent = getIntent();
        if (intent == null) {
            return;
        }
        final boolean mic = intent.getBooleanExtra("almahdy_mic_probe", false);
        final boolean cam = intent.getBooleanExtra("almahdy_cam_probe", false);
        final boolean ime = intent.getBooleanExtra("almahdy_ime_probe", false);
        final boolean capBtn = intent.getBooleanExtra("almahdy_capture_probe", false);
        if (capBtn) {
            web.postDelayed(new Runnable() {
                @Override
                public void run() {
                    // The page's own capture sheet and its own camera button:
                    // the gate taps the real button, so the chooser it opens
                    // is the one the store asks for.
                    //
                    // Where that tap lands was assumed before it was measured.
                    // The page reports a device pixel inside the WebView, and the
                    // WebView itself can start below a reserved inset (the gate
                    // emulates a 126px notch). Run 48773937545 tapped 541,1284 and
                    // the wrapper's onShowFileChooser never ran, so the origin is
                    // logged here and the gate adds it before it taps.
                    int[] loc = new int[2];
                    try { web.getLocationOnScreen(loc); } catch (Throwable ignored) {}
                    Log.i(TAG, "probe=weborigin x=" + loc[0] + " y=" + loc[1]);
                    web.evaluateJavascript(
                            "(function(){try{"
                          // Every click the page receives, so a tap that lands on
                          // nothing and a handler that opens nothing stop looking
                          // like the same red row.
                          + "document.addEventListener('click',function(e){try{var t=e.target||{};"
                          + "AlmahdyProbe.report('click tag='+(t.tagName||'?')+' cls='+(t.className||'')"
                          + "+' text='+((t.textContent||'').trim().slice(0,40)));}catch(x){}},true);"
                          + "if(typeof capPick==='function'){capPick('pf','auto','');}"
                          + "var b=document.querySelector('.capb.cam');"
                          + "if(!b){AlmahdyProbe.report('capbtn=none');return 'none';}"
                          + "var r=b.getBoundingClientRect(),d=window.devicePixelRatio||1;"
                          + "AlmahdyProbe.report('capbtn=x='+Math.round((r.left+r.width/2)*d)"
                          + "+' y='+Math.round((r.top+r.height/2)*d)+' dpr='+d"
                          + "+' text='+(b.textContent||'').trim());"
                          // What the DOM holds at that point: the capture input,
                          // whether it carries capture, and how many file inputs
                          // the page has at all.
                          + "var f=document.getElementById('pfC');"
                          + "AlmahdyProbe.report('dom input='+(f?1:0)"
                          + "+' capture='+(f?(f.getAttribute('capture')||'none'):'-')"
                          + "+' count='+document.querySelectorAll('input[type=file]').length);"
                          + "return 'ok';}catch(e){AlmahdyProbe.report('capbtn=err '+e);return 'err';}})()",
                            null);
                }
            }, 4000);
        }
        final boolean loginProbe = intent.getBooleanExtra("almahdy_login_probe", false);
        if (loginProbe) {
            // The gate has been running signed out, which is why the back-button row has never seen a
            // second history entry and the nav button has never existed to tap. The session is the
            // page's own: the same two fields a person types, and the page's own submit. The PIN is
            // never logged - the row reports only whether a token came back.
            final String ln = intent.getStringExtra("almahdy_login_name");
            final String lp = intent.getStringExtra("almahdy_login_pin");
            web.postDelayed(new Runnable() {
                @Override
                public void run() {
                    if (ln == null || ln.isEmpty() || lp == null || lp.isEmpty()) {
                        Log.i(TAG, "probe=login=fail reason=no-credentials");
                        return;
                    }
                    String n = ln.replace("\\", "\\\\").replace("'", "\\'");
                    String k = lp.replace("\\", "\\\\").replace("'", "\\'");
                    /* A PROBE THAT FAILS MUST SAY WHY IT FAILED.
                     *
                     * Measured 2026-12-27, run 52173015985: the gate's login probe printed
                     * "probe=login=fail" with nothing after it, twelve minutes before the same run's mode proof
                     * signed the same fixture in on the same store. The row said "the page did not accept the
                     * fixture sign-in" and every reader was left to guess whether that was the name, the PIN, a
                     * lock, a dead store, or the emulator being slow - and the guess decides who has to fix it.
                     *
                     * Two things were wrong in this block. The verdict came from a single look five seconds
                     * after the submit, while the page's own api() allows nine seconds for the same call and
                     * the race around it twelve: on a CPU-drawn emulator a correct sign-in that took six
                     * seconds read as a refusal. And the failure carried no reason at all, because the one
                     * branch that can fire on a real page printed a bare 'fail'.
                     *
                     * So: the same page's own form, the same submit, and a verdict that waits twenty seconds -
                     * and when there is still no token, the line names what it saw: the login response if the
                     * fetch answered, whether the page's call was still in flight, whether the form is still
                     * there, how long it waited, and whatever the page's own error element says. The PIN is
                     * never in the line. */
                    web.evaluateJavascript(
                            "(function(){try{var a=document.getElementById('ln'),b=document.getElementById('lp');"
                          + "if(!a||!b){AlmahdyProbe.report('login=fail reason=no-form');return 'no-form';}"
                          + "a.value='" + n + "';b.value='" + k + "';"
                          + "var seen='',t0=Date.now(),of=window.fetch;"
                          + "try{window.fetch=function(u,o){var p=of.apply(this,arguments);"
                          + "try{if(String(u).indexOf('/api/login')>=0){p.then(function(r){seen='http-'+r.status;})"
                          + ".catch(function(e){seen='net-'+((e&&e.name)||'err');});}}catch(x){}return p;};}catch(x){}"
                          + "try{doLogin2()}catch(e){AlmahdyProbe.report('login=fail reason=submit-threw '+((e&&e.message)||''));return 'threw';}"
                          + "var MAXN=(typeof window!=='undefined'&&window.__probePollMax)||40;"
                          + "var n2=0,iv=setInterval(function(){n2++;"
                          + "try{if(localStorage.getItem('mh_tok')){clearInterval(iv);AlmahdyProbe.report('login=ok elapsed='+(Date.now()-t0));return;}"
                          + "if(n2<MAXN)return;clearInterval(iv);"
                          + "var err='',apiw='',form='';"
                          + "try{var e2=document.querySelector('#enrNote,#fre,.toast,.err');err=e2?String(e2.textContent||'').trim().slice(0,60):'';}catch(x){}"
                          + "try{apiw=(typeof APIW!=='undefined'&&APIW)?('apiw='+APIW.p):'apiw=none';}catch(x){apiw='apiw=?';}"
                          + "try{form=(document.getElementById('ln')?'form=1':'form=0');}catch(x){form='form=?';}"
                          + "AlmahdyProbe.report('login=fail reason='+(seen||'no-response')+' '+apiw+' '+form"
                          + "+' elapsed='+(Date.now()-t0)+' page='+err);"
                          + "}catch(x){clearInterval(iv);AlmahdyProbe.report('login=fail reason=poll-'+((x&&x.message)||'err'));}},500);"
                          + "return 'submitted';}catch(e){AlmahdyProbe.report('login=fail reason=outer '+((e&&e.message)||''));return 'err';}})()",
                            null);
                }
            }, 3000);
        }
        final boolean navProbe = intent.getBooleanExtra("almahdy_navprobe", false);
        if (navProbe) {
            // The control: does a synthetic tap reach this WebView at all? It asks the same question
            // the camera asks, on a control that is known to work, before anything else is judged.
            // Run 48791917049 proved the camera button sits exactly at the tap point and still logged
            // no click, so the remaining candidate is that no synthetic tap arrives - and that is a
            // fact about this box, not about the app.
            web.postDelayed(new Runnable() {
                @Override
                public void run() {
                    int[] loc = new int[2];
                    try { web.getLocationOnScreen(loc); } catch (Throwable ignored) {}
                    Log.i(TAG, "probe=weborigin x=" + loc[0] + " y=" + loc[1]);
                    web.evaluateJavascript(
                            "(function(){try{"
                          + "document.addEventListener('click',function(e){try{var t=e.target||{};"
                          + "AlmahdyProbe.report('click tag='+(t.tagName||'?')+' cls='+(t.className||'')"
                          + "+' text='+((t.textContent||'').trim().slice(0,40)));}catch(x){}},true);"
                          + "var b=document.querySelector('#nav button');"
                          + "if(!b){AlmahdyProbe.report('navbtn=none');return 'none';}"
                          + "var r=b.getBoundingClientRect(),d=window.devicePixelRatio||1;"
                          + "AlmahdyProbe.report('navbtn=x='+Math.round((r.left+r.width/2)*d)"
                          + "+' y='+Math.round((r.top+r.height/2)*d)+' text='+(b.textContent||'').trim());"
                          + "return 'ok';}catch(e){AlmahdyProbe.report('navbtn=err '+e);return 'err';}})()",
                            null);
                }
            }, 4000);
        }
        final boolean hitProbe = intent.getBooleanExtra("almahdy_hit_probe", false);
        if (hitProbe) {
            // What is actually at the point the gate is about to tap. Two failures look identical
            // from a missing click: the tap landed somewhere else, or it landed right and the event
            // was eaten. elementFromPoint at that exact point tells them apart, and when it names
            // something other than the button it names what moved into the way.
            final int hx = intent.getIntExtra("almahdy_hit_x", -1);
            final int hy = intent.getIntExtra("almahdy_hit_y", -1);
            // Said out loud before anything is asked of the page, so the gate can tell three states
            // apart: an app that never armed this (an old wrapper ignoring the intent), an app that
            // armed it and got no answer from the page, and an answer. Without this line the first
            // and second look identical, and the first is a fact about the instrument.
            Log.i(TAG, "probe=hitprobe armed x=" + hx + " y=" + hy);
            web.postDelayed(new Runnable() {
                @Override
                public void run() {
                    web.evaluateJavascript(
                            "(function(){try{"
                          // Re-install the click listener right before the tap, and say so. It is
                          // installed once at launch by the capture probe, and a page reload in
                          // between wipes it - so a tap that arrived would log nothing and read as a
                          // tap that never arrived. Armed here, the row below can tell the difference.
                          + "document.addEventListener('click',function(e){try{var t=e.target||{};"
                          + "AlmahdyProbe.report('click tag='+(t.tagName||'?')+' cls='+(t.className||'')"
                          + "+' text='+((t.textContent||'').trim().slice(0,40)));}catch(x){}},true);"
                          + "AlmahdyProbe.report('clicklistener armed=2');"
                          + "var d=window.devicePixelRatio||1;"
                          + "var x=Math.round(" + hx + "/d),y=Math.round(" + hy + "/d);"
                          + "var e=document.elementFromPoint(x,y);"
                          + "if(!e){AlmahdyProbe.report('hit none at='+x+','+y);return 'none';}"
                          + "AlmahdyProbe.report('hit tag='+e.tagName+' cls='+(e.className||'')"
                          + "+' text='+((e.textContent||'').trim().slice(0,40))+' at='+x+','+y);"
                          + "return 'ok';}catch(e){AlmahdyProbe.report('hit err '+e);return 'err';}})()",
                            null);
                }
            }, 1500);
        }
        final boolean directClick = intent.getBooleanExtra("almahdy_directclick_probe", false);
        if (directClick) {
            // The third instrument: press the capture input from the app side, with
            // no tap in the way. A chooser here and not from the tap means the page's
            // own handler is what is missing; a chooser from neither means the input
            // or the WebView is.
            web.postDelayed(new Runnable() {
                @Override
                public void run() {
                    web.evaluateJavascript(
                            "(function(){try{var f=document.getElementById('pfC');"
                          + "if(!f){AlmahdyProbe.report('directclick input=none');return 'none';}"
                          + "AlmahdyProbe.report('directclick input=pfC capture='+(f.getAttribute('capture')||'none'));"
                          + "f.click();return 'clicked';}catch(e){"
                          + "AlmahdyProbe.report('directclick err='+e);return 'err';}})()",
                            null);
                }
            }, 4000);
        }
        final boolean live = intent.getBooleanExtra("almahdy_live_probe", false);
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
                          + "if(!e){AlmahdyProbe.report('ime=no-text-field');return 'none';}"
                          + "e.focus();AlmahdyProbe.report('ime=focused ' + (e.name||e.type||e.tagName));"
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
              + "  } catch (e) { AlmahdyProbe.report('record-failed ' + e.name); } }"
              + "  AlmahdyProbe.report('mic=granted audio=' + (a ? a.readyState : 'none')"
              + "    + ' video=' + (v ? v.readyState : 'none') + ' bytes=' + bytes);"
              + "} catch (e) { AlmahdyProbe.report('mic=denied ' + e.name + ' ' + e.message); } })();";
        web.postDelayed(new Runnable() {
            @Override
            public void run() {
                web.evaluateJavascript(script, null);
            }
        }, 1500);
    }

    /**
     * The back-button proof: with --ez almahdy_back_probe true the page is given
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
        if (intent != null && intent.getBooleanExtra("almahdy_back_probe", false) && web != null) {
            backProbePushed = false;
            runBackProbe(web.getUrl());
        }
        // The hit test asks the page what is at a point without disturbing it, so it arrives as a
        // second intent on the running instance rather than as a new launch.
        if (intent != null && (intent.getBooleanExtra("almahdy_hit_probe", false)
                || intent.getBooleanExtra("almahdy_navprobe", false)
                || intent.getBooleanExtra("almahdy_login_probe", false)) && web != null) {
            runGateProbe();
        }
    }

    private void runBackProbe(String url) {
        Intent intent = getIntent();
        if (intent == null || !intent.getBooleanExtra("almahdy_back_probe", false)) {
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
     * One line for the gate's camera, and nothing else. The burst that photographs the fade watches
     * this file, because spawning logcat to catch a 180 ms fade costs 100 to 190 ms on a loaded
     * emulator and the frame lands past the end of the animation (run 48325767078: 196 ms).
     *
     * It is off unless the harness has put a file called fade-enabled in the app's own external
     * files directory. A phone in the yard never has one, so the marker never grows there, and the
     * published APK is the same one the gate measures. The line carries a clock value and the fact
     * that a fade started: no data, no paths, nothing that would matter to a reader.
     */
    /**
     * The harness's two files, read once per launch: fade-enabled arms the marker, and fade-ms.txt asks
     * for a longer fade than the shipping one. Neither exists on a phone in the yard. Called before the
     * fade line is logged, so the duration in that line is the duration the animation is given.
     */
    private void armInstrumentIfAsked() {
        if (fadeMarkerChecked) {
            return;
        }
        fadeMarkerChecked = true;
        try {
            java.io.File dir = getExternalFilesDir(null);
            java.io.File flag = dir == null ? null : new java.io.File(dir, "fade-enabled");
            if (flag == null || !flag.exists()) {
                return;
            }
            fadeMarkerArmed = true;
            Log.i(TAG, "fade: the marker is armed");
            // Truncated once per launch, so a phone left for a week cannot grow a file nobody looks at.
            java.io.File marker = new java.io.File(dir, "fade-marker.txt");
            java.io.FileOutputStream cut = new java.io.FileOutputStream(marker, false);
            cut.close();
            // A longer fade for the camera, clamped: a stray number must not be able to strand the
            // cover over the page for a minute.
            java.io.File asked = new java.io.File(dir, "fade-ms.txt");
            if (asked.exists()) {
                java.io.BufferedReader in =
                        new java.io.BufferedReader(new java.io.FileReader(asked));
                try {
                    long ms = Long.parseLong(in.readLine().trim());
                    if (ms >= 100 && ms <= 5000) {
                        coverFadeMs = ms;
                    }
                } finally {
                    in.close();
                }
            }
        } catch (Throwable ignored) {
        }
    }

    private void noteMomentForInstrument(final String what, final long atMs) {
        if (!fadeMarkerArmed) {
            return;
        }
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    java.io.File dir = getExternalFilesDir(null);
                    if (dir == null) {
                        return;
                    }
                    java.io.FileOutputStream out =
                            new java.io.FileOutputStream(new java.io.File(dir, "fade-marker.txt"), true);
                    try {
                        out.write((what + atMs + "\n").getBytes("UTF-8"));
                    } finally {
                        out.close();
                    }
                } catch (Throwable ignored) {
                }
            }
        }).start();
    }

    /**
     * Name what holds the main thread, for the gate's camera, and nothing on a phone in the yard.
     *
     * The cover's fade is a property animation, and a property animation is driven by the main
     * thread: at launch this thread is busy with the page, so the animation cannot advance, the cover
     * sits at full opacity and then vanishes in one frame - a cut, 1056 ms after the page had painted
     * (run 48436861578 logged a 180 ms fade and removed the cover 1236 ms after it began). The fade
     * is the symptom; the block is the defect. A dump of the main thread at the moment it goes quiet
     * names the call that holds it, which is the only way to fix it without guessing.
     *
     * Off unless the harness has put a file called stall-enabled in the app's own external files
     * directory. It posts a beat to the main thread every 50 ms and, when a beat goes unanswered for
     * 300 ms, logs how long and where the main thread was, once per stall. The line carries stack
     * frames and a duration: no data, no paths, nothing a reader of the store's own logs would learn.
     */
    private void armStallWatchIfAsked() {
        if (stallArmed) {
            return;
        }
        stallArmed = true;
        try {
            java.io.File dir = getExternalFilesDir(null);
            if (dir == null || !new java.io.File(dir, "stall-enabled").exists()) {
                return;
            }
            Log.i(TAG, "stall: the watchdog is armed, a beat to the main thread every 50 ms");
            final android.os.Handler main = new android.os.Handler(getMainLooper());
            final long mainId = getMainLooper().getThread().getId();
            final long[] beat = {SystemClock.uptimeMillis()};
            final int[] dumps = {0};
            final boolean[] inStall = {false};
            new Thread(new Runnable() {
                @Override
                public void run() {
                    while (true) {
                        main.post(new Runnable() {
                            @Override
                            public void run() {
                                beat[0] = SystemClock.uptimeMillis();
                            }
                        });
                        try {
                            Thread.sleep(50);
                        } catch (InterruptedException e) {
                            return;
                        }
                        final long waited = SystemClock.uptimeMillis() - beat[0];
                        if (waited < 300) {
                            inStall[0] = false;
                            continue;
                        }
                        if (inStall[0] || dumps[0] >= 8) {
                            continue;
                        }
                        inStall[0] = true;
                        dumps[0]++;
                        StringBuilder sb = new StringBuilder();
                        int frames = 0;
                        try {
                            for (java.util.Map.Entry<Thread, StackTraceElement[]> e
                                    : Thread.getAllStackTraces().entrySet()) {
                                if (e.getKey().getId() != mainId) {
                                    continue;
                                }
                                for (StackTraceElement el : e.getValue()) {
                                    if (frames++ >= 16) {
                                        break;
                                    }
                                    sb.append("\n    at ").append(el.toString());
                                }
                            }
                        } catch (Throwable ignored) {
                        }
                        Log.i(TAG, "stall: the main thread did not run for " + waited
                                + " ms at " + (SystemClock.uptimeMillis() - createdMs)
                                + " ms of this launch:" + sb);
                    }
                }
            }).start();
        } catch (Throwable ignored) {
        }
    }

    /** Take the cover off once, whoever asks first, and say when it went. */
    private void removeCover(final View c) {
        if (coverRemoved) {
            return;
        }
        coverRemoved = true;
        Log.i(TAG, "cover gone ms=" + (SystemClock.uptimeMillis() - createdMs)
                + " clock=elapsedRealtime at=" + SystemClock.elapsedRealtime());
        try {
            root.removeView(c);
        } catch (Throwable ignored) {
        }
    }

    /** The opening ends when the page has painted and said it has content - or at the cap. */
    private void maybeReveal() {
        if (pageCommitted && contentReady) {
            revealPage();
        }
    }

    /**
     * Take the cream sheet off the WebView once the page has drawn.
     */
    private void revealPage() {
        if (revealed) {
            // One opening per launch. Before this, every commit that came after the first - the back
            // probe's navigation is one - ran the reveal again and wrote the marker again, so a later
            // reader could take the second instant for the opening's own.
            return;
        }
        revealed = true;
        final View c = cover;
        cover = null;
        // Armed here, before the branch below, and not after it. Run 48451083426 logged the reveal
        // moment on the no-cover path and wrote no marker, because the arming call sat after the early
        // return: the burst watched eight seconds, looked 334 times, found nothing, and the run said a
        // launch had been photographed when none had. An instrument armed only on the path that used to
        // exist is the same blindness one branch further in.
        armInstrumentIfAsked();
        if (c == null) {
            // No cover on this API level: the platform splash is the opening screen, it is held until
            // the page draws, and letting go of it is the system's own window transition. The instant
            // is still logged and still written to the gate's marker file, because it is the moment the
            // app asks for its reveal on every API level - the burst watches for it either way, and
            // what it finds 300 ms later (a splash layer still in SurfaceFlinger's list, or none) is
            // the reveal's own row. Without this line the instrument would have nothing to watch and
            // would report a launch it never saw.
            final long revealAt = SystemClock.elapsedRealtime();
            Log.i(TAG, "reveal: the platform splash is released ms=" + (SystemClock.uptimeMillis() - createdMs)
                    + " clock=elapsedRealtime at=" + revealAt);
            noteMomentForInstrument("reveal start at=", revealAt);
            return;
        }
        // The platform splash is released on this same instant - shouldKeepOnScreen() returns
        // !pageCommitted - so removing the cover outright is a cut on the one frame where the app's own
        // mark would first be alone. Nobody sees it, and the cold-start strip cannot photograph a
        // surface that is never on screen by itself, which is why its splash-to-app-mark comparison came
        // back NOT MEASURED on API 33 (run 48299424768).
        //
        // A short opacity fade costs nothing in time to content: the page is already painted underneath
        // and the fade runs over it. It turns the cut into a hand-over a person can see, and it gives
        // the strip a run of frames in which the app's own mark is the visible surface. A regression
        // back to a cut shows up as those frames disappearing, which is a fault nothing could see before.
        // The burst that photographs this fade stamps its frames from /proc/uptime, so the two ends
        // are logged on elapsedRealtime - the same clock, counted from boot, suspend included - and
        // the clock is named in the line. uptimeMillis, which every other number here uses, stops
        // during deep sleep and would be off by however long the device slept.
        // The fade's own window is [this moment, this moment + the duration asked for], and that is
        // what the burst is judged against. The cover stays in the view tree until the animation's
        // end action runs, which is a main-thread post: run 48325767078 removed it 1071 ms after a
        // 180 ms animation ended. A frame taken in that gap is the page with no cover over it, and a
        // judge that treated the removal as the end of the fade would call a finished fade a cut.
        armInstrumentIfAsked();
        final long fadeAt = SystemClock.elapsedRealtime();
        Log.i(TAG, "cover fade starts ms=" + (SystemClock.uptimeMillis() - createdMs)
                + " duration=" + coverFadeMs
                + " clock=elapsedRealtime at=" + fadeAt);
        noteMomentForInstrument("fade start at=", fadeAt);
        // The fade belongs to the compositor, not to this thread.
        // A ramp posted frame by frame from here draws only when this thread delivers a frame, and at
        // launch this thread is loading the page. Run 48314334372 asked for the fade on the same
        // instant the page committed (cover fade starts ms=2249, pagepaint ms=2249), the next frame
        // callback arrived 1170 ms later, and the cover sat at full opacity for that whole second and
        // then vanished. That is the complaint the cover exists to answer, and a ramp on this thread
        // cannot answer it on any launch where the thread is busy.
        // A property animation on alpha is run by the render thread, so it draws through a busy main
        // thread. It is also scaled by animator_duration_scale, and that is correct rather than a
        // fault: a phone whose owner turned animations off has asked for no animation, and an instant
        // cut on that phone is the setting being honoured. The gate asserts a 120 to 400 ms span only
        // with the scale at 1.0; with the scale at 0.0 it asserts that the cover left at once.
        // The number this produces is the duration of the fade. It is not a measurement of
        // main-thread load.
        c.animate().alpha(0f).setDuration(coverFadeMs)
                .withStartAction(new Runnable() {
                    @Override
                    public void run() {
                        // When the animation actually begins, not when it was asked for. The two are
                        // the same instant unless the thread is busy, and the gap is worth seeing.
                        Log.i(TAG, "cover ramp starts ms=" + (SystemClock.uptimeMillis() - createdMs)
                                + " clock=elapsedRealtime at=" + SystemClock.elapsedRealtime());
                    }
                })
                .withEndAction(new Runnable() {
                    @Override
                    public void run() {
                        removeCover(c);
                    }
                })
                // One line per animation frame, for the gate's camera. The pixels cannot judge this
                // fade: this emulator records at 250 to 625 ms a frame, and a 180 ms fade falls
                // between two of them whatever the instrument. The animation's own frames can: a fade
                // that ran logs a run of alphas a few milliseconds apart, and a fade whose thread was
                // held logs one alpha at full opacity and the next at zero, more than a second later.
                // That gap is the defect, and it is the one thing this row is for.
                .setUpdateListener(new android.animation.ValueAnimator.AnimatorUpdateListener() {
                    @Override
                    public void onAnimationUpdate(android.animation.ValueAnimator a) {
                        if (!fadeMarkerArmed) {
                            return;
                        }
                        Log.i(TAG, "cover ramp frame at=" + SystemClock.elapsedRealtime()
                                + " alpha=" + String.format(java.util.Locale.US, "%.3f", c.getAlpha()));
                    }
                })
                .start();
        // A backstop for the case where the animation never runs at all: a cover stranded over the
        // page is worse than a cut. It is scheduled well past the fade so it can never cut one, and it
        // says when it fired, because a backstop that fires silently is a cut nobody can see.
        c.postDelayed(new Runnable() {
            @Override
            public void run() {
                if (c.getParent() != null) {
                    Log.i(TAG, "cover removed by the backstop ms=" + (SystemClock.uptimeMillis() - createdMs)
                            + " clock=elapsedRealtime at=" + SystemClock.elapsedRealtime());
                    removeCover(c);
                }
            }
        }, coverFadeMs * 4);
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
                            // The page's own word, and nothing else. The time bound that used to be
                            // here was the deadline this change removes: it ended the hold on
                            // schedule whether or not the page had said anything, which is a splash
                            // lifted onto a blank window. A hold with no end is only safe because the
                            // page always speaks or the valve names it.
                            return !contentReady;
                        }
                    });
            // The exit animation is the library's own, and it is what kept the platform splash layer in
            // SurfaceFlinger 590 ms after the app asked for its reveal (gate run 50815266704: "the platform
            // splash layer was still in SurfaceFlinger's list 590 ms after the app asked for its reveal").
            // The layer belongs to the platform and the page cannot remove it; the wrapper can, by taking
            // the exit over and removing the splash view the moment the condition clears, rather than
            // letting an icon animation hold a window that has already handed over.
            splash.setOnExitAnimationListener(
                    androidx.core.splashscreen.SplashScreenViewProvider::remove);
            Log.i(TAG, "splash held until the page says it has content; the " + SPLASH_CAP_MS
                    + " ms valve only names a page that never spoke, and the exit removes the layer at once");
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
        UpdateAnnouncer.announce(this); // the app is the new version; say so here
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
        // Paired with onResume(), so the WebView's own pause is what the page
        // sees, and its own resume is what brings the page back.
        try {
            if (web != null) {
                web.onPause();
                Log.i(TAG, "lifecycle web paused");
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
}
