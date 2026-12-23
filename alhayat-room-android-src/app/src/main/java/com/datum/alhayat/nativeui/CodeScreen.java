package com.datum.alhayat.nativeui;

import android.view.Gravity;
import android.view.View;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/* الكود: the room's own code section, which lives in the room page and stays there - the page carries
   eighteen languages and a runner, and rewriting that natively would lose the in-page ones. So it is
   opened the way the classroom is: bundled bytes, served from this phone, inside the app's own chrome.

   The way out is the important part. The page fills the screen and has no exit of its own, which is how
   3.37 MB of it became unreachable in the first place, so back closes the page and returns to the room -
   the system's back, the same one a person already presses, not only the button in the header. */
final class CodeScreen implements NativeRoot.Screen {
    private final NativeRoot root;
    private WebView web;

    CodeScreen(NativeRoot r) { this.root = r; }

    @Override public String name() { return "room-code"; }
    @Override public NativeRoot.Screen fresh() { return new CodeScreen(root); }

    /* both the header button and the hardware back land here: close the page, go back to the room, and
       never let a back press reach the activity and finish the app */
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
        LinearLayout col = new LinearLayout(r.act);
        col.setOrientation(LinearLayout.VERTICAL);
        int pad = Palette.dp(r.act, 8);
        col.setPadding(pad, pad, pad, pad);

        LinearLayout head = new LinearLayout(r.act);
        head.setOrientation(LinearLayout.HORIZONTAL);
        head.setGravity(Gravity.CENTER_VERTICAL);
        r.headTitle(head, root.t("الكود", "Code"), 22f);
        head.addView(new TextView(r.act), new LinearLayout.LayoutParams(0,
                LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        Button backBtn = new Button(r.act);
        backBtn.setText(root.t("رجوع", "Back"));
        backBtn.setAllCaps(false);
        backBtn.setTextSize(13f);
        backBtn.setTextColor(root.p.accentInk);
        backBtn.setBackground(root.p.rounded(root.p.accent, 12, r.act));
        backBtn.setStateListAnimator(null);
        backBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { back(); }
        });
        head.addView(backBtn);
        col.addView(head);
        r.headSub(col, root.t("قسم الكود بتاع الغرفة", "The room's code section"));

        web = new WebView(r.act);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        web.setWebViewClient(new WebViewClient());
        web.setBackgroundColor(r.p.ground);
        LinearLayout.LayoutParams wlp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f);
        wlp.topMargin = Palette.dp(r.act, 8);
        col.addView(web, wlp);

        web.loadUrl(r.localUrl("/app.html#/code"));
        return col;
    }
}
