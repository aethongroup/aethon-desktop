package com.datum.alhayat.nativeui;

import android.webkit.JavascriptInterface;

/* THE SESSION THE APP HOLDS, READ BY THE PAGE IT DRAWS.
   A student signs in on the app's own screen, so the bundled page's storage has never held a session for them and
   every page inside the app drew its own door - measured 2026-12-25, where the code section asked a signed-in
   student for a name and a PIN. This is a reader, not a writer: the page adopts the values through its own store,
   and the page's own identity check still decides whether the session is good. */
final class NativeSession {
    private final NativeRoot r;
    NativeSession(NativeRoot r) { this.r = r; }

    @JavascriptInterface public String token() { String t = r.token(); return t == null ? "" : t; }
    @JavascriptInterface public String name() { String n = r.name(); return n == null ? "" : n; }
    @JavascriptInterface public String room() { return r.base == null ? "" : r.base; }
}
