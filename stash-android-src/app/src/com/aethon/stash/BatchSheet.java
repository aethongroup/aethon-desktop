package com.aethon.stash;

import android.app.Dialog;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.widget.CheckBox;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;

/**
 * Two ways to queue many downloads at once: several links pasted together, and one playlist link whose
 * items are picked from a list. Both ask once what to download (best video, 720p, 480p or audio) and
 * queue every chosen item with that choice, because probing each item first would take minutes.
 */
public final class BatchSheet {
    private static Dialog open = null;

    public static void clearStale() {
        if (open != null) {
            try { open.dismiss(); } catch (Throwable t) { }
            open = null;
        }
        Engine.killPlaylist();
    }

    /** The format row a batch item asks for. */
    static Plan.Option optionFor(int preset, boolean ffmpeg) {
        Plan.Option o = new Plan.Option();
        if (preset == 3) {
            o.audio = true;
            if (ffmpeg) {
                o.tag = "MP3"; o.label = "MP3"; o.container = "mp3"; o.format = "bestaudio/best"; o.audioFormat = "mp3"; o.kbps = 192;
            } else {
                o.tag = "M4A"; o.label = "M4A"; o.container = "m4a"; o.format = "bestaudio[ext=m4a]/bestaudio"; o.audioFormat = "m4a";
            }
            return o;
        }
        String p = preset == 1 ? PlaylistLogic.P_720 : preset == 2 ? PlaylistLogic.P_480 : PlaylistLogic.P_BEST;
        o.tag = preset == 1 ? "720p" : preset == 2 ? "480p" : "best";
        o.label = o.tag;
        o.height = preset == 1 ? 720 : preset == 2 ? 480 : 0;
        o.container = "mp4";
        o.format = PlaylistLogic.videoFormat(p, ffmpeg);
        return o;
    }

    private static final class Shell {
        Dialog d;
        LinearLayout card;
        LinearLayout list;
        TextView sub;
    }

