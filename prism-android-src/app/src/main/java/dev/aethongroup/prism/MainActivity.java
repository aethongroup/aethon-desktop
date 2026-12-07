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
        setContentView(rootView);
        applySafeAreas(rootView, ver);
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
       the mode bar and any input row sit above it instead of behind it. */
    private void applySafeAreas(View root, final View versionLine) {
        final FrameLayout.LayoutParams vlp = (FrameLayout.LayoutParams) versionLine.getLayoutParams();
        final int baseBottom = vlp.bottomMargin;
        root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsets onApplyWindowInsets(View v, WindowInsets insets) {
                int top, bottom, left, right;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    android.graphics.Insets i = insets.getInsets(
                            WindowInsets.Type.systemBars()
                          | WindowInsets.Type.displayCutout()
                          | WindowInsets.Type.ime());
                    top = i.top; bottom = i.bottom; left = i.left; right = i.right;
                } else {
                    top = insets.getSystemWindowInsetTop();
                    bottom = insets.getSystemWindowInsetBottom();
                    left = insets.getSystemWindowInsetLeft();
                    right = insets.getSystemWindowInsetRight();
                }
                String js = "(function(){var s=document.documentElement.style;"
                        + "s.setProperty('--native-sat','" + top + "px');"
                        + "s.setProperty('--native-sab','" + bottom + "px');"
                        + "s.setProperty('--native-sal','" + left + "px');"
                        + "s.setProperty('--native-sar','" + right + "px');"
                        + "window.dispatchEvent(new Event('resize'));})()";
                if (web != null) web.evaluateJavascript(js, null);
                vlp.setMargins(vlp.leftMargin, vlp.topMargin, vlp.rightMargin, baseBottom + bottom);
                versionLine.setLayoutParams(vlp);
                return insets;
            }
        });
        root.requestApplyInsets();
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
