package app.sentrix;

import android.app.Activity;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.ValueCallback;
import android.webkit.WebView;
import android.widget.FrameLayout;

/**
 * The opening screen as a real view above the app, not a background behind it.
 *
 * What this replaces: the mark used to live only in the window background and in the theme's
 * starting window, both of which sit *behind* the WebView. The WebView is opaque from its first
 * frame, so the moment it drew anything the mark was covered and the person watched a flat dark
 * rectangle while the app loaded. A background can never be the opening screen of a view that
 * paints over it.
 *
 * The mark is static. No filter, no 3D transform, no per-frame opacity on it: those promote it into
 * its own compositor layer, and a promoted node can be dropped while the main thread is busy, which
 * leaves the fill alone on screen - a dark rectangle that reads as a broken launch.
 *
 * The cover leaves when the page says it has painted, not on a timer. The watch is a handler poll,
 * because requestAnimationFrame is starved exactly when the main thread is busy, which is the
 * condition the cover exists to survive. The 8 s backstop is a last resort and logs as a failure.
 */
final class Splash {
  private static final String TAG = "SentrixCover";
  private static final long POLL_MS = 100;
  private static final long BACKSTOP_MS = 8000;
  private static final long FADE_MS = 180;
  /* The page's own report first; then, only once the document is complete and actually has markup,
     a fallback so a page whose script failed to run cannot hold the cover to the backstop. */
  private static final String REPORT_JS =
    "(function(){try{"
    + "var d=document.documentElement;if(!d)return '0';"
    + "if(d.getAttribute('data-sentrix-painted')==='1')return '1';"
    + "var b=document.body;"
    + "if(document.readyState==='complete'&&b&&b.children&&b.children.length>0&&b.innerHTML&&b.innerHTML.length>500)return '2';"
    + "return '0';}catch(e){return '0'}})()";

  private Splash() {}

  /** Adds the cover above the app. Call after the WebView has been added to the same root. */
  static View attach(final Activity a, final FrameLayout root, final WebView web, final int fill) {
    final View cover = new View(a);
    cover.setBackgroundColor(fill);
    try {
      int id = a.getResources().getIdentifier("splash_mark", "drawable", a.getPackageName());
      if (id != 0) cover.setBackground(new SplashMarkDrawable(a, id, fill, 0.296f));
    } catch (Throwable t) { }
    try {
      root.addView(cover, new FrameLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    } catch (Throwable t) { return null; }
    Log.i(TAG, "cover attached above the app");
    /* No touch listener on purpose: a cover that eats the first tap makes a person think the app is
       broken. A plain view without a click handler does not consume touches, so the tap reaches the
       app underneath, and the cover is gone within a fraction of a second of the page reporting. */
    watch(root, web, cover);
    return cover;
  }

  private static void watch(final FrameLayout root, final WebView web, final View cover) {
    final Handler h = new Handler(Looper.getMainLooper());
    final long t0 = SystemClock.uptimeMillis();
    final boolean[] gone = {false};
    final Runnable[] tick = new Runnable[1];
    tick[0] = new Runnable() {
      @Override public void run() {
        if (gone[0]) return;
        long now = SystemClock.uptimeMillis();
        if (now - t0 > BACKSTOP_MS) {
          Log.i(TAG, "cover removed on the " + BACKSTOP_MS + " ms backstop: the page never reported a paint");
          remove(root, cover, gone, false);
          return;
        }
        try {
          web.evaluateJavascript(REPORT_JS, new ValueCallback<String>() {
            @Override public void onReceiveValue(String v) {
              if (gone[0]) return;
              boolean reported = v != null && v.indexOf('1') >= 0;
              boolean fallback = v != null && v.indexOf('2') >= 0;
              if (reported || fallback) {
                Log.i(TAG, "cover removed at " + (SystemClock.uptimeMillis() - t0) + " ms, "
                  + (reported ? "the page reported its paint" : "document complete with markup, page never reported"));
                remove(root, cover, gone, true);
                return;
              }
              h.postDelayed(tick[0], POLL_MS);
            }
          });
        } catch (Throwable t) {
          h.postDelayed(tick[0], POLL_MS);
        }
      }
    };
    h.postDelayed(tick[0], POLL_MS);
  }

  private static void remove(final FrameLayout root, final View cover, final boolean[] gone, boolean fade) {
    if (gone[0]) return;
    gone[0] = true;
    try {
      if (fade) {
        cover.animate().alpha(0f).setDuration(FADE_MS).withEndAction(new Runnable() {
          @Override public void run() {
            try { root.removeView(cover); } catch (Throwable t) { }
          }
        }).start();
      } else {
        root.removeView(cover);
      }
    } catch (Throwable t) { }
  }
}
