package com.aethon.refgate;

import android.app.Activity;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;
import android.view.ViewTreeObserver;
import android.webkit.WebSettings;
import android.webkit.WebView;

/* The reference entry point for the launch-ratio gate: it renders nothing.
 *
 * A WebView on about:blank, the same theme and window flags as the wrappers, no page, no JavaScript,
 * no app code. Its only job is to say what this emulator costs on this host right now, so the app's
 * own launch can be divided by it. An absolute millisecond budget cannot do that: the same APK
 * measured 3140-7318 ms on one host in one afternoon, and every run over 5000 ms recorded an ANR.
 *
 * Two numbers, the same two the app's own probe reports:
 *   refprobe ms=   the wait of a 1000 ms posted task, which is main-thread responsiveness
 *   refpaint ms=   from onCreate to the first draw, which is the launch cost itself
 */
public class MainActivity extends Activity {
    private static final String TAG = "refgate";
    private final Handler handler = new Handler(Looper.getMainLooper());
    private long created;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Only a build made with -PrefStall=<ms> sleeps here: that build exists to prove the gate can
        // fail, and it is installed as com.aethon.refgate.slow so it never stands in for the real one.
        // Logged on every build, zero included: the gate reads this line and asserts the number it
        // expects before it measures anything. A stall that only exists in a comment is not a stall.
        Log.i(TAG, "refstall ms=" + BuildConfig.STALL_MS);
        if (BuildConfig.STALL_MS > 0) {
            SystemClock.sleep(BuildConfig.STALL_MS);
        }
        created = SystemClock.uptimeMillis();

        WebView web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(false);
        s.setBlockNetworkLoads(true);
        setContentView(web);
        web.loadUrl("about:blank");

        // The first draw of the content view, which is what "the page painted" means for a wrapper.
        web.getViewTreeObserver().addOnDrawListener(new ViewTreeObserver.OnDrawListener() {
            private boolean logged = false;
            @Override public void onDraw() {
                if (logged) return;
                logged = true;
                Log.i(TAG, "refpaint ms=" + (SystemClock.uptimeMillis() - created));
            }
        });

        // The wait of a 1000 ms posted task: post it now, and log how much later than 1000 ms it ran.
        final long posted = SystemClock.uptimeMillis();
        handler.postDelayed(new Runnable() {
            @Override public void run() {
                long waited = SystemClock.uptimeMillis() - posted;
                Log.i(TAG, "refprobe ms=" + waited + " overrun=" + (waited - 1000));
            }
        }, 1000);
    }

    @Override protected void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        super.onDestroy();
    }
}
