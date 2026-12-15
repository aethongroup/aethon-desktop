package com.aethon.stash;

import android.app.Dialog;
import android.content.DialogInterface;
import android.content.Intent;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

import java.io.File;

/**
 * The download's own screen.
 *
 * The sheet stops being a list of formats the moment one is chosen and becomes that download: its
 * percentage, the engine's own words, and the thing to do next. Before this, tapping MP4 queued the
 * download, dismissed the sheet and showed a toast, so a file could land with the app saying
 * nothing more and the only sensible thing for a person to do was tap MP4 again.
 */
public final class SheetStates {
    /** The views that change while a download runs, kept so a tick updates text instead of rebuilding. */
    static final class Live {
        TextView pct;
        ProgressBar bar;
        TextView line;
    }

    public static void detail(final MainActivity a, final LinearLayout card, final Store.Task task,
                              final Dialog d, final FormatSheet.Done done) {
        final android.os.Handler h = new android.os.Handler();
        final Runnable[] loop = new Runnable[1];
        final int[] shown = {-1};
        loop[0] = new Runnable() {
            public void run() {
                Store.Task t = Store.byId(task.id);
                if (t == null) return;
                int st = SheetLogic.of(t);
                if (st != shown[0]) {
                    shown[0] = st;
                    build(a, card, t, d, h, loop);
                } else {
                    update(card, t);
                }
                if (!SheetLogic.finished(st)) h.postDelayed(loop[0], 400);
            }
        };
        build(a, card, task, d, h, loop);
        shown[0] = SheetLogic.of(task);
        h.postDelayed(loop[0], 400);
        FormatSheet.onClosed(d, new Runnable() {
            public void run() { h.removeCallbacks(loop[0]); }
        });
    }

    static void update(LinearLayout card, Store.Task t) {
        Object o = card.getTag();
        if (!(o instanceof Live)) return;
        Live live = (Live) o;
        String head = SheetLogic.headline(t);
        if (live.pct != null) live.pct.setText(head.length() > 0 ? head : L10n.t("queue.running"));
        if (live.bar != null) {
            // No number yet means the bar has to move on its own: still, it is doing something.
            if (head.length() > 0) {
                if (live.bar.isIndeterminate()) live.bar.setIndeterminate(false);
                live.bar.setProgress((int) (t.pct * 10));
            } else if (!live.bar.isIndeterminate()) {
                live.bar.setIndeterminate(true);
            }
        }
        if (live.line != null) {
            String said = SheetLogic.said(t);
            live.line.setText(said.length() > 0 ? said : L10n.t("home.engine_starting"));
            // Silence is information: the engine's own last words, in the colour of something wrong.
            live.line.setTextColor(SheetLogic.stalled(t, System.currentTimeMillis()) ? Theme.danger() : Theme.dim());
        }
    }

