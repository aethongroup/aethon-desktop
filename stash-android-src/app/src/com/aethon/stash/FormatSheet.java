package com.aethon.stash;

import android.app.Dialog;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;

import com.yausername.youtubedl_android.mapper.VideoInfo;

import java.io.File;
import java.util.List;
import java.util.UUID;

public class FormatSheet {
    public interface Done { void onQueued(Store.Task t); }

    /** The sheet on screen, if one is, so a second open cannot leave a sheet stacked under itself. */
    private static Dialog openSheet = null;

    /** Drop a sheet left over from an earlier screen. The dialog lives in a static field, so it
     *  outlives the activity that opened it: without this, an app torn down with a sheet open can
     *  come back showing a half-finished sheet that has to be closed by hand. */
    public static void clearStale() {
        if (openSheet != null) {
            Log.d("STASH", "sheet: dropping a sheet left by the previous screen");
            try { openSheet.dismiss(); } catch (Throwable t) { }
            openSheet = null;
        }
    }

    /**
     * The one place that knows a sheet has gone. Whoever needs to know it closed passes a Runnable
     * here instead of setting its own listener, because a replaced listener is how the static field
     * kept pointing at a dismissed dialog.
     */
    static void onClosed(final Dialog d, final Runnable then) {
        d.setOnDismissListener(new android.content.DialogInterface.OnDismissListener() {
            public void onDismiss(android.content.DialogInterface di) {
                // Its own line, because "sheet back" only says the key arrived. This one says the
                // dialog reported itself dismissed, which is the difference between a close path
                // that ran and one that was never reached.
                Log.d("STASH", "sheet closed");
                if (openSheet == d) openSheet = null;
                if (then != null) then.run();
            }
        });
    }

    public static void show(final MainActivity a, final String url, final Done done) {
        Log.d("STASH", "sheet open: " + url);
        if (openSheet != null) {
            Log.d("STASH", "sheet: closing the one already open");
            try { openSheet.dismiss(); } catch (Throwable t) { }
            openSheet = null;
        }
        // Back closes the sheet. Overriding it here rather than trusting the dialog's default means
        // it does not matter which back the system delivers or what cancelable ends up being: back
        // on a sheet that stays put is an app that looks stuck, because every next tap hits it.
        final Dialog d = new Dialog(a) {
            @Override public void onBackPressed() {
                Log.d("STASH", "sheet back");
                dismiss();
            }
        };
        d.requestWindowFeature(Window.FEATURE_NO_TITLE);
        d.setCancelable(true);
        d.setCanceledOnTouchOutside(true);
        // However the sheet goes away - back, a tap outside, a choice - the field must not keep
        // pointing at a dialog that is no longer on screen.
        onClosed(d, null);
        // And back closes it at the key, not only through the dialog's own handler: a sheet that
        // stays up because one route to dismiss was not reached is the defect this guards.
        d.setOnKeyListener(new android.content.DialogInterface.OnKeyListener() {
            public boolean onKey(android.content.DialogInterface di, int code, android.view.KeyEvent e) {
                if (code == android.view.KeyEvent.KEYCODE_BACK && e.getAction() == android.view.KeyEvent.ACTION_UP) {
                    Log.d("STASH", "sheet back");
                    d.dismiss();
                    return true;
                }
                return false;
            }
        });
        final LinearLayout card = UI.col(a);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Theme.sheetBg());
        bg.setStroke(UI.dp(1), Theme.stroke());
        bg.setCornerRadii(new float[]{UI.dp(26), UI.dp(26), UI.dp(26), UI.dp(26), 0, 0, 0, 0});
        card.setBackground(bg);
        int p = UI.dp(18);
        card.setPadding(p, UI.dp(14), p, UI.dp(20));

