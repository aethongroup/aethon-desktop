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
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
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

        web.setWebChromeClient(new WebChromeClient());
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
        setContentView(rootView);
        web.loadUrl("file:///android_asset/www/index.html");

        goFullScreen();
        Updater.checkQuietly(this, getIntent() != null
                && getIntent().getBooleanExtra("orion_auto_update", false));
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
