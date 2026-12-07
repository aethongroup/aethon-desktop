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

        /* Below Android 12 the theme's starting window is a full-screen bitmap and the system stretches
           it to the window, so on a phone whose aspect is not the bitmap's own the mark stretches with
           it. This is the window background behind the WebView, drawn at the page's own rule - a square
           box of 0.296 of the short side with the mark contained inside it, never stretched - so the
           hand-over from the starting window to the page shows no size step. Android 12+ never reaches
           here: it draws the system splash from values-v31/styles.xml instead. */
        if (Build.VERSION.SDK_INT < 31) {
            getWindow().setBackgroundDrawable(
                    new SplashMarkDrawable(this, R.drawable.splash_mark, 0xFF07040A, 0.296f));
        }

        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#07040a"));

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

        web.addJavascriptInterface(new NativeBridge(), "PrismNative");
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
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
        rootView.setBackgroundColor(Color.parseColor("#07040a"));
        rootView.addView(web, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(rootView);
        applySafeAreas(rootView);
        web.loadUrl("file:///android_asset/index.html");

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
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleReturn(intent);
    }

    /* aethonprism://auth?code=... - hand the code to the page, which exchanges it. */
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
        bringPageBack("resume");
        readAndPush();
        Updater.resumePendingInstall(this);
        Updater.checkQuietly(this);
    }
}
