package com.datum.alhayat.nativeui;

import android.util.Log;
import android.view.View;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebChromeClient;
import android.webkit.WebViewClient;

/* المكالمة: the room's voice and its screen share, on the phone, in the room service the page already uses.
   Measured 2026-12-25: the owner named the mic and the screen recording as unsolved, and the phone's room is a native
   screen that has neither. The page's room has both - getUserMedia, getDisplayMedia and /signal on the same room
   service - so this screen is that page, in a WebView, on the session the app already holds. Nothing here re-implements
   a call: it puts the page's own room on the glass, which is what makes a student on the phone and a student on the web
   the same room rather than two rooms that look alike.

   WHICH CONTROL STARTED IT IS CARRIED IN THE URL, not pressed for the student: /app.html?mic=1#/room asks the page for
   the microphone on the way in, ?share=1 asks for the screen. The page presses its own control once it is up, so the
   permission prompt is the page's own and the refusal is the page's own words.

   The way out is the system's back, and it closes the page rather than leaving a live capture running behind it. */
final class CallScreen implements NativeRoot.Screen {
    private final NativeRoot root;
    private final String start;          // "mic", "share" or ""
    private WebView web;

    CallScreen(NativeRoot r, String start) { this.root = r; this.start = start == null ? "" : start; }

    @Override public String name() { return "room-call"; }
    @Override public NativeRoot.Screen fresh() { return new CallScreen(root, start); }

    @Override public boolean back() {
        if (web != null) {
            try {
                /* a capture left running behind a closed page is a microphone nobody can see is on */
                web.evaluateJavascript("(function(){try{document.querySelectorAll('audio,video').forEach(function(m){try{m.pause();m.srcObject=null;}catch(e){}});}catch(e){}})()", null);
                web.stopLoading();
                web.destroy();
            } catch (Throwable ignored) { }
            web = null;
        }
        root.go(new RoomScreen(root));
        return true;
    }

    @Override public View build(final NativeRoot r) {
        web = new WebView(r.act);
        web.setImportantForAccessibility(android.view.View.IMPORTANT_FOR_ACCESSIBILITY_YES);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        web.addJavascriptInterface(new NativeSession(r), "AlHayatNative");
        web.setWebViewClient(new WebViewClient());
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onConsoleMessage(android.webkit.ConsoleMessage m) {
                Log.i("AlHayatRoomPage", m.messageLevel() + " " + m.message() + " @" + m.lineNumber());
                return true;
            }
        });
        web.setBackgroundColor(r.p.ground);
        String q = start.isEmpty() ? "" : ("?" + start + "=1");
        web.loadUrl(r.localUrl("/app.html" + q + "#/room"));
        return web;
    }
}
