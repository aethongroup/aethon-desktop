package com.aethon.lucid;

import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.drawable.BitmapDrawable;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.LayerDrawable;
import android.os.Build;
import android.os.Bundle;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;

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

    private float density = 1f;
    private float t, b, l, r, ime;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        /* the launch surface: the mark is sized from the real short side of this screen, not from a
           fixed dp drawable, so the hand-over from the system splash to our own window does not step
           in size on a phone whose short side is not 360dp. splash_mark.png is trimmed to its ink
           (canvas == ink) and 0.294 is the fraction this app's own splash draws, measured on it.
           It is read once here and held for the life of the window, so it cannot resize mid-launch. */
        DisplayMetrics dm0 = getResources().getDisplayMetrics();
        int shortSide = Math.min(dm0.widthPixels, dm0.heightPixels);
        int markW = Math.round(shortSide * 0.294f);
        int markH = Math.round(shortSide * 0.294f);
        Drawable markSrc = ContextCompat.getDrawable(this, R.drawable.splash_mark);
        if (markSrc instanceof BitmapDrawable) {
            Bitmap scaled = Bitmap.createScaledBitmap(((BitmapDrawable) markSrc).getBitmap(), markW, markH, true);
            Drawable mark = new BitmapDrawable(getResources(), scaled);
            LayerDrawable launchBg = new LayerDrawable(new Drawable[]{ new ColorDrawable(Color.parseColor("#06060D")), mark });
            launchBg.setLayerGravity(1, Gravity.CENTER);
            getWindow().setBackgroundDrawable(launchBg);
        }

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
        }

        /* the insets arrive before the page has parsed its script, and again on rotation; these
           re-sends cover the page finishing its load without replacing Capacitor's web view client */
        for (long delay : new long[] {400L, 1200L, 3000L}) {
            decor.postDelayed(this::push, delay);
        }
    }

    private void push() {
        if (bridge == null || bridge.getWebView() == null) return;
        final String js = "window.__aethonInsets&&window.__aethonInsets({top:" + t + ",bottom:" + b
                + ",left:" + l + ",right:" + r + ",ime:" + ime + "})";
        bridge.getWebView().post(() -> bridge.getWebView().evaluateJavascript(js, null));
    }
}
