package com.aethon.stash;

import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.graphics.Color;
import android.graphics.Typeface;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.EditText;
import android.view.inputmethod.InputMethodManager;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.io.File;

public class HomeScreen {
    private final MainActivity a;

    public HomeScreen(MainActivity a) { this.a = a; }

    public View build() {
        ScrollView sv = new ScrollView(a);
        sv.setFillViewport(true);
        LinearLayout c = UI.col(a);
        int pad = UI.dp(16);
        /* The bottom padding is the nav bar's own height plus a gap: at font scale 1.3 the content is taller
           than the viewport, and without this the last block sat at the fold with the line under it out of
           reach. With it, scrolling to the end leaves the last line clear above the bar. */
        c.setPadding(pad, UI.dp(10), pad, UI.dp(64 + 24));
        sv.addView(c, new ScrollView.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        LinearLayout head = UI.row(a);
        LinearLayout titleCol = UI.col(a);
        TextView t = UI.text(a, "STASH", 26, Theme.text(), true);
        t.setLetterSpacing(0.06f);
        titleCol.addView(t);
        titleCol.addView(UI.text(a, L10n.t("app.tagline"), 13, Theme.dim(), false));
        head.addView(titleCol, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        LinearLayout.LayoutParams gp = UI.lpw(40, 40);
        android.widget.ImageView gear = UI.icon(a, R.drawable.ic_sliders, Theme.dim(), 22);
        gear.setBackground(Theme.glass(20, 0.8f));
        gear.setPadding(UI.dp(9), UI.dp(9), UI.dp(9), UI.dp(9));
        gear.setLayoutParams(gp);
        UI.press(gear);
        gear.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) { a.show(4); }
        });
        head.addView(gear);
        c.addView(head);

        c.addView(UI.spacer(a, 16));

