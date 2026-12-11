package app.ferry;

import android.app.Activity;
import android.content.ComponentName;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.util.ArrayList;

/**
 * FERRY on Android.
 *
 * The activity is a frame around the product page. It adds the two things a page cannot do for
 * itself on a phone: start and keep the engine alive (a foreground service, not this activity,
 * because this activity dies the moment he switches away) and open the phone's own file picker so
 * he can choose what to offer.
 *
 * Safe areas: the WebView is inset by the system bars and the display cutout, so nothing draws
 * under the status bar or the nav bar. The page also pads itself with env(safe-area-inset-*); the
 * two together are what makes it right on a phone with a notch and on one without.
 */
public class MainActivity extends Activity {

    private static final int PICK_SHARE = 41;
    private WebView web;
    private FrameLayout root;
    private TextView splash;
    private int port = 8080;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // the window is the app's own colour from the first frame: no white flash, no default blue
        Window w = getWindow();
        w.setBackgroundDrawableResource(R.color.ferry_bg);
        if (Build.VERSION.SDK_INT >= 21) {
            w.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
            w.setStatusBarColor(Color.TRANSPARENT);
            w.setNavigationBarColor(Color.TRANSPARENT);
        }
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = w.getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_NEVER;
            w.setAttributes(lp);
        }

        root = new FrameLayout(this);
        root.setBackgroundColor(getResources().getColor(R.color.ferry_bg));
        setContentView(root);

        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        web.setBackgroundColor(getResources().getColor(R.color.ferry_bg));
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                // privacy and terms are ours; anything else is not the product and leaves the app
                Uri u = r.getUrl();
                if (u.getHost() != null && (u.getHost().equals("127.0.0.1") || u.getHost().equals("localhost"))) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) {}
                return true;
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return null;
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                hideSplash();
            }
        });
        web.addJavascriptInterface(new Bridge(), "FerryNative");
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));

        splash = new TextView(this);
        splash.setText("FERRY");
        splash.setTextColor(getResources().getColor(R.color.ferry_ink));
        splash.setTextSize(13);
        splash.setLetterSpacing(0.42f);
        splash.setGravity(android.view.Gravity.CENTER);
        splash.setBackgroundColor(getResources().getColor(R.color.ferry_bg));
        root.addView(splash, new FrameLayout.LayoutParams(-1, -1));

        // the engine lives in the service so it survives this activity
        Intent svc = new Intent(this, FerryService.class);
        if (Build.VERSION.SDK_INT >= 26) startForegroundService(svc); else startService(svc);

        applyInsets();
        loadWhenReady();
    }

    private void applyInsets() {
        final View content = root;
        content.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public android.view.WindowInsets onApplyWindowInsets(View v, android.view.WindowInsets insets) {
                if (Build.VERSION.SDK_INT >= 20) {
                    int top = insets.getSystemWindowInsetTop();
                    int bottom = insets.getSystemWindowInsetBottom();
                    int left = insets.getSystemWindowInsetLeft();
                    int right = insets.getSystemWindowInsetRight();
                    web.setPadding(left, top, right, bottom);
                    splash.setPadding(left, top, right, bottom);
                }
                return insets;
            }
        });
        if (Build.VERSION.SDK_INT >= 21) {
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    private void loadWhenReady() {
        new Thread(new Runnable() {
            public void run() {
                for (int i = 0; i < 100; i++) {
                    int p = FerryService.getPort();
                    if (p > 0) { port = p; break; }
                    try { Thread.sleep(100); } catch (InterruptedException e) {}
                }
                runOnUiThread(new Runnable() {
                    public void run() { web.loadUrl("http://127.0.0.1:" + port + "/"); }
                });
            }
        }).start();
    }

    private void hideSplash() {
        runOnUiThread(new Runnable() {
            public void run() {
                if (splash != null) {
                    splash.animate().alpha(0f).setDuration(260).withEndAction(new Runnable() {
                        public void run() {
                            if (splash != null && splash.getParent() != null) root.removeView(splash);
                            splash = null;
                        }
                    }).start();
                }
            }
        });
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (intent != null && intent.getData() != null) offer(intent.getData());
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != PICK_SHARE || data == null || data.getData() == null) return;
        offer(data.getData());
        if (web != null) web.reload();
    }

    private void offer(Uri uri) {
        String name = FerryService.nameOf(this, uri);
        File dir = new File(FerryService.dataDir(this), "share");
        dir.mkdirs();
        File dest = new File(dir, name);
        try {
            InputStream in = getContentResolver().openInputStream(uri);
            FileOutputStream out = new FileOutputStream(dest);
            byte[] buf = new byte[65536];
            int r;
            while ((r = in.read(buf)) > 0) out.write(buf, 0, r);
            in.close();
            out.close();
            Toast.makeText(this, getString(R.string.offered, name), Toast.LENGTH_SHORT).show();
        } catch (Exception e) {
            Toast.makeText(this, getString(R.string.offer_failed), Toast.LENGTH_SHORT).show();
        }
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            root.removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    /** The one thing the page cannot do itself: open the phone's picker. */
    private class Bridge {
        @JavascriptInterface
        public void pickShare() {
            runOnUiThread(new Runnable() {
                public void run() {
                    Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    i.setType("*/*");
                    i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                    startActivityForResult(i, PICK_SHARE);
                }
            });
        }

        @JavascriptInterface
        public String platform() { return "android"; }

        @JavascriptInterface
        public String version() { return FerryService.version(MainActivity.this); }
    }
}
