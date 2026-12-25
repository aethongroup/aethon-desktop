package com.datum.alhayat.nativeui;

import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebChromeClient;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONTokener;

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
        /* «لما ادوس على حاجة اقدر انسخ اي كود» - his words on 2026-12-23, and on this screen the code lives inside a
           WebView, so the control that copies it has to be native and has to prove itself. This button asks the page
           for the ACTIVE FILE's bytes, writes them with the same ClipboardManager the JS bridge uses, then reads the
           clipboard back through that same manager and logs what it got - so a device run can tap this control and
           see the clipboard's contents rather than a toast that says it probably worked. */
        Button copyBtn = new Button(r.act);
        copyBtn.setText(root.t("نسخ", "Copy"));
        copyBtn.setAllCaps(false);
        copyBtn.setTextSize(13f);
        copyBtn.setTextColor(root.p.accentInk);
        copyBtn.setBackground(root.p.rounded(root.p.accent, 12, r.act));
        copyBtn.setStateListAnimator(null);
        LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        clp.setMarginEnd(Palette.dp(r.act, 8));
        head.addView(copyBtn, clp);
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
        web.setWebViewClient(new WebViewClient());
        /* THE PAGE'S OWN WORDS, IN THE LOG BESIDE THE FRAME. A frame can only show what the page drew; when the
           page decides it has no session, why it decided that is in its console - a parse that threw, a fetch the
           WebView refused, an exception during boot. Measured 2026-12-25: the storage was written and read back
           correctly by the document that wrote it, and the page still drew its door, with nothing in the log to
           say why. */
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onConsoleMessage(android.webkit.ConsoleMessage m) {
                Log.i("AlHayatRoomPage", m.messageLevel() + " " + m.message() + " @" + m.lineNumber());
                return true;
            }
        });
        web.setBackgroundColor(r.p.ground);
        LinearLayout.LayoutParams wlp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f);
        wlp.topMargin = Palette.dp(r.act, 8);
        col.addView(web, wlp);

        copyBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { copyActiveFile(r); }
        });

        /* THE BOOTSTRAP FIRST, THEN THE PAGE. The page's own session is written by the app's server on the
           same origin, so the code section opens on the account the student is already signed in with. */
        String to = "/app.html%23/code";
        String room;
        try { room = java.net.URLEncoder.encode(r.base == null ? "" : r.base, "UTF-8"); }
        catch (Exception e) { room = ""; }
        web.loadUrl(r.localUrl("/__session?to=" + to + "&room=" + room));
        return col;
    }

    /* THE COPY IS PROVED BY READING IT BACK, NOT BY ASSERTING IT. The page is asked for the active file's text, the
       text goes to the clipboard through ClipboardManager, and the clipboard is then read through the same manager and
       compared with what was written. The result goes to logcat as one line a device run can assert on:
           copy-verify: wrote=<chars> read=<chars> same=true|false
       A shell that only shows a toast cannot be checked by anything, and this is the control the owner asked for. */
    private void copyActiveFile(final NativeRoot r) {
        if (web == null) return;
        web.evaluateJavascript(
                "(function(){try{var s=window.WS&&WS.state?WS.state():null;if(!s||!s.active)return '';"
              + "var n=null;for(var i=0;i<(s.nodes||[]).length;i++){if(s.nodes[i].p===s.active)n=s.nodes[i];}"
              + "return n&&n.t?n.t:'';}catch(e){return '';}})()",
                new android.webkit.ValueCallback<String>() {
                    @Override public void onReceiveValue(String value) {
                        String text = "";
                        try {
                            Object o = new JSONTokener(value == null ? "null" : value).nextValue();
                            if (o instanceof String) text = (String) o;
                        } catch (Exception e) { Log.w("AlHayat", "copy: unquote " + e); }
                        if (text.isEmpty()) {
                            Log.i("AlHayat", "copy-verify: wrote=0 read=0 same=false (no file open)");
                            Toast.makeText(r.act, root.t("مفيش ملف مفتوح", "No file is open"), Toast.LENGTH_SHORT).show();
                            return;
                        }
                        ClipboardManager cm = (ClipboardManager) r.act.getSystemService(Context.CLIPBOARD_SERVICE);
                        if (cm == null) { Log.i("AlHayat", "copy-verify: wrote=" + text.length() + " read=0 same=false (no clipboard)"); return; }
                        try { cm.setPrimaryClip(ClipData.newPlainText("Al-Hayat", text)); }
                        catch (Exception e) { Log.w("AlHayat", "copy: set " + e); }
                        String back = "";
                        try {
                            ClipData clip = cm.getPrimaryClip();
                            if (clip != null && clip.getItemCount() > 0) back = String.valueOf(clip.getItemAt(0).coerceToText(r.act));
                        } catch (Exception e) { Log.w("AlHayat", "copy: read back " + e); }
                        boolean same = back.equals(text);
                        Log.i("AlHayat", "copy-verify: wrote=" + text.length() + " read=" + back.length() + " same=" + same);
                        Toast.makeText(r.act, same ? root.t("اتنسخ", "Copied") : root.t("مش اتنسخ", "Copy failed"),
                                Toast.LENGTH_SHORT).show();
                    }
                });
    }
}
