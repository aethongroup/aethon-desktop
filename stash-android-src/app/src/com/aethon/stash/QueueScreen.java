package com.aethon.stash;

import android.os.Handler;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;

import java.io.File;

public class QueueScreen {
    private final MainActivity a;
    private LinearLayout list;
    private final Handler h = new Handler();
    private boolean alive = true;
    private int ticks = 0;
    private int detached = 0;

    /** The views a tick is allowed to touch, so a tick does not have to rebuild the screen. */
    private static final class Row {
        Store.Task task;
        TextView meta;
        ProgressBar bar;
    }
    private final java.util.List<Row> rows = new java.util.ArrayList<Row>();
    private String lastSig = null;

    public QueueScreen(MainActivity a) { this.a = a; }

    public View build() {
        ScrollView sv = new ScrollView(a);
        LinearLayout c = UI.col(a);
        int p = UI.dp(16);
        c.setPadding(p, UI.dp(10), p, UI.dp(16));
        sv.addView(c);
        c.addView(UI.text(a, L10n.t("queue.title"), 24, Theme.text(), true));
        c.addView(UI.spacer(a, 14));
        list = UI.col(a);
        c.addView(list);
        render();
        h.postDelayed(new Runnable() {
            public void run() {
                if (!alive) return;
                // This ticker rebuilt the list every 900 ms for as long as the process lived, not for as
                // long as the screen was on: `alive` is never set false anywhere, so leaving the queue
                // left the ticker running. A rebuild that changes nothing still lays the window out and
                // draws it, which is a window that never goes idle - and the gate measured exactly that
                // on 10 Dec: identical pixels one second apart while the frame counter kept climbing,
                // and uiautomator refusing every dump with "could not get idle state". The screen is
                // gone when its view has no window, and that is the moment to stop.
                ticks++;
                if (ticks % 25 == 1) {
                    android.util.Log.d("STASH", "queue tick #" + ticks + " attached=" + (list != null && list.getWindowToken() != null));
                }
                if (list == null || list.getWindowToken() == null) {
                    // Two ticks in a row, not one: the first tick can land before the view has been
                    // attached, and a ticker that stops on that would leave a queue screen that never
                    // refreshes. Two misses is a screen that is gone.
                    detached++;
                    if (detached >= 2) {
                        alive = false;
                        android.util.Log.d("STASH", "queue ticker stopped at tick #" + ticks + ": the queue is not on screen any more");
                    } else {
                        h.postDelayed(this, 900);
                    }
                    return;
                }
                detached = 0;
                render();
                h.postDelayed(this, 900);
            }
        }, 900);
        // The screen's own lifecycle is the fact; a window check is only a condition, and conditions
        // change. Both are wired: the ticker stops here when the queue leaves the window, and on two
        // windowless ticks as well, so a token that lingers cannot keep it alive.
        sv.addOnAttachStateChangeListener(new View.OnAttachStateChangeListener() {
            public void onViewAttachedToWindow(View v) { }
            public void onViewDetachedFromWindow(View v) {
                alive = false;
                h.removeCallbacksAndMessages(null);
                android.util.Log.d("STASH", "queue ticker stopped: the queue screen was detached after tick #" + ticks);
            }
        });
        return sv;
    }