        LinearLayout card = UI.card(a);
        final EditText in = new EditText(a);
        in.setHint(L10n.t("home.paste_hint"));
        in.setHintTextColor(Theme.dim());
        in.setTextColor(Theme.text());
        in.setTextSize(15);
        in.setBackgroundColor(Color.TRANSPARENT);
        in.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        in.setSingleLine(false);
        in.setMaxLines(4);
        in.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI | InputType.TYPE_TEXT_FLAG_MULTI_LINE);
        // Who holds the cursor is the one fact the gate could not read: a focused field blinks about
        // twice a second, a window that keeps drawing is a window accessibility services refuse to dump,
        // and "could not get idle state" was all the gate could say about it. So the field says so itself,
        // in the log the gate already reads, instead of the fix being guessed from how the screen behaves.
        in.setOnFocusChangeListener(new View.OnFocusChangeListener() {
            public void onFocusChange(View v, boolean hasFocus) {
                android.util.Log.d("STASH", "url field focus=" + hasFocus);
            }
        });
        in.setPadding(0, UI.dp(4), 0, UI.dp(8));
        if (a.pendingLink != null && a.pendingLink.length() > 0) in.setText(a.pendingLink);
        a.pendingLink = null;
        // A field that takes focus by itself blinks a cursor about twice a second for as long as it
        // holds it, and a window that never stops drawing is a window accessibility services cannot
        // read: on 10 Dec the gate measured the frame counter holding still at every screen except
        // the ones taken after text was typed, where it never settled in 6 s. So the field does not
        // ask for focus on its own; a tap gives it focus, and a tap is when the cursor is wanted.
        in.setFocusable(false);
        in.setFocusableInTouchMode(false);
        in.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) {
                in.setFocusable(true);
                in.setFocusableInTouchMode(true);
                in.requestFocus();
                InputMethodManager imm = (InputMethodManager) a.getSystemService(Context.INPUT_METHOD_SERVICE);
                if (imm != null) imm.showSoftInput(in, InputMethodManager.SHOW_IMPLICIT);
            }
        });
        card.addView(in);
        LinearLayout btns = UI.row(a);
        TextView paste = UI.button(a, L10n.t("home.paste"), false);
        LinearLayout.LayoutParams bp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        bp.setMarginEnd(UI.dp(8));
        paste.setLayoutParams(bp);
        final TextView go = UI.button(a, L10n.t("home.fetch"), true);
        go.setLayoutParams(new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1.2f));
        paste.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) {
                ClipboardManager cm = (ClipboardManager) a.getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm != null && cm.hasPrimaryClip()) {
                    ClipData cd = cm.getPrimaryClip();
                    if (cd != null && cd.getItemCount() > 0) {
                        CharSequence txt = cd.getItemAt(0).coerceToText(a);
                        java.util.List<String> all = Site.extractAll(String.valueOf(txt));
                        StringBuilder joined = new StringBuilder();
                        for (int i = 0; i < all.size(); i++) { if (i > 0) joined.append('\n'); joined.append(all.get(i)); }
                        in.setText(joined.length() > 0 ? joined.toString() : String.valueOf(txt));
                    }
                }
            }
        });
        go.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) {
                java.util.List<String> urls = Site.extractAll(in.getText().toString());
                if (urls.isEmpty()) { a.toast(L10n.t("err_link")); return; }
                a.openLinks(urls);
            }
        });
        btns.addView(paste);
        btns.addView(go);
        card.addView(btns);
        c.addView(card);
        c.addView(UI.spacer(a, 6));
        c.addView(UI.text(a, L10n.t("home.multi_tip"), 11, Theme.dim(), false));

        c.addView(UI.spacer(a, 14));
        Flow sites = new Flow(a);
        String[] names = {"YouTube", "TikTok", "Instagram", "Facebook", "Smule"};
        for (int i = 0; i < names.length; i++) {
            TextView chip = UI.text(a, names[i], 12, Theme.dim(), false);
            chip.setBackground(Theme.glass(14, 0.7f));
            chip.setPadding(UI.dp(10), UI.dp(6), UI.dp(10), UI.dp(6));
            chip.setLayoutParams(new ViewGroup.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
            sites.addView(chip);
        }
        /* These five wrap instead of scrolling sideways: at font scale 1.3 the old row was wider than its
           viewport and the last chip ended on the edge, half its width gone, with nothing saying it scrolled.
           A set of five names reads better on two lines than cut in half. See Flow.java. */
        c.addView(sites);

        c.addView(UI.spacer(a, 14));
        LinearLayout status = UI.row(a);
        View dot = new View(a);
        dot.setBackground(Theme.solid(Engine.ready() ? Theme.accent() : Theme.warn(), 6));
        dot.setLayoutParams(UI.lpw(8, 8));
        status.addView(dot);
        status.addView(UI.hspacer(a, 8));
        String st;
        if (Engine.ready()) st = L10n.t("home.engine_ready", Engine.version());
        else if (Engine.error().length() > 0) st = L10n.t("home.engine_failed") + " " + Engine.error();
        else st = L10n.t("home.engine_starting");
        if (!Engine.ready() && Engine.error().length() > 0) {
            status.setOnClickListener(new View.OnClickListener() {
                public void onClick(View v) { a.retryEngine(); }
            });
        }
        TextView stv = UI.text(a, st, 12, Theme.dim(), false);
        stv.setMaxLines(2);
        status.addView(stv);
        c.addView(status);

        if (!Library.inPublic(a)) {
            c.addView(UI.spacer(a, 14));
            LinearLayout warn = UI.card(a);
            warn.addView(UI.text(a, L10n.t("home.allow_files"), 14, Theme.text(), true));
            TextView sub = UI.text(a, L10n.t("home.allow_files_sub"), 12, Theme.dim(), false);
            warn.addView(sub);
            warn.addView(UI.spacer(a, 8));
            TextView b = UI.button(a, L10n.t("st.allow"), true);
            b.setOnClickListener(new View.OnClickListener() {
                public void onClick(View v) { SettingsScreen.requestAllFiles(a); }
            });
            warn.addView(b);
            c.addView(warn);
        }

        c.addView(UI.spacer(a, 18));
        LinearLayout rl = UI.row(a);
        rl.addView(UI.text(a, L10n.t("home.recent"), 15, Theme.text(), true), new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        TextView all = UI.text(a, L10n.t("nav.library"), 12, Theme.accent(), false);
        all.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) { a.show(2); }
        });
        rl.addView(all);
        c.addView(rl);
        c.addView(UI.spacer(a, 8));

        int shown = 0;
        for (int i = 0; i < Store.tasks.size() && shown < 5; i++) {
            final Store.Task task = Store.tasks.get(i);
            if (task.state != Store.DONE) continue;
            shown++;
            LinearLayout row = UI.row(a);
            row.setBackground(Theme.glass(16, 0.8f));
            row.setPadding(UI.dp(12), UI.dp(12), UI.dp(12), UI.dp(12));
            LinearLayout.LayoutParams rp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            rp.bottomMargin = UI.dp(8);
            row.setLayoutParams(rp);
            android.widget.ImageView ic = UI.icon(a, Library.isVideo(new File(task.path)) ? R.drawable.ic_video : R.drawable.ic_music, Theme.accent(), 20);
            row.addView(ic);
            row.addView(UI.hspacer(a, 10));
            LinearLayout col = UI.col(a);
            TextView nm = UI.text(a, task.base, 13, Theme.text(), false);
            nm.setMaxLines(1);
            nm.setEllipsize(android.text.TextUtils.TruncateAt.END);
            col.addView(nm);
            col.addView(UI.text(a, task.tag + " · " + Fmt.bytes(task.total), 11, Theme.dim(), false));
            row.addView(col, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
            row.setOnClickListener(new View.OnClickListener() {
                public void onClick(View v) { openTask(task); }
            });
            c.addView(row);
        }
        if (shown == 0) {
            c.addView(UI.text(a, L10n.t("home.recent_empty"), 13, Theme.dim(), false));
        }
        return sv;
    }

    private void openTask(Store.Task t) {
        if (t.path == null || t.path.length() == 0) return;
        File f = new File(t.path);
        if (!f.exists()) return;
        MainActivity.startPlayer(a, f);
    }
}
