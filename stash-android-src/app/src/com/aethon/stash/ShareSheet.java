package com.aethon.stash;

import android.app.Dialog;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.text.TextUtils;
import android.util.Log;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;

import com.yausername.youtubedl_android.mapper.VideoInfo;

import java.util.ArrayList;
import java.util.List;

/**
 * The sheet a share opens: a compact card at the bottom over whatever he was in.
 *
 * What it shows, in this order: what it found (source, then title), the qualities as chips with the
 * chosen one marked, the size of the chosen one, and one button that downloads it. Cancel is the
 * handle - swipe down - or a plain word. There is no second big button and nothing to confirm twice.
 *
 * Several links are the same card with a list inside it: the list scrolls and the card stops at the
 * height SheetMetrics allows instead of growing into a page.
 */
public final class ShareSheet {
    public interface Done { void onQueued(Store.Task t); }

    private static Dialog open = null;

    /** A sheet left over from an earlier screen must not sit under a new one. */
    public static void clearStale() {
        if (open != null) {
            Log.d("STASH", "share sheet: dropping the one left behind");
            try { open.dismiss(); } catch (Throwable t) { }
            open = null;
        }
    }

    public static void show(final MainActivity a, final List<String> urls, final Done done) {
        clearStale();
        if (urls == null || urls.isEmpty()) {
            a.toast(L10n.t("share.nolink"));
            return;
        }
        final boolean many = urls.size() > 1;
        Log.d("STASH", "share sheet: " + urls.size() + " link(s)");
        final Dialog d = new Dialog(a) {
            @Override public void onBackPressed() { dismiss(); }
        };
        d.requestWindowFeature(Window.FEATURE_NO_TITLE);
        d.setCancelable(true);
        d.setCanceledOnTouchOutside(true);
        d.setOnDismissListener(new android.content.DialogInterface.OnDismissListener() {
            public void onDismiss(android.content.DialogInterface di) {
                if (open == d) open = null;
            }
        });

        final int screenH = a.getResources().getConfiguration().screenHeightDp;
        // A single link gets two rows of chips whatever it offers, so the card cannot change height
        // with the language or with how many formats the site happens to serve.
        final int rows = many ? urls.size() : 2;

        final LinearLayout card = UI.col(a);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Theme.sheetBg());
        bg.setStroke(UI.dp(1), Theme.stroke());
        bg.setCornerRadii(new float[]{UI.dp(24), UI.dp(24), UI.dp(24), UI.dp(24), 0, 0, 0, 0});
        card.setBackground(bg);
        final int pad = UI.dp(18);
        card.setPadding(pad, UI.dp(8), pad, UI.dp(14));

        // The handle is the cancel gesture: drag it down and the card goes.
        final View handle = new View(a);
        GradientDrawable hb = new GradientDrawable();
        hb.setColor(Theme.stroke());
        hb.setCornerRadius(UI.dp(2));
        handle.setBackground(hb);
        LinearLayout.LayoutParams hlp = new LinearLayout.LayoutParams(UI.dp(38), UI.dp(4));
        hlp.gravity = Gravity.CENTER_HORIZONTAL;
        hlp.topMargin = UI.dp(2);
        hlp.bottomMargin = UI.dp(10);
        card.addView(handle, hlp);
        handle.setOnTouchListener(new View.OnTouchListener() {
            float startY = 0f;
            public boolean onTouch(View v, MotionEvent e) {
                if (e.getAction() == MotionEvent.ACTION_DOWN) { startY = e.getRawY(); return true; }
                if (e.getAction() == MotionEvent.ACTION_UP) {
                    if (e.getRawY() - startY > UI.dp(48)) {
                        Log.d("STASH", "share sheet: swiped down on the handle");
                        d.dismiss();
                    }
                    return true;
                }
                return true;
            }
        });

        final String first = urls.get(0);
        final String site = Site.of(first);
        final String siteName = Site.name(site);

