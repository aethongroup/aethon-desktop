package app.sentrix;

import android.app.Activity;
import android.graphics.Color;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

/** Icon-only 3D splash drawn right after the native splash. Same background and icon size as the native one, so nothing jumps. */
final class Splash {
  static void show(final Activity a, final FrameLayout root, final int bg) {
    try {
      final WebView sv = new WebView(a);

      /* THE PAGE'S OWN NODES, ASKED FOR. A WebView exposes its page to the accessibility tree only when it is
         asked to; on the default the dump of this app carries one WebView node and no text at all (measured
         2026-12-23 on CORTEX, run 51389705804: six nodes, every one of them shell), so uiautomator cannot find
         a control on the glass and a screen reader has the same empty page. This is the one setting behind both,
         and it is the app's, not the gate's. */
      sv.setImportantForAccessibility(android.view.View.IMPORTANT_FOR_ACCESSIBILITY_YES);
      sv.setBackgroundColor(bg);
      sv.setAlpha(0f);
      sv.setLayerType(View.LAYER_TYPE_HARDWARE, null);
      sv.setOnTouchListener(new View.OnTouchListener() { public boolean onTouch(View v, android.view.MotionEvent e) { return true; } });
      WebSettings s = sv.getSettings();
      s.setJavaScriptEnabled(true); s.setAllowFileAccess(true); s.setMediaPlaybackRequiresUserGesture(false);
      root.addView(sv, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
      String hex = String.format("#%06X", bg & 0xFFFFFF);
      String html = "<!doctype html><meta name=viewport content='width=device-width,initial-scale=1'><style>"
        + "html,body{margin:0;height:100%;background:" + hex + ";overflow:hidden}"
        + "#s{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;perspective:700px}"
        + "#i{display:block;transform-style:preserve-3d;will-change:transform;backface-visibility:visible;animation:sp 1.5s cubic-bezier(.45,.05,.2,1) both}"
        + "@keyframes sp{0%{transform:translateY(0) translateZ(0) rotateY(0deg) rotateX(0deg) scale(1)}"
        + "40%{transform:translateY(-14px) translateZ(70px) rotateY(180deg) rotateX(10deg) scale(1.1)}"
        + "75%{transform:translateY(6px) translateZ(30px) rotateY(330deg) rotateX(-6deg) scale(1.05)}"
        + "100%{transform:translateY(0) translateZ(0) rotateY(360deg) rotateX(0deg) scale(1)}}"
        + "</style><div id=s><img id=i src='splash_icon.png'></div>"
        + "<script>var m=document.getElementById('i');m.style.width=(240/devicePixelRatio)+'px';m.style.height=(240/devicePixelRatio)+'px';</script>";
      sv.setWebViewClient(new WebViewClient() {
        @Override public void onPageFinished(final WebView v, String url) {
          v.postDelayed(new Runnable() { public void run() { v.setAlpha(1f); } }, 30);
          v.postDelayed(new Runnable() { public void run() {
            v.animate().alpha(0f).setDuration(220).withEndAction(new Runnable() { public void run() {
              try { root.removeView(v); v.destroy(); } catch (Exception e) { }
            } }).start();
          } }, 1560);
        }
      });
      sv.loadDataWithBaseURL("file:///android_asset/", html, "text/html", "utf-8", null);
    } catch (Throwable t) { }
  }
}
