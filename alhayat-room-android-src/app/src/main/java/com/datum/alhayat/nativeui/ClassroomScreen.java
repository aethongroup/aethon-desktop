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

   The shell's language and theme are handed to the engine through the storage keys it reads, so one
   switch drives both. The engine is reloaded after the handshake because it reads those keys once, at
   start. */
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
        r.title(head, root.t("الدروس","Lessons"), 22f, true);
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

        web = new WebView(r.act);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        web.setWebViewClient(new WebViewClient());
        web.setBackgroundColor(r.p.ground);
        LinearLayout.LayoutParams wlp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f);
        wlp.topMargin = Palette.dp(r.act, 8);
        col.addView(web, wlp);

        handshake();
        web.loadUrl(r.localUrl("/classroom.html"));
        return col;
    }

    /* The shell's two choices, written where the engine looks for them. The keys are the ones the
       pages already use, and they are JSON: a plain string is ignored by the reader. */
    private void handshake() {
        final String js =
                "try{"
                + "localStorage.setItem('ah.lang', JSON.stringify(" + q(root.lang()) + "));"
                + "localStorage.setItem('ah.theme', JSON.stringify(" + q(root.dark() ? "dark" : "light") + "));"
                + "localStorage.setItem('ah.dir', JSON.stringify(" + q("ar".equals(root.lang()) ? "rtl" : "ltr") + "));"
                + "window.__ahShell={lang:" + q(root.lang()) + ",theme:" + q(root.dark() ? "dark" : "light") + "};"
                + "}catch(e){}";
        web.post(new Runnable() {
            @Override public void run() { web.evaluateJavascript(js, null); }
        });
    }

    private static String q(String s) { return "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"") + "\""; }
}