        // 1. what it found: the source, then the title, one line each.
        TextView src = UI.text(a, siteName.length() > 0 ? siteName : L10n.t("sheet.title"), 11, Theme.dim(), true);
        card.addView(src);
        final TextView ttl = UI.text(a, many ? L10n.t("batch.links", Integer.valueOf(urls.size())) : L10n.t("sheet.loading"),
                16, Theme.text(), true);
        ttl.setMaxLines(1);
        ttl.setEllipsize(TextUtils.TruncateAt.END);
        LinearLayout.LayoutParams tlp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT);
        tlp.topMargin = UI.dp(3);
        card.addView(ttl, tlp);

        // 2. the body: chips for one link, rows for several.
        final LinearLayout body = UI.col(a);
        ScrollView sv = new ScrollView(a);
        sv.setVerticalScrollBarEnabled(false);
        sv.addView(body, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT));
        LinearLayout.LayoutParams slp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,
                UI.dp(SheetMetrics.listHeightDp(screenH, rows)));
        slp.topMargin = UI.dp(12);
        card.addView(sv, slp);
        // Swipe down from the body too, not only from the handle. The listener watches and returns
        // false, so the list still scrolls; the card only goes when the list was already at its top
        // and the finger moved down without the list moving with it.
        sv.setOnTouchListener(new View.OnTouchListener() {
            float startY = 0f;
            int startScroll = 0;
            public boolean onTouch(View v, MotionEvent e) {
                if (e.getAction() == MotionEvent.ACTION_DOWN) {
                    startY = e.getRawY();
                    startScroll = sv.getScrollY();
                    return false;
                }
                if (e.getAction() == MotionEvent.ACTION_UP) {
                    boolean still = sv.getScrollY() == startScroll;
                    if (startScroll == 0 && still && e.getRawY() - startY > UI.dp(64)) {
                        Log.d("STASH", "share sheet: swiped down on the body");
                        d.dismiss();
                    }
                }
                return false;
            }
        });

        // 3. the size of the chosen quality, and 4. one button.
        final TextView sizeLine = UI.text(a, "", 11, Theme.dim(), false);
        LinearLayout.LayoutParams zlp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT);
        zlp.topMargin = UI.dp(10);
        card.addView(sizeLine, zlp);
        final TextView go = UI.button(a, L10n.t("sheet.loading"), true);
        // A fixed height clips the label as soon as the system font scale is raised. The button keeps
        // a floor and grows with its own text instead.
        go.setMinHeight(UI.dp(50));
        go.setGravity(Gravity.CENTER);
        go.setPadding(UI.dp(16), UI.dp(12), UI.dp(16), UI.dp(12));
        LinearLayout.LayoutParams glp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT);
        glp.topMargin = UI.dp(10);
        card.addView(go, glp);
        TextView cancel = UI.text(a, L10n.t("sheet.cancel"), 12, Theme.dim(), false);
        cancel.setGravity(Gravity.CENTER);
        cancel.setPadding(0, UI.dp(12), 0, 0);
        cancel.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) { d.dismiss(); }
        });
        card.addView(cancel);

        d.setContentView(card);
        Window w = d.getWindow();
        if (w != null) {
            w.setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
            w.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            w.setGravity(Gravity.BOTTOM);
            w.addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);
            WindowManager.LayoutParams lp = w.getAttributes();
            // A scrim, not a takeover: the app behind stays visible above the card.
            lp.dimAmount = 0.32f;
            w.setAttributes(lp);
        }
        d.show();
        open = d;

        if (many) {
            fillMany(a, body, urls, ttl, sizeLine, go, d, done);
        } else {
            fillOne(a, body, first, site, ttl, sizeLine, go, d, done);
        }
    }

    /** One link: chips for the qualities it actually offers, the chosen one marked. */
    private static void fillOne(final MainActivity a, final LinearLayout body, final String url, final String site,
                                final TextView ttl, final TextView sizeLine, final TextView go,
                                final Dialog d, final Done done) {
        final ProgressBar wait = new ProgressBar(a);
        wait.setIndeterminate(true);
        LinearLayout.LayoutParams wlp = UI.lpw(26, 26);
        wlp.gravity = Gravity.CENTER_HORIZONTAL;
        body.addView(wait, wlp);

        new Thread(new Runnable() {
            public void run() {
                String title = "";
                final List<Plan.Option> opts = new ArrayList<Plan.Option>();
                String err = null;
                try {
                    Engine.init(a);
                    if (!Engine.ready()) throw new Exception(L10n.t("err_engine") + " " + Engine.error());
                    VideoInfo info = Engine.probe(url);
                    title = info == null || info.getTitle() == null ? "" : info.getTitle();
                    opts.addAll(Plan.options(info));
                } catch (Throwable t) {
                    err = t.getMessage() == null ? t.toString() : t.getMessage();
                }
                final String fTitle = title;
                final String fErr = err;
                a.runOnUiThread(new Runnable() {
                    public void run() {
                        body.removeAllViews();
                        ttl.setText(fTitle.length() > 0 ? fTitle : url);
                        if (fErr != null) {
                            sizeLine.setText(FormatSheet.shortErr(fErr));
                            go.setEnabled(false);
                            go.setAlpha(0.5f);
                            return;
                        }
                        if (opts.isEmpty()) {
                            sizeLine.setText(L10n.t("sheet.failed"));
                            go.setEnabled(false);
                            go.setAlpha(0.5f);
                            return;
                        }
                        final int[] chosen = {0};
                        final List<TextView> chips = new ArrayList<TextView>();
                        LinearLayout wrap = UI.col(a);
                        LinearLayout line = null;
                        for (int i = 0; i < opts.size(); i++) {
                            if (i % 3 == 0) {
                                line = UI.row(a);
                                LinearLayout.LayoutParams rlp = new LinearLayout.LayoutParams(
                                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                                if (i > 0) rlp.topMargin = UI.dp(8);
                                wrap.addView(line, rlp);
                            }
                            final int idx = i;
                            final Plan.Option o = opts.get(i);
                            final TextView chip = UI.text(a, o.label, 12, Theme.text(), true);
                            chip.setPadding(UI.dp(14), UI.dp(9), UI.dp(14), UI.dp(9));
                            LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(
                                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                            clp.setMarginEnd(UI.dp(8));
                            line.addView(chip, clp);
                            chips.add(chip);
                            chip.setOnClickListener(new View.OnClickListener() {
                                public void onClick(View v) {
                                    chosen[0] = idx;
                                    for (int k = 0; k < chips.size(); k++) paint(chips.get(k), k == idx);
                                    sizeLine.setText(sizeOf(o));
                                    go.setText(o.label);
                                }
                            });
                            paint(chip, i == 0);
                        }
                        body.addView(wrap);
                        sizeLine.setText(sizeOf(opts.get(0)));
                        go.setText(opts.get(0).label);
                        go.setOnClickListener(new View.OnClickListener() {
                            public void onClick(View v) {
                                Plan.Option o = opts.get(chosen[0]);
                                Log.d("STASH", "share sheet: download " + o.tag + " fmt=" + o.format);
                                Store.Task t = FormatSheet.queue(a, url, site, fTitle, o);
                                d.dismiss();
                                if (done != null) done.onQueued(t);
                            }
                        });
                    }
                });
            }
        }).start();
    }

    /** Several links: the same card, the list scrolling inside it. */
    private static void fillMany(final MainActivity a, final LinearLayout body, final List<String> urls,
                                 final TextView ttl, final TextView sizeLine, final TextView go,
                                 final Dialog d, final Done done) {
        final boolean[] picked = new boolean[urls.size()];
        final List<TextView> marks = new ArrayList<TextView>();
        for (int i = 0; i < urls.size(); i++) {
            picked[i] = true;
            final int idx = i;
            final String url = urls.get(i);
            LinearLayout r = UI.row(a);
            r.setBackground(Theme.glass(14, 0.9f));
            r.setPadding(UI.dp(12), UI.dp(11), UI.dp(12), UI.dp(11));
            LinearLayout.LayoutParams rlp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT);
            if (i > 0) rlp.topMargin = UI.dp(8);
            body.addView(r, rlp);

            String name = Site.name(Site.of(url));
            LinearLayout col = UI.col(a);
            TextView a1 = UI.text(a, name.length() > 0 ? name : url, 13, Theme.text(), true);
            a1.setMaxLines(1);
            a1.setEllipsize(TextUtils.TruncateAt.END);
            TextView a2 = UI.text(a, url, 10, Theme.dim(), false);
            a2.setMaxLines(1);
            a2.setEllipsize(TextUtils.TruncateAt.MIDDLE);
            col.addView(a1);
            col.addView(a2);
            r.addView(col, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

            final TextView mark = UI.text(a, "✓", 13, Theme.onAccent(), true);
            mark.setGravity(Gravity.CENTER);
            mark.setWidth(UI.dp(24));
            marks.add(mark);
            r.addView(mark);
            paintMark(mark, true);

            r.setOnClickListener(new View.OnClickListener() {
                public void onClick(View v) {
                    picked[idx] = !picked[idx];
                    paintMark(mark, picked[idx]);
                    sizeLine.setText(countLine(picked));
                }
            });
        }
        sizeLine.setText(countLine(picked));
        go.setText(L10n.t("batch.download", Integer.valueOf(urls.size())));
        go.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) {
                int queued = 0;
                Plan.Option best = new Plan.Option();
                best.tag = "best";
                best.label = L10n.t("batch.best");
                best.container = "mp4";
                best.format = "best/bestvideo+bestaudio";
                for (int i = 0; i < urls.size(); i++) {
                    if (!picked[i]) continue;
                    String u = urls.get(i);
                    // The title is read just before each download starts, so a list of links does
                    // not wait on N probes to show its button.
                    FormatSheet.queue(a, u, Site.of(u), "", best, true);
                    queued++;
                }
                Log.d("STASH", "share sheet: queued " + queued);
                d.dismiss();
                if (done != null) done.onQueued(null);
            }
        });
    }

    private static void paint(TextView chip, boolean on) {
        if (on) {
            GradientDrawable g = new GradientDrawable();
            g.setCornerRadius(UI.dp(12));
            g.setColor(Theme.accent());
            chip.setBackground(g);
            chip.setTextColor(Theme.onAccent());
        } else {
            chip.setBackground(Theme.glass(12, 0.9f));
            chip.setTextColor(Theme.text());
        }
    }

    private static void paintMark(TextView mark, boolean on) {
        if (on) {
            GradientDrawable g = new GradientDrawable();
            g.setCornerRadius(UI.dp(7));
            g.setColor(Theme.accent());
            mark.setBackground(g);
            mark.setTextColor(Theme.onAccent());
        } else {
            mark.setBackground(Theme.glass(7, 0.6f));
            mark.setTextColor(Theme.dim());
        }
    }

    private static String sizeOf(Plan.Option o) {
        String meta = o.container == null ? "" : o.container.toUpperCase(java.util.Locale.ROOT);
        if (o.approxBytes > 0) meta = meta.length() == 0 ? Fmt.bytes(o.approxBytes) : meta + " · " + Fmt.bytes(o.approxBytes);
        return meta;
    }

    private static String countLine(boolean[] picked) {
        int n = 0;
        for (int i = 0; i < picked.length; i++) if (picked[i]) n++;
        return L10n.t("batch.count", Integer.valueOf(n), Integer.valueOf(picked.length));
    }
}
