package com.datum.alhayat.nativeui;

import android.util.Log;
import android.view.View;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebChromeClient;
import android.webkit.WebViewClient;

/* الكود: the room's own code section, which lives in the room page and stays there - the page carries
   eighteen languages and a runner, and rewriting that natively would lose the in-page ones.

   IT IS THE PAGE, FULL SCREEN. Measured 2026-12-25: the owner looked at the section and said it was not in
   the app's own design and to put it back the way it was - the الكود header with نسخ and رجوع above it was
   ours, laid over his page, and it is gone. What is here is a WebView and nothing else: the page draws its
   own header, its own controls and its own way around, and the app adds no row above it.

   The one thing kept is invisible: the app's session is on the page's window before the document loads, so
   the section opens on the account the student is already signed in with instead of drawing its own door.
   That is not a design decision and nothing on the glass changes when it works.

   The way out is still the system's back, which closes the page and returns to the room - a person pressing
   the button they already press, and it never falls through to the activity and finishes the app. */
final class CodeScreen implements NativeRoot.Screen {
    private final NativeRoot root;
    private WebView web;

    CodeScreen(NativeRoot r) { this.root = r; }

    @Override public String name() { return "room-code"; }
    @Override public NativeRoot.Screen fresh() { return new CodeScreen(root); }

    /* the hardware back lands here: close the page, go back to the room, and never let a back press reach
       the activity and finish the app */
    @Override public boolean back() {
        if (web != null) {
            try {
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

        /* THE PAGE'S OWN NODES, ASKED FOR. A WebView exposes its page to the accessibility tree only when it is
           asked to; on the default the dump of this app carries one WebView node and no text at all (measured
           2026-12-23 on CORTEX, run 51389705804: six nodes, every one of them shell), so uiautomator cannot find
           a control on the glass and a screen reader has the same empty page. This is the one setting behind both,
           and it is the app's, not the gate's. */
        web.setImportantForAccessibility(android.view.View.IMPORTANT_FOR_ACCESSIBILITY_YES);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        /* THE SESSION THE APP HOLDS, ON THE PAGE'S OWN WINDOW. Registered before the document loads, so the page
           finds it on its first line; no storage is written from here and nothing depends on which document
           finished first. The page keeps its own identity check - this only makes the app's session visible. */
        web.addJavascriptInterface(new NativeSession(r), "AlHayatNative");
        web.setWebViewClient(new WebViewClient());
        /* THE PAGE'S OWN WORDS, IN THE LOG BESIDE THE FRAME. A frame can only show what the page drew; when the
           page decides it has no session, why it decided that is in its console - a parse that threw, a fetch the
           WebView refused, an exception during boot. */
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onConsoleMessage(android.webkit.ConsoleMessage m) {
                Log.i("AlHayatRoomPage", m.messageLevel() + " " + m.message() + " @" + m.lineNumber());
                return true;
            }
        });
        web.setBackgroundColor(r.p.ground);
        web.loadUrl(r.localUrl("/app.html#/code"));
        return web;
    }
}
