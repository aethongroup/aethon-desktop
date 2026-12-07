package com.aethon.lucid;

import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.drawable.BitmapDrawable;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.LayerDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.util.DisplayMetrics;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.ViewTreeObserver;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebView;

import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

/**
 * The app draws edge to edge, and the page is told the real insets.
 *
 * env(safe-area-inset-*) is not enough on Android: it only describes a display cutout, so on a phone
 * without a notch it is 0 even while the WebView sits under the status bar and the gesture area. That
 * is how the first chat bubble ended up under the clock. Here the system bars and the keyboard are
 * measured and written to the root element as --sat/--sab/--sal/--sar/--ime, which the page's CSS
 * already reads.
 */
public class MainActivity extends BridgeActivity {

    private static final String TAG = "LUCID";

    private float density = 1f;
    private float t, b, l, r, ime;

    /* Two clocks for one cold start.
     *
     * "The app is slow" and "the app is fine but the phone took four seconds to
     * start a WebView" produce the same number today - the time until the page
     * is on screen - and they need completely different fixes. So this activity
     * logs both halves, on the device's own wall clock so the two can be
     * subtracted:
     *
     *   oncreate start       the process is up and this activity is being built
     *   webviewfirstframe    the WebView has actually put a frame on the screen
     *   pagepaint            the page reports its own first paint, read from the
     *                        page's performance entries (navigation start plus
     *                        the page's own first-paint time), so it is the
     *                        page's number and not this activity's
     *
     * The gate reads them with almahdy-android-src/gate/paint-probe.py. If the
     * page's first paint is early and the WebView's first frame is seconds
     * later, no web change will ever move that; if the page's own paint is the
     * late number, it is the page.
     */
    private long createdMs, createdWall;
    private boolean firstFrameLogged = false;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        createdMs = SystemClock.uptimeMillis();
        createdWall = System.currentTimeMillis();
        Log.i(TAG, "oncreate start wall=" + createdWall + " elapsed=" + createdMs);
        /* the starting window is the theme's static layer-list, which the system process can inflate.
           This is the activity's own window background, set in-process, so the mark is drawn inside a
           box of round(0.296 x the short side) at the real size of this screen rather than at the
           bitmap's fixed dp size. */
        getWindow().setBackgroundDrawable(
            new SplashMarkDrawable(this, R.drawable.splash_mark, 0xFF06060D, 0.296f));


        super.onCreate(savedInstanceState);
        density = getResources().getDisplayMetrics().density;

        Window w = getWindow();
        WindowCompat.setDecorFitsSystemWindows(w, false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = w.getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            w.setAttributes(lp);
        }
        w.setStatusBarColor(Color.TRANSPARENT);
        w.setNavigationBarColor(Color.TRANSPARENT);

        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(w, w.getDecorView());
        c.setAppearanceLightStatusBars(false);
        c.setAppearanceLightNavigationBars(false);

        final View decor = w.getDecorView();
        ViewCompat.setOnApplyWindowInsetsListener(decor, (v, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            Insets kb = insets.getInsets(WindowInsetsCompat.Type.ime());
            t = bars.top / density;
            b = bars.bottom / density;
            l = bars.left / density;
            r = bars.right / density;
            ime = kb.bottom / density;
            push();
            return insets;
        });
        ViewCompat.requestApplyInsets(decor);

        /* the page paints on the same near-black, so the hand-off from the launch screen is
           invisible: one opening screen, then the app */
        if (bridge != null && bridge.getWebView() != null) {
            bridge.getWebView().setBackgroundColor(Color.parseColor("#06060D"));
            watchFirstFrame(bridge.getWebView());
        }

        /* the insets arrive before the page has parsed its script, and again on rotation; these
           re-sends cover the page finishing its load without replacing Capacitor's web view client */
        for (long delay : new long[] {400L, 1200L, 3000L}) {
            decor.postDelayed(this::push, delay);
        }
    }

    /* the WebView's first drawn frame, and then the page's own first paint */
    private void watchFirstFrame(final WebView web) {
        web.post(() -> {
            try {
                web.getViewTreeObserver().addOnDrawListener(new ViewTreeObserver.OnDrawListener() {
                    @Override
                    public void onDraw() {
                        if (firstFrameLogged) return;
                        firstFrameLogged = true;
                        Log.i(TAG, "webviewfirstframe ms=" + (SystemClock.uptimeMillis() - createdMs)
                                + " wall=" + System.currentTimeMillis());
                        try {
                            web.getViewTreeObserver().removeOnDrawListener(this);
                        } catch (Throwable ignored) {}
                        pollPagePaint(web, 0);
                    }
                });
            } catch (Throwable e) {
                Log.i(TAG, "webviewfirstframe ms=-1 wall=0 err=" + e);
            }
        });
    }

    /* The page's first paint is read out of the page, not timed from here:
       performance's paint entries carry the page's own startTime relative to its
       navigation start, and performance.timeOrigin is the wall clock of that
       navigation start, so navwall + fp is the instant the page painted on the
       same clock as everything above. Polled, because a page that has painted
       may still be running its first script. */
    private void pollPagePaint(final WebView web, final int attempt) {
        final String js = "(function(){try{"
                + "var e=performance.getEntriesByType?performance.getEntriesByType('paint'):[];"
                + "var fp=-1,fcp=-1;for(var i=0;i<e.length;i++){"
                + "if(e[i].name==='first-paint')fp=Math.round(e[i].startTime);"
                + "if(e[i].name==='first-contentful-paint')fcp=Math.round(e[i].startTime);}"
                + "var o=(typeof performance.timeOrigin==='number')?performance.timeOrigin:"
                + "((performance.timing&&performance.timing.navigationStart)||0);"
                + "return 'fp='+fp+' fcp='+fcp+' navwall='+Math.round(o)"
                + "+' now='+Math.round(performance.now());"
                + "}catch(x){return 'fp=-1 fcp=-1 navwall=0 now=0 err='+x}})()";
        web.evaluateJavascript(js, value -> {
            String v = value == null ? "" : value.replace("\"", "");
            boolean painted = v.matches(".*fp=\\d+.*") || v.matches(".*fcp=\\d+.*");
            if (painted) {
                Log.i(TAG, "pagepaint ms=" + (SystemClock.uptimeMillis() - createdMs)
                        + " wall=" + System.currentTimeMillis() + " " + v);
            } else if (attempt < 60) {
                web.postDelayed(() -> pollPagePaint(web, attempt + 1), 250);
            } else {
                Log.i(TAG, "pagepaint ms=-1 wall=0 none " + v);
            }
        });
    }

    private void push() {
        if (bridge == null || bridge.getWebView() == null) return;
        final String js = "window.__aethonInsets&&window.__aethonInsets({top:" + t + ",bottom:" + b
                + ",left:" + l + ",right:" + r + ",ime:" + ime + "})";
        bridge.getWebView().post(() -> bridge.getWebView().evaluateJavascript(js, null));
    }
}