    /** What the list is made of. A tick that finds this unchanged has nothing to rebuild. */
    private String signature() {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < Store.tasks.size(); i++) {
            Store.Task t = Store.tasks.get(i);
            sb.append(t.id).append('|').append(t.state).append('|').append(t.audio ? 'a' : 'v')
              .append('|').append(t.base).append('|').append(t.tag).append('|')
              .append(t.error == null ? "" : t.error).append('\n');
        }
        return sb.toString();
    }

    private String metaFor(Store.Task t) {
        String state = L10n.t("queue.queued");
        if (t.state == Store.RUNNING) state = L10n.t("queue.running");
        else if (t.state == Store.DONE) state = L10n.t("queue.done");
        else if (t.state == Store.FAILED) state = L10n.t("queue.failed");
        else if (t.state == Store.STOPPED) state = L10n.t("queue.stopped");
        else if (t.state == Store.SCHEDULED) state = L10n.t("queue.scheduled", Schedule.label(hourOf(t.startAt), minuteOf(t.startAt)));
        String meta = t.tag + " · " + state;
        if (t.total > 0) meta += " · " + Fmt.bytes(t.total);
        if (t.state == Store.FAILED && t.error != null && t.error.length() > 0) meta += "\n" + FormatSheet.shortErr(t.error);
        if (t.interrupted && t.state == Store.QUEUED) meta += "\n" + L10n.t("queue.interrupted");
        if (t.state == Store.QUEUED && t.line != null && t.line.length() > 0
                && (t.retryAt > System.currentTimeMillis() || t.line.equals(L10n.t("queue.wait_wifi")))) meta += "\n" + t.line;
        return meta;
    }

    /** A tick while a download runs changes one row's numbers, nothing else: say that in place. */
    private void updateRows() {
        for (int i = 0; i < rows.size(); i++) {
            Row r = rows.get(i);
            if (r.task == null) continue;
            Store.Task t = Store.byId(r.task.id);
            if (t == null) continue;
            r.task = t;
            String m = metaFor(t);
            // Only when it actually differs: setText and setProgress with the same value still invalidate,
            // and a window that is invalidated for nothing is the defect this whole change is about.
            if (r.meta != null && !m.contentEquals(r.meta.getText())) r.meta.setText(m);
            if (r.bar != null) {
                int v = (int) (t.pct * 10);
                if (r.bar.getProgress() != v) r.bar.setProgress(v);
            }
        }
    }

    private void render() {
        if (list == null) return;
        String sig = signature();
        if (sig.equals(lastSig) && rows.size() == Store.tasks.size()) {
            updateRows();
            return;
        }
        lastSig = sig;
        rows.clear();
        list.removeAllViews();
        if (Store.tasks.size() == 0) {
            list.addView(UI.emptyState(a, R.drawable.ic_download, L10n.t("empty.queue.title"),
                    L10n.t("empty.queue.line"), L10n.t("home.paste"), new Runnable() {
                        public void run() { a.pasteAndGoHome(); }
                    }));
            return;
        }
        for (int i = 0; i < Store.tasks.size(); i++) {
            final Store.Task t = Store.tasks.get(i);
            LinearLayout card = UI.card(a);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            lp.bottomMargin = UI.dp(10);
            card.setLayoutParams(lp);

            LinearLayout top = UI.row(a);
            ImageView ic = UI.icon(a, t.audio ? R.drawable.ic_music : R.drawable.ic_video, Theme.accent(), 18);
            top.addView(ic);
            top.addView(UI.hspacer(a, 10));
            TextView nm = UI.text(a, t.base, 14, Theme.text(), true);
            nm.setMaxLines(2);
            top.addView(nm, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
            card.addView(top);
            card.addView(UI.spacer(a, 6));

            // One place builds this line, so a tick that updates it in place cannot drift from the row
            // the rebuild would have drawn.
            String meta = metaFor(t);
            TextView mt = UI.text(a, meta, 11, t.state == Store.FAILED ? Theme.danger() : Theme.dim(), false);
            card.addView(mt);
            Row row = new Row();
            row.task = t;
            row.meta = mt;

            if (t.state == Store.RUNNING || t.state == Store.QUEUED) {
                card.addView(UI.spacer(a, 8));
                ProgressBar pb = UI.bar(a, 6);
                pb.setProgress((int) (t.pct * 10));
                card.addView(pb);
                row.bar = pb;
            }

            LinearLayout acts = UI.row(a);
            acts.setPadding(0, UI.dp(10), 0, 0);
            if (t.state == Store.RUNNING || t.state == Store.QUEUED) {
                TextView stop = UI.button(a, L10n.t("queue.pause"), false);
                stop.setOnClickListener(new View.OnClickListener() {
                    public void onClick(View v) {
                        Store.stop(t);
                        Store.save();
                        lastSig = null;
                        render();
                    }
                });
                acts.addView(stop);
            } else if (t.state == Store.DONE) {
                TextView open = UI.button(a, L10n.t("queue.open"), true);
                open.setOnClickListener(new View.OnClickListener() {
                    public void onClick(View v) {
                        if (t.path != null && t.path.length() > 0) MainActivity.startPlayer(a, new File(t.path));
                    }
                });
                acts.addView(open);
            } else {
                final boolean paused = t.state == Store.STOPPED;
                TextView retry = UI.button(a, paused ? L10n.t("queue.resume") : L10n.t("queue.retry"), paused);
                retry.setOnClickListener(new View.OnClickListener() {
                    public void onClick(View v) {
                        t.state = Store.QUEUED;
                        // A paused download carries on from the part already on disk; a failed one starts clean.
                        if (!paused) t.pct = 0;
                        t.stop = false;
                        t.attempts = 0;
                        t.retryAt = 0;
                        t.error = "";
                        Store.save();
                        DownloadService.start(a, t.id);
                        lastSig = null;
                        render();
                    }
                });
                acts.addView(retry);
            }
            card.addView(acts);
            rows.add(row);
            list.addView(card);
        }
    }

    private static int hourOf(long atMs) {
        java.util.Calendar c = java.util.Calendar.getInstance();
        c.setTimeInMillis(atMs);
        return c.get(java.util.Calendar.HOUR_OF_DAY);
    }

    private static int minuteOf(long atMs) {
        java.util.Calendar c = java.util.Calendar.getInstance();
        c.setTimeInMillis(atMs);
        return c.get(java.util.Calendar.MINUTE);
    }
}