        LinearLayout head = UI.row(a);
        String siteName = Site.name(Site.of(url));
        TextView ttl = UI.text(a, siteName.length() > 0 ? siteName : L10n.t("sheet.title"), 17, Theme.text(), true);
        head.addView(ttl, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        ImageView close = UI.icon(a, R.drawable.ic_close, Theme.dim(), 18);
        close.setPadding(UI.dp(6), UI.dp(6), UI.dp(6), UI.dp(6));
        close.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) { d.dismiss(); }
        });
        head.addView(close);
        card.addView(head);

        final TextView sub = UI.text(a, L10n.t("sheet.loading"), 12, Theme.dim(), false);
        sub.setMaxLines(2);
        card.addView(sub);
        card.addView(UI.spacer(a, 10));

        final LinearLayout listWrap = UI.col(a);
        ScrollView sv = new ScrollView(a);
        sv.addView(listWrap);
        LinearLayout.LayoutParams slp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, UI.dp(360));
        card.addView(sv, slp);

        final ProgressBar wait = new ProgressBar(a);
        wait.setIndeterminate(true);
        LinearLayout.LayoutParams wlp = UI.lpw(28, 28);
        wlp.gravity = Gravity.CENTER_HORIZONTAL;
        wait.setLayoutParams(wlp);
        listWrap.addView(wait);

        d.setContentView(card);
        Window w = d.getWindow();
        if (w != null) {
            w.setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
            w.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            w.setGravity(Gravity.BOTTOM);
            w.addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);
            WindowManager.LayoutParams lp = w.getAttributes();
            lp.dimAmount = 0.35f;
            w.setAttributes(lp);
        }
        d.setOnCancelListener(new android.content.DialogInterface.OnCancelListener() {
            public void onCancel(android.content.DialogInterface di) { Log.d("STASH", "sheet cancelled outside"); }
        });
        d.show();
        openSheet = d;

        // The spinner must not be able to sit there forever: 30 s and the sheet says so.
        final boolean[] settled = {false};
        final android.os.Handler wh = new android.os.Handler();
        wh.postDelayed(new Runnable() {
            public void run() {
                if (settled[0]) return;
                settled[0] = true;
                Log.d("STASH", "sheet gave up waiting at: " + Engine.step());
                // The screen giving up is not the engine stopping: kill the probe too, or a retry
                // starts a second engine on top of the one that is still alive.
                Engine.killProbe();
                listWrap.removeAllViews();
                sub.setText(L10n.t("sheet.failed"));
                listWrap.addView(UI.text(a, L10n.t("err_engine") + " " + Engine.step(), 12, Theme.danger(), false));
                TextView retry = UI.button(a, L10n.t("queue.retry"), false);
                retry.setOnClickListener(new View.OnClickListener() {
                    public void onClick(View v) { d.dismiss(); Engine.reset(); show(a, url, done); }
                });
                listWrap.addView(UI.spacer(a, 10));
                listWrap.addView(retry);
            }
        }, 30000);

        final String site = Site.of(url);
        new Thread(new Runnable() {
            public void run() {
                Log.d("STASH", "link read start");
                String title = "";
                final java.util.ArrayList<Plan.Option> opts = new java.util.ArrayList<Plan.Option>();
                String err = null;
                try {
                    if (Site.SMULE.equals(site)) {
                        Smule.Track tr = Smule.read(url);
                        title = tr.title;
                        Plan.Option o = new Plan.Option();
                        o.audio = true;
                        o.tag = "m4a".equals(tr.ext) ? "M4A" : tr.ext.toUpperCase(java.util.Locale.ROOT);
                        o.label = o.tag;
                        o.container = tr.ext;
                        o.format = "http";
                        opts.add(o);
                    } else {
                        Engine.init(a);
                        if (!Engine.ready()) throw new Exception(L10n.t("err_engine") + " " + Engine.error());
                        VideoInfo info = Engine.probe(url);
                        title = info == null ? "" : (info.getTitle() == null ? "" : info.getTitle());
                        List<Plan.Option> built = Plan.options(info);
                        opts.addAll(built);
                        // One line the gate and a person's log can both read: what the source
                        // offered, and what the sheet made of it.
                        int nf = info == null || info.getFormats() == null ? 0 : info.getFormats().size();
                        StringBuilder rb = new StringBuilder();
                        for (int i = 0; i < opts.size(); i++) {
                            if (i > 0) rb.append(", ");
                            rb.append(opts.get(i).tag).append("=").append(opts.get(i).format);
                        }
                        Log.d("STASH", "plan: formats=" + nf + " withAudio="
                                + Plan.audioFormatCount(info == null ? null : info.getFormats())
                                + " rows=" + opts.size() + " [" + rb + "]");
                    }
                } catch (Throwable t) {
                    err = t.getMessage() == null ? t.toString() : t.getMessage();
                }
                final String fTitle = title;
                final String fErr = err;
                a.runOnUiThread(new Runnable() {
                    public void run() {
                        settled[0] = true;
                        listWrap.removeAllViews();
                        if (fErr != null) {
                            sub.setText(L10n.t("sheet.failed"));
                            TextView e = UI.text(a, shortErr(fErr), 12, Theme.danger(), false);
                            listWrap.addView(e);
                            TextView retry = UI.button(a, L10n.t("queue.retry"), false);
                            retry.setOnClickListener(new View.OnClickListener() {
                                public void onClick(View v) { d.dismiss(); show(a, url, done); }
                            });
                            listWrap.addView(UI.spacer(a, 10));
                            listWrap.addView(retry);
                            return;
                        }
                        sub.setText(fTitle.length() > 0 ? fTitle : url);
                        // WHICH ROW A SAVED PROFILE POINTS AT, decided once for the whole sheet. The profile
                        // is only APPLIED when it was made by this build: what "High Quality" means is this
                        // app's own rule, so a profile saved by another build is a claim about a rule that
                        // may no longer exist. A stale one still shows where it points, and says so on the
                        // row - a person looking at their old choice should see that it is not in force,
                        // rather than wonder why the marked row is not the one the download takes.
                        String savedName = Prefs.profile(a);
                        BuildInfo sheetBuild = BuildInfo.read(a);
                        int savedRow = savedName.length() > 0 ? Profile.pick(savedName, opts) : -1;
                        boolean savedApplies = Profile.madeByThisBuild(Prefs.profileStamp(a), sheetBuild);
                        String savedMarker = savedRow < 0 ? "" : L10n.t(savedApplies ? "profile.marker" : "profile.marker_stale");
                        Log.d("STASH", "sheet profile: saved=" + savedName + " applies=" + savedApplies
                                + " row=" + savedRow + " of " + opts.size());
                        boolean headerDone = false;
                        for (int i = 0; i < opts.size(); i++) {
                            final Plan.Option o = opts.get(i);
                            if (o.audio && !headerDone) {
                                headerDone = true;
                                listWrap.addView(UI.spacer(a, 6));
                                listWrap.addView(UI.text(a, L10n.t("sheet.audio"), 12, Theme.dim(), true));
                                listWrap.addView(UI.spacer(a, 4));
                            } else if (!o.audio && !headerDone) {
                                listWrap.addView(UI.text(a, L10n.t("sheet.video"), 12, Theme.dim(), true));
                                listWrap.addView(UI.spacer(a, 4));
                            }
                            listWrap.addView(row(a, card, o, fTitle, url, site, d, done, i == savedRow ? savedMarker : ""));
                            listWrap.addView(UI.spacer(a, 8));
                        }
                    }
                });
            }
        }).start();
    }

    static String shortErr(String e) {
        if (e == null) return "";
        // The classification lives in ErrorText so the download path reads the same sentences as this sheet.
        String k = ErrorText.key(e);
        if (k.length() > 0) return L10n.t(k);
        String one = ErrorText.pick(e);
        if (one.length() > 220) return one.substring(0, 220) + "...";
        return one;
    }

    static View row(final MainActivity a, final LinearLayout card, final Plan.Option o, final String title,
                    final String url, final String site, final Dialog d, final Done done, final String marker) {
        LinearLayout r = UI.row(a);
        r.setBackground(Theme.glass(16, 0.9f));
        r.setPadding(UI.dp(14), UI.dp(12), UI.dp(14), UI.dp(12));
        LinearLayout col = UI.col(a);
        col.addView(UI.text(a, o.label, 15, Theme.text(), true));
        String meta = o.container.toUpperCase(java.util.Locale.ROOT);
        if (o.approxBytes > 0) meta += " · " + Fmt.bytes(o.approxBytes);
        // The saved profile's row says so on the line the person is already reading. Nothing else about the
        // row changes - same height, same tap, same position - so a marker cannot break the list it sits in.
        if (marker != null && marker.length() > 0) meta += " · " + marker;
        col.addView(UI.text(a, meta, 11, Theme.dim(), false));
        r.addView(col, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        ImageView dl = UI.icon(a, R.drawable.ic_download, Theme.accent(), 22);
        r.addView(dl);
        UI.press(r);
        // A LONG PRESS ASKS WHEN. The tap is already the fast path and must stay one tap, so scheduling is
        // the second gesture rather than a second button in a row that is already dense.
        r.setOnLongClickListener(new View.OnLongClickListener() {
            public boolean onLongClick(View v) {
                java.util.Calendar now = java.util.Calendar.getInstance();
                new android.app.TimePickerDialog(a, new android.app.TimePickerDialog.OnTimeSetListener() {
                    public void onTimeSet(android.widget.TimePicker picker, int h, int m) {
                        queue(a, url, site, title, o, false, Schedule.nextFire(System.currentTimeMillis(), h, m));
                    }
                }, now.get(java.util.Calendar.HOUR_OF_DAY), now.get(java.util.Calendar.MINUTE), true).show();
                return true;
            }
        });
        r.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) {
                Log.d("STASH", "row tapped: " + o.tag + " fmt=" + o.format);
                Store.Task t = queue(a, url, site, title, o);
                if (done != null) done.onQueued(t);
                // The sheet becomes this download instead of closing: a file that lands with no
                // word from the app leaves a person tapping the same row again.
                SheetStates.detail(a, card, t, d, done);
            }
        });
        return r;
    }

    public static Store.Task queue(MainActivity a, String url, String site, String title, Plan.Option o) {
        return queue(a, url, site, title, o, false);
    }

    /** late: the link's title is not known yet (a pasted batch) and is read just before its download starts. */
    public static Store.Task queue(MainActivity a, String url, String site, String title, Plan.Option o, boolean late) {
        return queue(a, url, site, title, o, late, 0L);
    }

    /**
     * fireAt > 0 puts the task in the queue waiting for its clock time instead of starting it now.
     *
     * The row is the same row either way: a scheduled download is stored, survives a restart, can be
     * cancelled like any other, and says when it will start - rather than being an alarm nobody can see.
     */
    public static Store.Task queue(MainActivity a, String url, String site, String title, Plan.Option o, boolean late, long fireAt) {
        // A second tap on the same link in the same format is the same download, not another one. The
        // queue keeps a row per tap otherwise, and two engine processes write into the same file.
        String already = Dedupe.match(url, o.format, Store.tasks);
        if (already != null) {
            // Said with a word that is already in all 98 locales: the download is queued, or it is
            // running. A new sentence here would be English in every other language until translated.
            Store.Task dup = Store.byId(already);
            a.toast(L10n.t(dup != null && dup.state == Store.RUNNING ? "queue.running" : "queue.queued"));
            return dup;
        }
        Store.Task t = new Store.Task();
        t.id = UUID.randomUUID().toString();
        t.url = url;
        t.site = site;
        t.title = title == null ? "" : title;
        t.tag = o.tag;
        t.format = o.format;
        t.container = o.container;
        t.audio = o.audio;
        t.merge = o.merge;
        t.videoFormat = o.videoFormat;
        t.audioFormat = o.audioFormat;
        File dir = Library.root(a);
        t.dir = dir.getAbsolutePath();
        String base = NameCleaner.withTag(NameCleaner.clean(t.title.length() > 0 ? t.title : site), o.tag);
        t.late = late && t.title.length() == 0;
        // Which profile asked for this row, and the build that decided what that profile means. A row no
        // named profile would have produced is "custom", which is a fact about the choice rather than a
        // guess at the person's intent.
        BuildInfo build = BuildInfo.read(a);
        t.profile = Profile.nameFor(o);
        t.profileBuild = build == null ? "" : build.stamp();
        if (build != null && !Profile.CUSTOM.equals(t.profile)) {
            // Remembered only when the row is one a named profile would have produced: "custom" is not a
            // profile, and saving it would make the next sheet claim a rule nobody asked for.
            Prefs.profile(a, t.profile);
            Prefs.profileStamp(a, build.stamp());
        }
        t.base = uniqueBase(dir, base, t.id);
        t.created = System.currentTimeMillis();
        if (fireAt > 0) {
            t.state = Store.SCHEDULED;
            t.startAt = fireAt;
            Store.add(t);
            Store.save();
            Alarms.set(a, t.id, fireAt);
            a.toast(L10n.t("queue.scheduled", Schedule.label(hourOf(fireAt), minuteOf(fireAt))));
            return t;
        }
        Store.add(t);
        DownloadService.start(a, t.id);
        return t;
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

    static String uniqueBase(File dir, String base) {
        return uniqueBase(dir, base, null);
    }

    /** selfId is the task being named, so it does not collide with itself. */
    static String uniqueBase(File dir, String base, String selfId) {
        String b = base;
        int n = 1;
        while (taken(dir, b, selfId) && n < 500) {
            n++;
            b = base + " (" + n + ")";
        }
        return b;
    }

    static boolean taken(File dir, String base) {
        return taken(dir, base, null);
    }

    /** A name is taken by a file on disk, and also by another task that has not written its file yet. */
    static boolean taken(File dir, String base, String selfId) {
        String[] names = dir.list();
        if (names != null) {
            for (int i = 0; i < names.length; i++) {
                if (names[i].startsWith(base + ".") || names[i].equals(base)) return true;
            }
        }
        String where = dir.getAbsolutePath();
        for (Store.Task o : Store.tasks) {
            if (selfId != null && selfId.equals(o.id)) continue;
            if (o.state == Store.FAILED) continue;
            if (base.equals(o.base) && where.equals(o.dir)) return true;
        }
        return false;
    }
}