    static void build(final MainActivity a, final LinearLayout card, final Store.Task t,
                      final Dialog d, final android.os.Handler h, final Runnable[] loop) {
        card.removeAllViews();
        final int st = SheetLogic.of(t);
        Live live = new Live();
        card.setTag(live);

        LinearLayout head = UI.row(a);
        TextView ttl = UI.text(a, t.base == null || t.base.length() == 0 ? L10n.t("sheet.title") : t.base, 17, Theme.text(), true);
        ttl.setMaxLines(2);
        head.addView(ttl, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        ImageView close = UI.icon(a, R.drawable.ic_close, Theme.dim(), 18);
        close.setPadding(UI.dp(6), UI.dp(6), UI.dp(6), UI.dp(6));
        close.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) { d.dismiss(); }
        });
        head.addView(close);
        card.addView(head);

        String word = st == SheetLogic.DONE ? L10n.t("queue.done")
                : st == SheetLogic.FAILED ? L10n.t("queue.failed")
                : st == SheetLogic.STOPPED ? L10n.t("queue.stopped")
                : st == SheetLogic.RUNNING ? L10n.t("queue.running") : L10n.t("queue.queued");
        String meta = t.tag == null || t.tag.length() == 0 ? word : t.tag + " · " + word;
        if (st == SheetLogic.RUNNING || st == SheetLogic.WAITING) {
            // Say where it will land while it is still running, not only once it has landed.
            String dest = SheetLogic.where(t.dir);
            if (dest.length() > 0) meta = meta + " · " + dest;
        }
        card.addView(UI.text(a, meta, 12, st == SheetLogic.FAILED ? Theme.danger() : Theme.dim(), false));
        card.addView(UI.spacer(a, 10));

        if (st == SheetLogic.RUNNING || st == SheetLogic.WAITING) {
            String big = SheetLogic.headline(t);
            live.pct = UI.text(a, big.length() > 0 ? big : L10n.t("queue.running"), 30, Theme.text(), true);
            card.addView(live.pct);
            card.addView(UI.spacer(a, 8));
            live.bar = UI.bar(a, 8);
            if (big.length() > 0) live.bar.setProgress((int) (t.pct * 10));
            else live.bar.setIndeterminate(true);
            card.addView(live.bar);
            card.addView(UI.spacer(a, 10));
            String said = SheetLogic.said(t);
            live.line = UI.text(a, said.length() > 0 ? said : L10n.t("home.engine_starting"), 11,
                    SheetLogic.stalled(t, System.currentTimeMillis()) ? Theme.danger() : Theme.dim(), false);
            live.line.setMaxLines(2);
            card.addView(live.line);
            card.addView(UI.spacer(a, 14));
            TextView stop = UI.button(a, L10n.t("queue.pause"), false);
            stop.setOnClickListener(new View.OnClickListener() {
                public void onClick(View v) {
                    t.state = Store.STOPPED;
                    Engine.stop(t);
                    Store.save();
                    h.postDelayed(loop[0], 50);
                }
            });
            card.addView(stop);
        } else if (st == SheetLogic.DONE && !SheetLogic.landed(t.path)) {
            // The task says done, the file is not there. Say that, rather than Done over nothing.
            card.addView(UI.text(a, L10n.t("queue.failed"), 24, Theme.danger(), true));
            card.addView(UI.spacer(a, 6));
            String why = t.line != null && t.line.length() > 0 ? t.line
                    : (t.error != null && t.error.length() > 0 ? t.error : L10n.t("err_generic"));
            TextView miss = UI.text(a, FormatSheet.shortErr(why), 12, Theme.dim(), false);
            miss.setMaxLines(4);
            card.addView(miss);
            card.addView(UI.spacer(a, 14));
            TextView again = UI.button(a, L10n.t("queue.retry"), true);
            again.setOnClickListener(new View.OnClickListener() {
                public void onClick(View v) {
                    t.state = Store.QUEUED;
                    t.pct = 0;
                    t.error = "";
                    t.line = "";
                    Store.save();
                    DownloadService.start(a, t.id);
                    h.postDelayed(loop[0], 50);
                }
            });
            card.addView(again);
        } else if (st == SheetLogic.DONE) {
            card.addView(UI.text(a, SheetLogic.where(t.dir), 24, Theme.text(), true));
            card.addView(UI.spacer(a, 6));
            String sub = t.base == null ? "" : t.base;
            long real = SheetLogic.landedBytes(t.path);
            if (real > 0) sub = sub + " · " + Fmt.bytes(real);
            card.addView(UI.text(a, sub, 11, Theme.dim(), false));
            card.addView(UI.spacer(a, 14));
            LinearLayout acts = UI.row(a);
            TextView open = UI.button(a, L10n.t("queue.open"), true);
            open.setOnClickListener(new View.OnClickListener() {
                public void onClick(View v) {
                    if (t.path != null && t.path.length() > 0) MainActivity.startPlayer(a, new File(t.path));
                    d.dismiss();
                }
            });
            acts.addView(open);
            acts.addView(UI.hspacer(a, 10));
            TextView share = UI.button(a, L10n.t("lib.share"), false);
            share.setOnClickListener(new View.OnClickListener() {
                public void onClick(View v) { share(a, t); }
            });
            acts.addView(share);
            card.addView(acts);
        } else {
            final boolean paused = st == SheetLogic.STOPPED;
            String why = paused ? L10n.t("queue.stopped")
                    : (t.error == null || t.error.length() == 0 ? L10n.t("err_generic") : FormatSheet.shortErr(t.error));
            TextView err = UI.text(a, why, 12, Theme.danger(), false);
            err.setMaxLines(4);
            card.addView(err);
            card.addView(UI.spacer(a, 14));
            TextView retry = UI.button(a, paused ? L10n.t("queue.resume") : L10n.t("queue.retry"), true);
            retry.setOnClickListener(new View.OnClickListener() {
                public void onClick(View v) {
                    t.state = Store.QUEUED;
                    if (!paused) t.pct = 0;
                    t.stop = false;
                    t.attempts = 0;
                    t.retryAt = 0;
                    t.error = "";
                    t.line = "";
                    Store.save();
                    DownloadService.start(a, t.id);
                    h.postDelayed(loop[0], 50);
                }
            });
            card.addView(retry);
        }
    }

    static void share(MainActivity a, Store.Task t) {
        try {
            File f = new File(t.path);
            Intent i = new Intent(Intent.ACTION_SEND);
            i.setType(t.audio ? "audio/*" : "video/*");
            i.putExtra(Intent.EXTRA_STREAM, FileProviderLite.uriFor(f));
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            a.startActivity(Intent.createChooser(i, L10n.t("lib.share")));
        } catch (Exception e) {
            a.toast(L10n.t("err_generic"));
        }
    }
}
