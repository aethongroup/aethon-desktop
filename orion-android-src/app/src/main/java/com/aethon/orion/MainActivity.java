package com.aethon.orion;

import android.annotation.SuppressLint;
import android.app.Activity;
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
import android.widget.FrameLayout;
import android.widget.TextView;

/**
 * ORION for Android: the ORION shell, bundled, laid out at desktop width and
 * scaled to the screen. Everything the shell needs is inside the APK, so it
 * opens with no network; the app checks for its own updates on start.
 */
public class MainActivity extends Activity {

    static final String TAG = "ORION";

    /** The view the platform insets are padded onto: the root, so the WebView shrinks inside it. */
    private View padTarget;

    // A desktop browser identity, so anything in the shell that sniffs the user
    // agent sees a computer, not a phone.
    static final String DESKTOP_UA =
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
          + "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

    private WebView web;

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

        // The launch surface, sized from the screen it is on. The drawable is
        // the mark at a fixed dp, and the opening screen draws the mark at a
        // fraction of the short side, so on a phone whose short side is not
        // 360dp the two do not match and the hand-over steps. This paints the
        // window with the same fraction the page uses. Read once, held for the
        // life of the window: the activity is not re-created for rotation or a
        // fold, so the mark cannot resize mid-launch.
        DisplayMetrics dm = getResources().getDisplayMetrics();
        int shortSide = Math.min(dm.widthPixels, dm.heightPixels);
        int markW = Math.round(shortSide * 0.172f);
        int markH = Math.round(shortSide * 0.290f);
        BitmapDrawable src = (BitmapDrawable) getResources().getDrawable(R.drawable.splash_mark, getTheme());
        Drawable mark = new BitmapDrawable(getResources(),
                Bitmap.createScaledBitmap(src.getBitmap(), markW, markH, true));
        LayerDrawable bg = new LayerDrawable(new Drawable[]{
                new ColorDrawable(Color.parseColor("#07090f")), mark});
        bg.setLayerGravity(1, Gravity.CENTER);
        getWindow().setBackgroundDrawable(bg);
        Log.i(TAG, "launch mark " + markW + "x" + markH + " on a short side of " + shortSide);

        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#07090f"));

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
        s.setUserAgentString(DESKTOP_UA + " ORION-Android/" + BuildConfig.VERSION_NAME);

        /* window.ORION_HOST.insets() -> {"top":N,"bottom":N,"left":N,"right":N} in px, the wrapper's
           measured insets. The page probes for exactly this and prints the answer in its [insets]
           line; the gate asserts a real host and a non-zero bottom on a device with a bar. */
        web.addJavascriptInterface(new Object() {
            @JavascriptInterface
            public String insets() {
                return "{\"top\":" + hostTop + ",\"bottom\":" + hostBottom
                        + ",\"left\":" + hostLeft + ",\"right\":" + hostRight + "}";
            }
        }, "ORION_HOST");

        web.setWebChromeClient(new WebChromeClient() {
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
            public void onPageFinished(WebView view, String url) {
                // Proof for the build gate that the shell is laying out at the
                // desktop width rather than the phone width.
                view.evaluateJavascript("window.innerWidth", new ValueCallback<String>() {
                    @Override
                    public void onReceiveValue(String value) {
                        Log.i(TAG, "viewport=" + value);
                    }
                });
            }
        });

        // The web view fills the window; the version line floats over its
        // bottom-left corner, small and dim, so the desktop layout is untouched.
        FrameLayout rootView = new FrameLayout(this);
        rootView.setBackgroundColor(Color.parseColor("#07090f"));
        rootView.addView(web, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        TextView ver = new TextView(this);
        ver.setText(getString(R.string.version_line, BuildConfig.VERSION_NAME));
        Updater.watchVersionLine(ver, getString(R.string.version_line, BuildConfig.VERSION_NAME));
        ver.setTextColor(Color.parseColor("#c8d0e0"));
        ver.setTextSize(12f);
        ver.setPadding(18, 8, 18, 8);
        ver.setBackgroundColor(Color.parseColor("#99000000"));
        ver.setContentDescription("orion-version-line");
        ver.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                Updater.checkNow(MainActivity.this);
            }
        });
        FrameLayout.LayoutParams vlp = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT,
                android.view.Gravity.BOTTOM | android.view.Gravity.START);
        vlp.setMargins(8, 0, 0, 8);
        rootView.addView(ver, vlp);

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
        web.loadUrl("file:///android_asset/www/index.html");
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
    private void applyInsets(WindowInsets insets) {
        if (insets == null || padTarget == null) return;
        final boolean statusShown;
        final boolean navShown;
        final int navBottom;
        final int gesture;
        final int ime;
        final int cutTop;
        final int cutLeft;
        final int cutRight;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            statusShown = insets.isVisible(WindowInsets.Type.statusBars());
            navShown = insets.isVisible(WindowInsets.Type.navigationBars());
            navBottom = insets.getInsets(WindowInsets.Type.navigationBars()).bottom;
            gesture = insets.getInsets(WindowInsets.Type.systemGestures()).bottom;
            ime = insets.getInsets(WindowInsets.Type.ime()).bottom;
            cutTop = insets.getInsets(WindowInsets.Type.displayCutout()).top;
            cutLeft = insets.getInsets(WindowInsets.Type.displayCutout()).left;
            cutRight = insets.getInsets(WindowInsets.Type.displayCutout()).right;
        } else {
            statusShown = insets.getSystemWindowInsetTop() > 0;
            navShown = insets.getSystemWindowInsetBottom() > 0;
            navBottom = insets.getSystemWindowInsetBottom();
            gesture = navBottom;
            ime = 0;
            cutTop = 0;
            cutLeft = 0;
            cutRight = 0;
        }
        final int padBottom = Math.max(ime, Math.max(navBottom, gesture));
        Log.i(TAG, "insets status=" + statusShown + " nav=" + navShown
                + " ime=" + ime + " navBottom=" + navBottom + " gesture=" + gesture
                + " cutoutTop=" + cutTop + " cutoutLeft=" + cutLeft
                + " cutoutRight=" + cutRight + " padBottom=" + padBottom
                + " padTop=" + cutTop);
        hostTop = cutTop;
        hostBottom = padBottom;
        hostLeft = cutLeft;
        hostRight = cutRight;
        padTarget.setPadding(cutLeft, cutTop, cutRight, padBottom);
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

    @Override
    protected void onResume() {
        super.onResume();
        bringPageBack("resume");
        Updater.resumePendingInstall(this);
        Updater.checkQuietly(this);
    }
}
