package com.datum.alhayat.nativeui;

import android.util.Log;
import android.view.View;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebChromeClient;
import android.webkit.WebViewClient;
import android.webkit.PermissionRequest;

/* المكالمة: the room's voice and its screen share, on the phone, in the room service the page already uses.
   Measured 2026-12-25: the owner named the mic and the screen recording as unsolved, and the phone's room is a native
   screen that has neither. The page's room has both - getUserMedia, getDisplayMedia and /signal on the same room
   service - so this screen is that page, in a WebView, on the session the app already holds.

   WHICH CONTROL STARTED IT IS CARRIED IN THE URL, not pressed for the student: /app.html?mic=1#/room asks the page for
   the microphone on the way in, ?share=1 asks for the screen.

   THE WEBVIEW'S YES IS NOT THE SYSTEM'S YES. A page inside a WebView can be told "granted" and still capture nothing,
   because RECORD_AUDIO is the app's permission and the WebView cannot ask the system for it. So the app asks the system
   for the microphone when this screen opens, and answers the page once the page asks.

   The way out is the system's back, and it closes the page rather than leaving a live capture running behind it. */
final class CallScreen implements NativeRoot.Screen {
    private static final int ASK_AUDIO = 4101;
    private final NativeRoot root;
    private final String start;
    private WebView web;

    CallScreen(NativeRoot r, String start) { this.root = r; this.start = start == null ? "" : start; }

    @Override public String name() { return "room-call"; }
    @Override public NativeRoot.Screen fresh() { return new CallScreen(root, start); }

    @Override public boolean back() {
        if (web != null) {
            try {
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
        try {
            if (r.act.checkSelfPermission(android.Manifest.permission.RECORD_AUDIO)
                    != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                r.act.requestPermissions(new String[]{ android.Manifest.permission.RECORD_AUDIO }, ASK_AUDIO);
            }
        } catch (Throwable t) { Log.w("AlHayatRoomPage", "mic permission: " + t); }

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
            @Override public void onPermissionRequest(final PermissionRequest request) {
                try {
                    String[] res = request.getResources();
                    java.util.List<String> grant = new java.util.ArrayList<String>();
                    for (String x : res) {
                        if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(x)) grant.add(x);
                        else if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(x)) grant.add(x);
                    }
                    if (grant.isEmpty()) { request.deny(); return; }
                    request.grant(grant.toArray(new String[0]));
                } catch (Throwable t) {
                    try { request.deny(); } catch (Throwable ignored) { }
                }
            }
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
