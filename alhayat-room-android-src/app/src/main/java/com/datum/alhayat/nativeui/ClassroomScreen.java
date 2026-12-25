package com.datum.alhayat.nativeui;

import android.view.Gravity;
import android.view.View;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/* The classroom: the engine the students already know, bundled in the APK and served from this phone,
   inside the app's own chrome. Nothing is opened from the live page - the bytes are in the APK - and
   the header, the back button and the frame are the shell's, not the page's.

   The lessons are Arabic, and that is not a defect to be patched over: the header says so in whichever
   language the shell is in, so a shell in English with Arabic lessons reads as deliberate. No key is
   written into the engine's storage, because the engine reads none - checked against the live page,
   which has no ah.lang and no language switch at all. */
final class ClassroomScreen implements NativeRoot.Screen {
    private final NativeRoot root;
    private WebView web;

    ClassroomScreen(NativeRoot r) { this.root = r; }

    @Override public String name() { return "classroom"; }
    @Override public NativeRoot.Screen fresh() { return new ClassroomScreen(root); }

    @Override public boolean back() {
        if (web != null && web.canGoBack()) { web.goBack(); return true; }
        root.go(new RoomsScreen(root));
        return true;
    }

    @Override public View build(final NativeRoot r) {
        LinearLayout col = new LinearLayout(r.act);
        col.setOrientation(LinearLayout.VERTICAL);
        int pad = Palette.dp(r.act, 8);
        col.setPadding(pad, pad, pad, pad);

        LinearLayout head = new LinearLayout(r.act);
        head.setOrientation(LinearLayout.HORIZONTAL);
        head.setGravity(Gravity.CENTER_VERTICAL);
        /* the classroom keeps its own name: الفصول is the label on the way in from the rooms screen,
           and renaming the product inside its own screen would read as a replacement. */
        r.headTitle(head, root.t("الدروس","Lessons"), 22f);
        TextView gap = new TextView(r.act);
        LinearLayout.LayoutParams glp = new LinearLayout.LayoutParams(0,
                LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        head.addView(gap, glp);
        Button backBtn = new Button(r.act);
        backBtn.setText(root.t("رجوع","Back"));
        backBtn.setAllCaps(false);
        backBtn.setTextSize(13f);
        backBtn.setTextColor(r.p.accentInk);
        backBtn.setBackground(r.p.rounded(r.p.accent, 12, r.act));
        backBtn.setStateListAnimator(null);
        backBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { back(); }
        });
        head.addView(backBtn);
        col.addView(head);

        /* The shell is bilingual; the lessons are Arabic, because that is what they are and what the
           students read. Saying so in the header is the difference between deliberate and broken. */
        r.headSub(col, root.t("المحتوى بالعربي","The lessons are in Arabic"));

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
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        /* THE SESSION THE APP HOLDS, ON THE PAGE'S OWN WINDOW. Registered before the document loads, so the page
           finds it on its first line; no storage is written from here and nothing depends on which document
           finished first. The page keeps its own identity check - this only makes the app's session visible. */
        web.addJavascriptInterface(new NativeSession(r), "AlHayatNative");
        web.setWebViewClient(new WebViewClient());
        web.setBackgroundColor(r.p.ground);
        LinearLayout.LayoutParams wlp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f);
        wlp.topMargin = Palette.dp(r.act, 8);
        col.addView(web, wlp);

        web.loadUrl(r.localUrl("/classroom.html"));
        return col;
    }
}
