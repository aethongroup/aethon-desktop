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
    private TextView versionLine;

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

        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                // The account page hands the code back to the app's scheme, not to a file://
                // URL: the backend refuses those. Set before anyone can tap sign-in.
                view.evaluateJavascript("window.AethonReturn=" + "'" + RETURN_URL + "'", null);
                // Proof for the build gate that the shell is laying out at the
                // desktop width rather than the phone width.
                view.evaluateJavascript("window.innerWidth", new ValueCallback<String>() {
                    @Override
                    public void onReceiveValue(String value) {
                        Log.i(TAG, "viewport=" + value);
                    }
                });
                // Now there is a document to hand the insets to, and the app's own bottom bar exists
                // to dock the version line above. Both are repeated once the first paint has settled.
                pushSafeAreas();
                dockVersionLine();
                view.postDelayed(new Runnable() {
                    @Override
                    public void run() { pushSafeAreas(); dockVersionLine(); }
                }, 600);
                view.postDelayed(new Runnable() {
                    @Override
                    public void run() { pushSafeAreas(); dockVersionLine(); }
                }, 1800);
            }
        });

        // The web view fills the window; the version line floats over its
        // bottom-left corner, small and dim, so the desktop layout is untouched.
        FrameLayout rootView = new FrameLayout(this);
        rootView.setBackgroundColor(Color.parseColor("#07040a"));
        rootView.addView(web, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        TextView ver = new TextView(this);
        ver.setText(getString(R.string.version_line, BuildConfig.VERSION_NAME));
        ver.setTextColor(Color.parseColor("#c8d0e0"));
        ver.setTextSize(12f);
        ver.setPadding(18, 8, 18, 8);
        ver.setBackgroundColor(Color.parseColor("#99000000"));
        ver.setContentDescription("prism-version-line");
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
        versionLine = ver;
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
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    android.graphics.Insets i = insets.getInsets(
                            WindowInsets.Type.systemBars()
                          | WindowInsets.Type.displayCutout()
                          | WindowInsets.Type.ime());
                    insTop = i.top; insBottom = i.bottom; insLeft = i.left; insRight = i.right;
                } else {
                    insTop = insets.getSystemWindowInsetTop();
                    insBottom = insets.getSystemWindowInsetBottom();
                    insLeft = insets.getSystemWindowInsetLeft();
                    insRight = insets.getSystemWindowInsetRight();
                }
                insetsReady = true;
                pushSafeAreas();
                dockVersionLine();
                return insets;
            }
        });
        root.requestApplyInsets();
    }

    private void pushSafeAreas() {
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

    /* The version line docks above the app's own bottom bar instead of sitting on top of it: the bar's
       height is measured in the page, not assumed, so no control is ever covered. It also stays above
       the gesture bar, because the bottom inset is added to the same margin. */
    private void dockVersionLine() {
        if (web == null || versionLine == null) return;
        final float d = getResources().getDisplayMetrics().density;
        web.evaluateJavascript(
            "(function(){var m=document.getElementById('modeBar');"
          + "return m?Math.round(m.getBoundingClientRect().height):0;})()",
            new ValueCallback<String>() {
                @Override
                public void onReceiveValue(String value) {
                    int css = 0;
                    try {
                        css = (int) Math.round(Double.parseDouble(String.valueOf(value).trim()));
                    } catch (Exception ignored) { }
                    FrameLayout.LayoutParams p =
                            (FrameLayout.LayoutParams) versionLine.getLayoutParams();
                    p.bottomMargin = 8 + Math.round(css * d) + insBottom;
                    versionLine.setLayoutParams(p);
                }
            });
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
    protected void onResume() {
        super.onResume();
        Updater.resumePendingInstall(this);
        Updater.checkQuietly(this);
    }
}
