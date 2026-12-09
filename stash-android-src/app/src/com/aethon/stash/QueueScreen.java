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
                render();
                h.postDelayed(this, 900);
            }
        }, 900);
        return sv;
    }

    private void render() {
        if (list == null) return;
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

            String state = L10n.t("queue.queued");
            if (t.state == Store.RUNNING) state = L10n.t("queue.running");
            else if (t.state == Store.DONE) state = L10n.t("queue.done");
            else if (t.state == Store.FAILED) state = L10n.t("queue.failed");
            else if (t.state == Store.STOPPED) state = L10n.t("queue.stopped");
            String meta = t.tag + " · " + state;
            if (t.total > 0) meta += " · " + Fmt.bytes(t.total);
            if (t.state == Store.FAILED && t.error != null && t.error.length() > 0) meta += "\n" + FormatSheet.shortErr(t.error);
            TextView mt = UI.text(a, meta, 11, t.state == Store.FAILED ? Theme.danger() : Theme.dim(), false);
            card.addView(mt);

            if (t.state == Store.RUNNING || t.state == Store.QUEUED) {
                card.addView(UI.spacer(a, 8));
                ProgressBar pb = UI.bar(a, 6);
                pb.setProgress((int) (t.pct * 10));
                card.addView(pb);
            }

            LinearLayout acts = UI.row(a);
            acts.setPadding(0, UI.dp(10), 0, 0);
            if (t.state == Store.RUNNING || t.state == Store.QUEUED) {
                TextView stop = UI.button(a, L10n.t("queue.cancel"), false);
                stop.setOnClickListener(new View.OnClickListener() {
                    public void onClick(View v) {
                        Engine.cancel(t.id);
                        t.state = Store.STOPPED;
                        Store.save();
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
                TextView retry = UI.button(a, L10n.t("queue.retry"), false);
                retry.setOnClickListener(new View.OnClickListener() {
                    public void onClick(View v) {
                        t.state = Store.QUEUED;
                        t.pct = 0;
                        t.error = "";
                        Store.save();
                        DownloadService.start(a, t.id);
                        render();
                    }
                });
                acts.addView(retry);
            }
            card.addView(acts);
            list.addView(card);
        }
    }
}