    private static Shell shell(final MainActivity a, String title) {
        FormatSheet.clearStale();
        clearStale();
        final Shell s = new Shell();
        s.d = new Dialog(a) {
            @Override public void onBackPressed() { dismiss(); }
        };
        s.d.requestWindowFeature(Window.FEATURE_NO_TITLE);
        s.d.setCancelable(true);
        s.d.setCanceledOnTouchOutside(true);
        s.d.setOnDismissListener(new android.content.DialogInterface.OnDismissListener() {
            public void onDismiss(android.content.DialogInterface di) {
                Engine.killPlaylist();
                if (open == s.d) open = null;
            }
        });
        s.card = UI.col(a);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Theme.sheetBg());
        bg.setStroke(UI.dp(1), Theme.stroke());
        bg.setCornerRadii(new float[]{UI.dp(26), UI.dp(26), UI.dp(26), UI.dp(26), 0, 0, 0, 0});
        s.card.setBackground(bg);
        int p = UI.dp(18);
        s.card.setPadding(p, UI.dp(14), p, UI.dp(20));
        LinearLayout head = UI.row(a);
        head.addView(UI.text(a, title, 17, Theme.text(), true), new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        ImageView close = UI.icon(a, R.drawable.ic_close, Theme.dim(), 18);
        close.setPadding(UI.dp(6), UI.dp(6), UI.dp(6), UI.dp(6));
        close.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) { s.d.dismiss(); }
        });
        head.addView(close);
        s.card.addView(head);
        s.sub = UI.text(a, "", 12, Theme.dim(), false);
        s.sub.setMaxLines(2);
        s.card.addView(s.sub);
        s.card.addView(UI.spacer(a, 10));
        s.list = UI.col(a);
        ScrollView sv = new ScrollView(a);
        sv.addView(s.list);
        s.card.addView(sv, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, UI.dp(300)));
        s.d.setContentView(s.card);
        Window w = s.d.getWindow();
        if (w != null) {
            w.setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
            w.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            w.setGravity(Gravity.BOTTOM);
            w.addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);
            WindowManager.LayoutParams lp = w.getAttributes();
            lp.dimAmount = 0.35f;
            w.setAttributes(lp);
        }
        s.d.show();
        open = s.d;
        return s;
    }

    /** One row of choices; tapping one selects it. sel[0] holds the chosen index. */
    private static View presets(final MainActivity a, final int[] sel) {
        final String[] names = {L10n.t("batch.best"), "720p", "480p", L10n.t("batch.audio")};
        final LinearLayout row = UI.row(a);
        final TextView[] chips = new TextView[names.length];
        for (int i = 0; i < names.length; i++) {
            final int idx = i;
            chips[i] = UI.chip(a, names[i], i == sel[0]);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
            lp.setMarginEnd(UI.dp(6));
            chips[i].setLayoutParams(lp);
            row.addView(chips[i]);
        }
        for (int i = 0; i < names.length; i++) {
            final int idx = i;
            chips[i].setOnClickListener(new View.OnClickListener() {
                public void onClick(View v) {
                    sel[0] = idx;
                    for (int k = 0; k < chips.length; k++) {
                        boolean on = k == idx;
                        chips[k].setTextColor(on ? Theme.onAccent() : Theme.text());
                        chips[k].setBackground(on ? Theme.solid(Theme.accent(), 20) : Theme.glass(20, 0.8f));
                        UI.press(chips[k]);
                    }
                }
            });
        }
        return row;
    }

    private static String hostLine(String url) {
        String h = Site.hostOf(url);
        return h.length() > 0 ? h : url;
    }

    /** Several links pasted together. */
    public static void showLinks(final MainActivity a, final List<String> urls, final FormatSheet.Done done) {
        final Shell s = shell(a, L10n.t("batch.title"));
        s.sub.setText(L10n.t("batch.links", urls.size()));
        for (int i = 0; i < urls.size(); i++) {
            LinearLayout r = UI.col(a);
            r.setPadding(UI.dp(4), UI.dp(6), UI.dp(4), UI.dp(6));
            TextView h = UI.text(a, hostLine(urls.get(i)), 13, Theme.text(), true);
            TextView u = UI.text(a, urls.get(i), 11, Theme.dim(), false);
            u.setMaxLines(1);
            u.setEllipsize(android.text.TextUtils.TruncateAt.END);
            r.addView(h);
            r.addView(u);
            s.list.addView(r);
        }
        final int[] sel = {0};
        s.card.addView(UI.spacer(a, 10));
        s.card.addView(presets(a, sel));
        s.card.addView(UI.spacer(a, 12));
        TextView go = UI.button(a, L10n.t("batch.download", urls.size()), true);
        go.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) {
                Plan.Option o = optionFor(sel[0], Engine.ffmpegAvailable());
                Store.Task last = null;
                for (int i = 0; i < urls.size(); i++) {
                    String u = urls.get(i);
                    last = FormatSheet.queue(a, u, Site.of(u), "", o, true);
                }
                s.d.dismiss();
                a.toast(L10n.t("batch.queued", urls.size()));
                if (done != null && last != null) done.onQueued(last);
            }
        });
        s.card.addView(go);
    }

    /** A playlist link: read its entries, pick, queue. */
    public static void showPlaylist(final MainActivity a, final String url, final FormatSheet.Done done) {
        final Shell s = shell(a, L10n.t("batch.playlist"));
        s.sub.setText(L10n.t("batch.reading"));
        final ProgressBar wait = new ProgressBar(a);
        wait.setIndeterminate(true);
        LinearLayout.LayoutParams wlp = UI.lpw(28, 28);
        wlp.gravity = Gravity.CENTER_HORIZONTAL;
        wait.setLayoutParams(wlp);
        s.list.addView(wait);
        final Handler h = new Handler(Looper.getMainLooper());
        final boolean[] finished = {false};
        // The spinner must not sit there for ever: after 75 s the read is cut off and the sheet says so.
        final Runnable giveUp = new Runnable() {
            public void run() {
                if (finished[0]) return;
                finished[0] = true;
                Engine.killPlaylist();
                s.list.removeAllViews();
                s.sub.setText(L10n.t("sheet.failed"));
            }
        };
        h.postDelayed(giveUp, 75000);
        new Thread(new Runnable() {
            public void run() {
                List<PlaylistLogic.Item> got = null;
                String err = "";
                try {
                    Engine.init(a);
                    got = Engine.probePlaylist(url);
                } catch (Throwable t) {
                    err = t.getMessage() == null ? t.toString() : t.getMessage();
                }
                final List<PlaylistLogic.Item> items = got;
                final String why = err;
                a.runOnUiThread(new Runnable() {
                    public void run() {
                        if (finished[0]) return;
                        finished[0] = true;
                        h.removeCallbacks(giveUp);
                        s.list.removeAllViews();
                        if (items == null || items.isEmpty()) {
                            s.sub.setText(L10n.t("sheet.failed"));
                            TextView e = UI.text(a, FormatSheet.shortErr(why), 12, Theme.danger(), false);
                            s.list.addView(e);
                            return;
                        }
                        fill(a, s, items, done);
                    }
                });
            }
        }).start();
    }

    private static void fill(final MainActivity a, final Shell s, final List<PlaylistLogic.Item> items, final FormatSheet.Done done) {
        final TextView go = UI.button(a, "", true);
        final Runnable recount = new Runnable() {
            public void run() {
                int n = PlaylistLogic.selected(items);
                s.sub.setText(L10n.t("batch.count", n, items.size()));
                go.setText(L10n.t("batch.download", n));
                go.setAlpha(n > 0 ? 1f : 0.4f);
            }
        };
        final List<CheckBox> boxes = new ArrayList<CheckBox>();
        LinearLayout tools = UI.row(a);
        TextView all = UI.chip(a, L10n.t("batch.all"), false);
        TextView none = UI.chip(a, L10n.t("batch.none"), false);
        LinearLayout.LayoutParams tp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        tp.setMarginEnd(UI.dp(8));
        all.setLayoutParams(tp);
        tools.addView(all);
        tools.addView(none);
        s.list.addView(tools);
        s.list.addView(UI.spacer(a, 6));
        for (int i = 0; i < items.size(); i++) {
            final PlaylistLogic.Item it = items.get(i);
            CheckBox cb = new CheckBox(a);
            String label = (i + 1) + ". " + (it.title.length() > 0 ? it.title : it.url);
            if (it.duration.length() > 0) label += "  (" + it.duration + ")";
            cb.setText(label);
            cb.setTextColor(Theme.text());
            cb.setTextSize(13);
            cb.setChecked(it.on);
            cb.setOnCheckedChangeListener(new android.widget.CompoundButton.OnCheckedChangeListener() {
                public void onCheckedChanged(android.widget.CompoundButton b, boolean on) {
                    it.on = on;
                    recount.run();
                }
            });
            boxes.add(cb);
            s.list.addView(cb);
        }
        all.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) { for (int i = 0; i < boxes.size(); i++) boxes.get(i).setChecked(true); }
        });
        none.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) { for (int i = 0; i < boxes.size(); i++) boxes.get(i).setChecked(false); }
        });
        final int[] sel = {0};
        s.card.addView(UI.spacer(a, 10));
        s.card.addView(presets(a, sel));
        s.card.addView(UI.spacer(a, 12));
        go.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) {
                int n = PlaylistLogic.selected(items);
                if (n == 0) return;
                Plan.Option o = optionFor(sel[0], Engine.ffmpegAvailable());
                Store.Task last = null;
                for (int i = 0; i < items.size(); i++) {
                    PlaylistLogic.Item it = items.get(i);
                    if (!it.on) continue;
                    last = FormatSheet.queue(a, it.url, Site.of(it.url), it.title, o, true);
                }
                s.d.dismiss();
                a.toast(L10n.t("batch.queued", n));
                if (done != null && last != null) done.onQueued(last);
            }
        });
        s.card.addView(go);
        recount.run();
    }
}
